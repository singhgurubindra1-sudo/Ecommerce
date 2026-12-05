// Netlify Function for POST /api/apply-coupon. Logic lives in lib/coupons.js.
import { applyCoupon } from '../../lib/coupons.js';

export default async req => {
  if (req.method !== 'POST') return Response.json({ error: 'Use POST.' }, { status: 405 });
  let input;
  try { input = await req.json(); } catch { return Response.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  const { status, body } = applyCoupon(input);
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/apply-coupon' };
