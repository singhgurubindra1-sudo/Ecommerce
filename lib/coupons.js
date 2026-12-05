// Coupon codes. They live on the server only, so a shopper cannot invent a discount:
// the browser asks /api/apply-coupon for the price, and /api/create-order applies the
// same coupon again before it asks Razorpay to charge.
//   percent: discount on the order subtotal
//   until:   last moment the code works (Indian time)
//   min:     smallest subtotal the code works on (rupees)

import { PRODUCTS } from '../js/products.js';

export const COUPONS = {
  WINTER5: { percent: 5, until: '2026-12-31T23:59:59+05:30', min: 0, label: 'Winter treat: 5% off' },
  FORME10: { percent: 10, until: '2026-12-31T23:59:59+05:30', min: 3000, label: 'FOR ME: 10% off orders over ₹3,000' },
};

const MAX_QTY = 9;

/** Checks the items and works out subtotal, discount and total in rupees. Returns { error } or the totals. */
export function priceOrder(items, code, now = Date.now()) {
  if (!Array.isArray(items) || !items.length || items.length > 20) return { error: 'Send the items you want to buy.' };
  let subtotal = 0;
  const lines = [], priced = [];
  for (const it of items) {
    const p = PRODUCTS.find(x => x.id === it?.id);
    const qty = Number(it?.qty);
    if (!p) return { error: `Unknown product: ${String(it?.id).slice(0, 40)}` };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: `Quantity for ${p.name} must be between 1 and ${MAX_QTY}.` };
    subtotal += p.price * qty;
    lines.push(`${p.id} x${qty}`);
    priced.push({ id: p.id, name: p.name, price: p.price, qty });
  }
  let coupon = null, discount = 0;
  if (code != null && String(code).trim()) {
    const key = String(code).trim().toUpperCase().slice(0, 30);
    const c = COUPONS[key];
    if (!c) return { error: 'That coupon code is not valid. Check the spelling and try again.', couponError: true };
    if (now > Date.parse(c.until)) return { error: `${key} has expired.`, couponError: true };
    if (subtotal < c.min) return { error: `${key} works on orders of ₹${c.min.toLocaleString('en-IN')} or more.`, couponError: true };
    discount = Math.round(subtotal * c.percent / 100);
    coupon = { code: key, percent: c.percent, label: c.label };
  }
  return { subtotal, discount, total: subtotal - discount, coupon, lines, items: priced };
}

/** POST /api/apply-coupon  { code, items: [{ id, qty }] } -> { code, percent, label, subtotal, discount, total } */
export function applyCoupon(input) {
  if (!input?.code || !String(input.code).trim()) return { status: 400, body: { error: 'Enter a coupon code first.' } };
  const r = priceOrder(input.items, input.code);
  if (r.error) return { status: r.couponError ? 422 : 400, body: { error: r.error } };
  return { status: 200, body: { ...r.coupon, subtotal: r.subtotal, discount: r.discount, total: r.total } };
}
