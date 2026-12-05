// Saves placed orders to the Supabase "orders" table, so the shop sees every order live.
// Runs only on the server (server.js locally, a Netlify Function in production).
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY in the environment; the secret key never reaches the browser.

import { SIZES, PREORDER } from '../js/products.js';
import { priceOrder } from './coupons.js';
import { signatureValid, razorpayOrder } from './payments.js';

const db = () => ({ url: process.env.SUPABASE_URL?.replace(/\/+$/, ''), key: process.env.SUPABASE_SECRET_KEY });
export const ordersConfigured = () => Boolean(db().url && db().key);

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const newOrderNo = () => 'FM' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 5).toUpperCase();

async function insertOrder(row) {
  const { url, key } = db();
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // legacy service_role JWT
  const res = await fetch(`${url}/rest/v1/orders`, { method: 'POST', headers, body: JSON.stringify(row) });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    // 409: this Razorpay payment was already saved (the shopper's browser retried).
    if (res.status === 409 && detail.includes('razorpay_payment_id')) return 'duplicate';
    throw new Error(`Supabase insert failed: ${res.status} ${detail.slice(0, 300)}`);
  }
  return 'saved';
}

/**
 * POST /api/save-order
 * { payment: 'online' | 'cod', items: [{ id, size, qty }], coupon?, customer: { name, phone, address, city, state, pin },
 *   razorpay_order_id?, razorpay_payment_id?, razorpay_signature? }  (the three razorpay fields are required for 'online')
 * -> { order_no, total, deliver_by }
 * Prices are worked out again here; an online order is saved as paid only after its signature and amount check out.
 */
export async function saveOrder(input) {
  if (!ordersConfigured()) return { status: 503, body: { error: 'We could not take orders right now. Please try again in a few minutes.' } };
  const payment = input?.payment;
  if (payment !== 'online' && payment !== 'cod') return { status: 400, body: { error: 'Choose a payment method.' } };

  const items = Array.isArray(input?.items) ? input.items : [];
  if (items.some(i => !SIZES.includes(i?.size))) return { status: 400, body: { error: 'Choose a size for every piece.' } };
  const priced = priceOrder(items.map(i => ({ id: i.id, qty: i.qty })), input?.coupon);
  if (priced.error) return { status: priced.couponError ? 422 : 400, body: { error: priced.error } };

  const c = input?.customer || {};
  const customer = { name: text(c.name, 60), phone: text(c.phone, 20).replace(/\s/g, ''), address: text(c.address, 300), city: text(c.city, 60), state: text(c.state, 60), pin: text(c.pin, 6) };
  const bad = [
    [customer.name.length >= 2, 'Enter your full name.'],
    [/^(\+91)?[6-9]\d{9}$/.test(customer.phone), 'Enter a valid 10-digit Indian mobile number.'],
    [customer.address.length >= 6, 'Enter your full address.'],
    [customer.state.length >= 2, 'Select your state.'],
    [customer.city.length >= 2, 'Select your city.'],
    [/^[1-9]\d{5}$/.test(customer.pin), 'Enter a valid 6-digit PIN code.'],
  ].find(([ok]) => !ok);
  if (bad) return { status: 400, body: { error: bad[1] } };

  let rzOrder = null, rzPayment = null;
  if (payment === 'online') {
    const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s } = input;
    if (![o, p, s].every(v => typeof v === 'string' && v.length > 0 && v.length < 200)) return { status: 400, body: { error: 'Payment details are missing.' } };
    if (!signatureValid(o, p, s)) return { status: 400, body: { error: 'Payment could not be verified.' } };
    // The signature proves Razorpay took a payment for order o; make sure o was for this cart's amount.
    const held = await razorpayOrder(o);
    if (!held) return { status: 502, body: { error: 'We could not confirm the payment amount with Razorpay.' } };
    if (held.amount !== priced.total * 100) return { status: 400, body: { error: 'The amount paid does not match this order.' } };
    rzOrder = o; rzPayment = p;
  }

  const now = Date.now();
  const preorder = now <= Date.parse(PREORDER.until);
  const deliverBy = preorder ? new Date(now + PREORDER.days * 864e5).toISOString().slice(0, 10) : null;
  const row = {
    order_no: newOrderNo(),
    payment_method: payment,
    payment_status: payment === 'online' ? 'paid' : 'pay_on_delivery',
    razorpay_order_id: rzOrder,
    razorpay_payment_id: rzPayment,
    customer_name: customer.name,
    phone: customer.phone.startsWith('+91') ? customer.phone : '+91' + customer.phone,
    address: customer.address, city: customer.city, state: customer.state, pin: customer.pin,
    // One entry per cart line, with its own size (the same piece can be in the cart in two sizes).
    items: priced.items.map((i, n) => ({ ...i, size: items[n].size })),
    item_count: priced.items.reduce((n, i) => n + i.qty, 0),
    subtotal: priced.subtotal, discount: priced.discount, total: priced.total,
    coupon_code: priced.coupon?.code || null,
    preorder, deliver_by: deliverBy,
  };

  try {
    const result = await insertOrder(row);
    if (result === 'duplicate') return { status: 200, body: { order_no: null, duplicate: true, total: priced.total, deliver_by: deliverBy } };
  } catch (err) {
    console.error(err.message);
    return { status: 500, body: { error: 'We could not save your order. Please try again.' } };
  }
  return { status: 200, body: { order_no: row.order_no, total: priced.total, deliver_by: deliverBy } };
}
