// Razorpay payment logic shared by the local server (server.js) and the Netlify Functions.
// Each function returns { status, body } so any host can turn it into an HTTP response.
// Credentials are read from environment variables; the key secret never leaves the server.

import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { priceOrder } from './coupons.js';

const MIN_PAISE = 100;
const NOT_CONFIGURED = { status: 503, body: { error: 'Online payments are not configured on this server.' } };

const keys = () => ({ id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET });
let client = null, clientFor = '';
function razorpay() {
  const { id, secret } = keys();
  if (!id || !secret) return null;
  if (clientFor !== id) { client = new Razorpay({ key_id: id, key_secret: secret }); clientFor = id; }
  return client;
}

// Never take money for an order we cannot record: paid orders are saved to Supabase (lib/orders.js) right after payment.
const ordersReady = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

/** POST /api/create-order  { items: [{ id, qty }], coupon? } -> { order_id, amount, currency, key_id } */
export async function createOrder(input) {
  const rz = razorpay();
  if (!rz) return NOT_CONFIGURED;
  if (!ordersReady()) {
    console.error('SUPABASE_URL or SUPABASE_SECRET_KEY is missing: refusing to start a payment that could not be recorded.');
    return { status: 503, body: { error: 'We could not take orders right now. Please try again in a few minutes.' } };
  }
  // Price every line (and any coupon) from the catalogue on the server; never trust an amount sent by the browser.
  const r = priceOrder(input?.items, input?.coupon);
  if (r.error) return { status: r.couponError ? 422 : 400, body: { error: r.error } };
  const amount = r.total * 100;
  if (amount < MIN_PAISE) return { status: 400, body: { error: 'The order total must be at least ₹1.' } };
  const notes = { items: r.lines.join(', ').slice(0, 250) };
  if (r.coupon) notes.coupon = `${r.coupon.code} (-₹${r.discount})`;

  try {
    const order = await rz.orders.create({
      amount,
      currency: 'INR',
      receipt: `fm_${Date.now().toString(36)}`,
      notes,
    });
    return { status: 200, body: { order_id: order.id, amount: order.amount, currency: order.currency, key_id: keys().id } };
  } catch (err) {
    const status = err?.statusCode;
    console.error('Razorpay create order failed:', status, err?.error?.description || err?.message || err);
    if (status === 401) return { status: 401, body: { error: 'The payment gateway rejected our credentials.' } };
    return { status: 500, body: { error: 'Could not start the payment. Please try again.' } };
  }
}

/** True only when razorpay_signature is HMAC-SHA256(order_id|payment_id, key secret). */
export function signatureValid(orderId, paymentId, signature) {
  const { secret } = keys();
  if (!secret || typeof signature !== 'string') return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Amount (paise) and status Razorpay holds for one of our orders, or null if it cannot be read. */
export async function razorpayOrder(orderId) {
  const rz = razorpay();
  if (!rz) return null;
  try { const o = await rz.orders.fetch(orderId); return { amount: o.amount, status: o.status }; }
  catch (err) { console.error('Razorpay order lookup failed:', err?.statusCode, err?.error?.description || err?.message); return null; }
}

/** POST /api/verify-payment  { razorpay_order_id, razorpay_payment_id, razorpay_signature } -> { verified } */
export function verifyPayment(input) {
  const { secret } = keys();
  if (!secret) return NOT_CONFIGURED;
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = input || {};
  if (![orderId, paymentId, signature].every(v => typeof v === 'string' && v.length > 0 && v.length < 200)) {
    return { status: 400, body: { verified: false, error: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required.' } };
  }
  if (!signatureValid(orderId, paymentId, signature)) {
    console.warn('Payment signature mismatch for order', orderId);
    return { status: 400, body: { verified: false, error: 'Payment could not be verified.' } };
  }
  return { status: 200, body: { verified: true, order_id: orderId, payment_id: paymentId } };
}

export const paymentsConfigured = () => Boolean(keys().id && keys().secret);
