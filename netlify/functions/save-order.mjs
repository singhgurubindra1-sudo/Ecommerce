// Netlify Function for POST /api/save-order. Logic lives in lib/orders.js.
import { saveOrder } from '../../lib/orders.js';

export default async req => {
  if (req.method !== 'POST') return Response.json({ error: 'Use POST.' }, { status: 405 });
  let input;
  try { input = await req.json(); } catch { return Response.json({ error: 'Request body must be valid JSON.' }, { status: 400 }); }
  const { status, body } = await saveOrder(input);
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/save-order' };
