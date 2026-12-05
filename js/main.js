import { PRODUCTS, SIZES, CURRENCY, PREORDER } from './products.js';
import { drawCard, drawPhotoCard } from './cards.js';
import { initHero } from './hero.js';
import { initWinter } from './winter.js';
import { INDIA } from './india.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => CURRENCY + n.toLocaleString('en-IN');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const byId = id => PRODUCTS.find(p => p.id === id);
// Rounded down so we never claim more off than the real saving.
const pctOff = p => (p.mrp > p.price ? Math.floor((1 - p.price / p.mrp) * 100) : 0);
const fmtDate = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Selling price, then the struck-through original price and the saving when a piece has one.
function priceNodes(p) {
  const nodes = [el('span', 'now', money(p.price))];
  if (pctOff(p)) {
    const was = el('s', 'was', money(p.mrp));
    was.setAttribute('aria-label', `Original price ${money(p.mrp)}`);
    nodes.push(was, el('span', 'off', `${pctOff(p)}% off`));
  }
  return nodes;
}

/* ------------------------------------------------------------------ winter pre-order (see PREORDER in products.js) */
const preorderOpen = () => Date.now() <= Date.parse(PREORDER.until);
const deliveryBy = () => new Date(Date.now() + PREORDER.days * 864e5);
const preorderNote = () => `Pre-order: made for you and delivered within ${PREORDER.days} days, by ${fmtDate(deliveryBy())}. Pre-order is only available till 31st December 2026; prices may increase from January.`;

const state = { current: 0, size: 'M', qty: 1, checkout: [], fromCart: false, rating: 5, ticketType: '' };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

// Everything the shopper saves lives in this browser only until a backend is connected.
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
let bag = load('forme-bag', {});
let wish = load('forme-wish', []).filter(byId);
let feedback = load('forme-feedback', []);

/* ------------------------------------------------------------------ product images */
const thumbs = {};
const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

async function buildCards() {
  try { await Promise.race([Promise.all([document.fonts.load('400 19px Jost'), document.fonts.load('italic 400 30px "Cormorant Garamond"')]), new Promise(r => setTimeout(r, 2000))]); } catch { /* fallback fonts */ }
  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    if (p.images?.length) { thumbs[p.id] = p.images[0]; continue; }
    let cv = null;
    if (p.image) { try { cv = drawPhotoCard(await loadImage(p.image)); } catch { cv = null; } }
    thumbs[p.id] = (cv || drawCard(p, i)).toDataURL('image/jpeg', .86);
  }
}

/* ------------------------------------------------------------------ grid */
function makeCard(p, reveal, n = 0) {
  const card = el('article', reveal ? 'card rv' : 'card');
  if (reveal) card.style.transitionDelay = `${(n % 4) * 70}ms`;
  const pic = el('button', 'card-pic');
  pic.setAttribute('aria-label', `View ${p.name}`);
  const img = el('img');
  img.src = thumbs[p.id]; img.alt = `${p.name} in ${p.tone}`; img.loading = 'lazy';
  pic.append(img);
  const heart = el('button', 'heart');
  heart.dataset.wish = p.id;
  heart.addEventListener('click', () => toggleWish(p.id));
  const meta = el('p', '', p.cat);
  const price = el('b', 'price'); price.append(...priceNodes(p));
  meta.append(price);
  card.append(pic, heart);
  if (preorderOpen()) card.append(el('span', 'badge', 'Pre-order'));
  card.append(el('h3', '', p.name), meta);
  pic.addEventListener('click', () => go(p.id));
  if (fine && !reduce) {
    pic.addEventListener('pointermove', e => {
      const r = pic.getBoundingClientRect();
      pic.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 14}deg`);
      pic.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - .5) * 10}deg`);
    });
    pic.addEventListener('pointerleave', () => { pic.style.setProperty('--ry', '0deg'); pic.style.setProperty('--rx', '0deg'); });
  }
  return card;
}
function renderGrid() { PRODUCTS.forEach((p, i) => $('#grid').append(makeCard(p, true, i))); }

/* ------------------------------------------------------------------ routing: each product has its own page at #product-id */
let onProduct = false, savedScroll = 0, navClick = false, cameFromSite = false;
function go(hash) {
  navClick = true;
  if (location.hash.slice(1) === hash) route(); else location.hash = hash;
}
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  const p = byId(hash);
  const was = onProduct, clicked = navClick;
  navClick = false;
  ['#cart', '#wish', '#support', '#menu', '#checkout'].forEach(id => setOpen(id, false));
  if (p) {
    if (!was) { savedScroll = scrollY; cameFromSite = clicked; }
    onProduct = true;
    $$('main > *').forEach(s => (s.hidden = s.id !== 'product'));
    document.body.classList.add('on-product');
    fillProduct(p);
    scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  onProduct = false;
  $$('main > *').forEach(s => (s.hidden = s.id === 'product'));
  document.body.classList.remove('on-product');
  const sec = hash && document.getElementById(hash);
  if (clicked && sec) sec.scrollIntoView({ behavior: was || reduce ? 'instant' : 'smooth' });
  else if (was) scrollTo({ top: savedScroll, behavior: 'instant' });
  else if (sec && sec.closest('main')) sec.scrollIntoView({ behavior: 'instant' });
}

/* ------------------------------------------------------------------ panels */
const lock = () => {
  const panels = $$('.panel.open').length > 0;
  document.documentElement.classList.toggle('lock', panels || $$('#menu.open, .sheet.open').length > 0);
  document.body.classList.toggle('panel-open', panels);
};
function setOpen(id, on) { const e = $(id); e.classList.toggle('open', on); e.setAttribute('aria-hidden', String(!on)); lock(); }
const closeAll = () => ['#cart', '#wish', '#support', '#menu', '#checkout'].forEach(id => setOpen(id, false));
const only = id => { ['#cart', '#wish', '#support'].forEach(x => setOpen(x, x === id)); };

function showImage(p, n) {
  const list = p.images?.length ? p.images : [thumbs[p.id]];
  const img = $('#d-img');
  img.src = list[n]; img.alt = `${p.name} in ${p.tone}, view ${n + 1}`;
  [...$('#d-thumbs').children].forEach((t, k) => t.classList.toggle('on', k === n));
}
function fillProduct(p) {
  state.current = PRODUCTS.indexOf(p); state.qty = 1; $('#q-val').textContent = 1;
  const tw = $('#d-thumbs'); tw.textContent = '';
  if (p.images?.length > 1) p.images.forEach((src, n) => {
    const b = el('button'); b.setAttribute('aria-label', `Show photo ${n + 1}`);
    const im = el('img'); im.src = src; im.alt = ''; b.append(im);
    b.addEventListener('click', () => showImage(p, n));
    tw.append(b);
  });
  showImage(p, 0);
  $('#d-cat').textContent = p.cat;
  $('#d-name').textContent = p.name;
  $('#d-price').replaceChildren(...priceNodes(p));
  const po = preorderOpen();
  $('#buy-btn').textContent = po ? 'Pre-order now' : 'Buy now';
  $('#d-po').hidden = !po;
  if (po) $('#d-po').textContent = preorderNote();
  $('#d-desc').textContent = p.desc;
  $('#d-tone').textContent = p.tone;
  document.title = `${p.name} · FOR ME Studios`;

  const more = $('#pd-more'); more.textContent = '';
  if (p.story?.length) { more.append(el('h2', 'pd-h', 'About this piece')); p.story.forEach(t => more.append(el('p', 'pd-p', t))); }
  if (p.details?.length) {
    more.append(el('h2', 'pd-h', 'Design details'));
    const ul = el('ul', 'pd-list'); p.details.forEach(t => ul.append(el('li', '', t))); more.append(ul);
  }
  if (p.fabric?.length) {
    more.append(el('h2', 'pd-h', 'Fabric'));
    const dl = el('dl', 'pd-fab'); p.fabric.forEach(([k, v]) => dl.append(el('dt', '', k), el('dd', '', v))); more.append(dl);
  }

  const rel = $('#related'); rel.textContent = '';
  PRODUCTS.filter(x => x !== p).slice(0, 4).forEach(x => rel.append(makeCard(x, false)));
  syncWish();
}

/* ------------------------------------------------------------------ item rows (cart, wishlist, summary) */
function itemRow(p, sub, right, controls) {
  const row = el('div', 'item');
  const img = el('img'); img.src = thumbs[p.id]; img.alt = '';
  const mid = el('div');
  mid.append(el('h3', '', p.name), el('small', '', sub));
  if (controls) mid.append(controls);
  row.append(img, mid, right);
  return row;
}

/* ------------------------------------------------------------------ cart */
const cartLines = () => Object.keys(bag).filter(k => byId(k.split('|')[0])).map(k => { const [id, size] = k.split('|'); return { key: k, p: byId(id), size, qty: bag[k] }; });

function renderBag() {
  const lines = cartLines(), wrap = $('#cart-items');
  wrap.textContent = '';
  if (!lines.length) wrap.append(el('p', 'empty', 'Your cart is empty. Pick something you love from the collection.'));
  let total = 0, count = 0;
  lines.forEach(({ key, p, size, qty }) => {
    total += p.price * qty; count += qty;
    const q = el('div', 'qty');
    const minus = el('button', '', '−'), plus = el('button', '', '+');
    minus.setAttribute('aria-label', 'Decrease quantity'); plus.setAttribute('aria-label', 'Increase quantity');
    q.append(minus, el('span', '', qty), plus);
    const side = el('div', 'item-side');
    const rm = el('button', '', 'Remove');
    side.append(el('span', '', money(p.price * qty)), rm);
    const change = d => { if (d === 0 || bag[key] + d <= 0) delete bag[key]; else bag[key] = Math.min(9, bag[key] + d); save('forme-bag', bag); renderBag(); };
    minus.addEventListener('click', () => change(-1)); plus.addEventListener('click', () => change(1)); rm.addEventListener('click', () => change(0));
    wrap.append(itemRow(p, `${p.tone} · Size ${size}`, side, q));
  });
  $('#cart-total').textContent = money(total);
  $('#cart-foot').hidden = !lines.length;
  $('#bag-count').textContent = count;
}
function addToCart(p, size, qty) {
  const key = `${p.id}|${size}`;
  bag[key] = Math.min(9, (bag[key] || 0) + qty);
  save('forme-bag', bag); renderBag();
  const c = $('#bag-count'); c.classList.add('bump'); setTimeout(() => c.classList.remove('bump'), 300);
}

/* ------------------------------------------------------------------ wishlist */
function syncWish() {
  $$('[data-wish]').forEach(b => {
    const on = wish.includes(b.dataset.wish);
    b.classList.toggle('on', on); b.textContent = on ? '♥' : '♡';
    b.setAttribute('aria-label', on ? 'Remove from wishlist' : 'Add to wishlist');
    b.setAttribute('aria-pressed', String(on));
  });
  const on = wish.includes(PRODUCTS[state.current].id);
  $('#d-wish').textContent = on ? '♥ Saved to wishlist' : '♡ Add to wishlist';
  $('#d-wish').classList.toggle('on', on);
  $('#wish-count').textContent = wish.length;
}
function toggleWish(id) {
  const on = wish.includes(id);
  wish = on ? wish.filter(x => x !== id) : [...wish, id];
  save('forme-wish', wish); syncWish(); renderWish();
  toast(on ? 'Removed from your wishlist' : `${byId(id).name} saved to your wishlist`);
}
function renderWish() {
  const wrap = $('#wish-items');
  wrap.textContent = '';
  if (!wish.length) wrap.append(el('p', 'empty', 'Nothing saved yet. Tap the heart on any piece to keep it here.'));
  wish.forEach(id => {
    const p = byId(id);
    const side = el('div', 'item-side');
    const rm = el('button', '', 'Remove');
    rm.addEventListener('click', () => toggleWish(id));
    side.append(el('span', '', money(p.price)), rm);
    const view = el('button', 'mini', 'Choose size');
    view.addEventListener('click', () => go(p.id));
    wrap.append(itemRow(p, `${p.cat} · ${p.tone}`, side, view));
  });
}

/* ------------------------------------------------------------------ checkout (online via Razorpay, or Cash on Delivery) */
function openCheckout(lines, fromCart) {
  if (!lines.length) return;
  state.checkout = lines; state.fromCart = fromCart;
  const wrap = $('#co-items'); wrap.textContent = '';
  lines.forEach(({ p, size, qty }) => {
    const side = el('div', 'item-side'); side.append(el('span', '', money(p.price * qty)));
    wrap.append(itemRow(p, `${p.tone} · Size ${size} · Qty ${qty}`, side));
  });
  coupon = null; $('#cp-code').value = ''; $('#cp-msg').textContent = '';
  renderTotals();
  $('#co-po').hidden = !preorderOpen();
  if (preorderOpen()) $('#co-po').textContent = preorderNote();
  $('#co-err').textContent = '';
  syncPay(); setBusy(false);
  $('#co-main').hidden = false; $('#co-done').hidden = true;
  ['#cart', '#wish', '#support'].forEach(x => setOpen(x, false));
  setOpen('#checkout', true);
  $('#checkout').scrollTop = 0;
}
/* coupons: the server checks the code and returns the discounted total, so the browser never decides the price */
let coupon = null;
const itemsOf = lines => lines.map(l => ({ id: l.p.id, qty: l.qty }));
function totals() {
  const subtotal = state.checkout.reduce((s, l) => s + l.p.price * l.qty, 0);
  const discount = coupon ? coupon.discount : 0;
  return { subtotal, discount, total: subtotal - discount };
}
function renderTotals() {
  const { subtotal, discount, total } = totals();
  const mrp = state.checkout.reduce((s, l) => s + (l.p.mrp || l.p.price) * l.qty, 0);
  $('#co-subtotal').textContent = money(subtotal);
  $('#co-disc-row').hidden = !coupon;
  if (coupon) { $('#co-disc-label').textContent = `Coupon ${coupon.code} (${coupon.percent}% off)`; $('#co-disc').textContent = '− ' + money(discount); }
  $('#co-total').textContent = $('#co-total-btn').textContent = money(total);
  const saved = mrp - total;
  $('#co-saved').textContent = saved > 0 ? `You save ${money(saved)} on this order` : '';
  $('#cp-row').hidden = $('#cp-offers').hidden = !!coupon;
  $('#cp-on').hidden = !coupon;
  if (coupon) $('#cp-on-text').replaceChildren(el('b', '', coupon.code), ` applied. You save ${money(discount)} more.`);
}
async function applyCoupon(code) {
  code = String(code || '').trim().toUpperCase();
  const msg = $('#cp-msg');
  if (!code) { msg.textContent = 'Enter a coupon code first.'; $('#cp-code').focus(); return; }
  $('#cp-apply').disabled = true; msg.textContent = '';
  try {
    const r = await postJson('/api/apply-coupon', { code, items: itemsOf(state.checkout) }, 'Coupons cannot be checked right now. Please try again in a moment.');
    if (r.total !== totals().subtotal - r.discount) throw new Error('Prices have changed since you opened this page. Refresh the page and try again.');
    coupon = { code: r.code, percent: r.percent, discount: r.discount };
    $('#cp-code').value = '';
    renderTotals();
    toast(`${r.code} applied: ${money(r.discount)} off`);
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    $('#cp-apply').disabled = false;
  }
}
const OTHER = 'Other';
function fillCities() {
  const state = $('#co-state').value, city = $('#co-city');
  city.textContent = '';
  city.append(new Option(state ? 'Select city' : 'Select state first', ''));
  if (state) { INDIA[state].forEach(c => city.append(new Option(c, c))); city.append(new Option('Other (type it below)', OTHER)); }
  city.disabled = !state;
  $('#co-city-other-wrap').hidden = true;
}
const payMode = () => ($('#co-cod').checked ? 'cod' : 'online');
function syncPay() {
  const cod = payMode() === 'cod';
  $('#co-submit-label').textContent = cod ? 'Place order' : 'Pay securely';
  $('#co-total-label').textContent = cod ? 'Total to pay on delivery' : 'Total to pay now';
}
let confirming = false;
function setBusy(on, label) {
  const b = $('#co-submit');
  b.disabled = on;
  if (on) $('#co-submit-label').textContent = label; else syncPay();
}
const fail = msg => { confirming = false; setBusy(false); $('#co-err').textContent = msg; };

async function postJson(url, body, offline = 'Online payment is not available right now. Choose Cash on Delivery or try again later.') {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let data = {};
  try { data = await res.json(); } catch { /* not JSON: no payment server behind this page */ }
  if (!res.ok) throw new Error(data.error || offline);
  return data;
}

function finishOrder(order) {
  save('forme-orders', [...load('forme-orders', []), order]);
  if (state.fromCart) { bag = {}; save('forme-bag', bag); renderBag(); }
  const first = order.customer.name.split(' ')[0];
  $('#co-done-text').textContent = order.payment === 'Cash on Delivery'
    ? `Thank you, ${first}. Your order ${order.id} is confirmed. Please keep ${money(order.total)} ready in cash for delivery.`
    : `Thank you, ${first}. We received your payment of ${money(order.total)} and your order ${order.id} is confirmed. Payment reference: ${order.paymentId}.`;
  if (order.preorder) $('#co-done-text').textContent += ` As a pre-order, it will reach you by ${fmtDate(new Date(order.deliveryBy))}.`;
  coupon = null;
  confirming = false; setBusy(false);
  $('#co-main').hidden = true; $('#co-done').hidden = false;
  $('#checkout').scrollTop = 0;
}

// Sends the order to the shop's order book (Supabase, via /api/save-order). The server prices it again.
const saveRemote = (order, payment, rz = {}) => postJson('/api/save-order', {
  payment,
  items: order.items.map(i => ({ id: i.id, size: i.size, qty: i.qty })),
  coupon: order.coupon || undefined,
  customer: order.customer,
  razorpay_order_id: rz.razorpay_order_id, razorpay_payment_id: rz.razorpay_payment_id, razorpay_signature: rz.razorpay_signature,
}, 'We could not place your order right now. Please check your connection and try again.');

async function placeCod(order) {
  setBusy(true, 'Placing your order…');
  try {
    const saved = await saveRemote(order, 'cod');
    if (saved.total !== order.total) throw new Error('Prices have changed since you opened this page. Refresh the page and try again.');
    finishOrder({ ...order, id: saved.order_no });
  } catch (err) {
    fail(err.message);
  }
}

async function payOnline(order) {
  if (!window.Razorpay) return fail('The payment window could not load. Check your connection, or choose Cash on Delivery.');
  setBusy(true, 'Starting payment…');
  let rz;
  try {
    rz = await postJson('/api/create-order', { items: order.items.map(i => ({ id: i.id, qty: i.qty })), coupon: order.coupon || undefined });
  } catch (err) {
    return fail(err.message);
  }
  if (rz.amount !== order.total * 100) return fail('Prices have changed since you opened this page. Refresh the page and try again.');

  let lastFailure = '';
  const checkout = new window.Razorpay({
    key: rz.key_id,
    order_id: rz.order_id,
    amount: rz.amount,
    currency: rz.currency,
    name: 'FOR ME Studios',
    description: order.items.map(i => `${i.name} (${i.size}) × ${i.qty}`).join(', ').slice(0, 250),
    image: new URL('assets/logo-mark.png', location.href).href,
    prefill: { name: order.customer.name, contact: order.customer.phone.replace(/\s/g, '') },
    notes: { shop_order: order.id },
    theme: { color: '#dc1470' },
    handler: async resp => {
      confirming = true;
      setBusy(true, 'Confirming payment…');
      try {
        const v = await postJson('/api/verify-payment', {
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
        });
        if (!v.verified) throw new Error('not verified');
      } catch {
        fail(`We could not confirm your payment. If money was taken, raise a support ticket with payment reference ${resp.razorpay_payment_id} and we will sort it out.`);
        return;
      }
      setBusy(true, 'Saving your order…');
      try {
        const saved = await saveRemote(order, 'online', resp);
        finishOrder({ ...order, id: saved.order_no || order.id, payment: 'Paid online', paymentId: resp.razorpay_payment_id, razorpayOrderId: resp.razorpay_order_id });
      } catch (err) {
        fail(`Your payment went through (reference ${resp.razorpay_payment_id}), but we could not record the order: ${err.message} Please raise a support ticket with this reference and we will sort it out.`);
      }
    },
    modal: {
      ondismiss: () => { if (!confirming) fail(lastFailure ? `Payment failed: ${lastFailure} Your order has not been placed.` : 'Payment cancelled. Your order has not been placed.'); },
    },
  });
  // Razorpay keeps its window open after a failed attempt so the shopper can retry; remember why it failed.
  checkout.on('payment.failed', r => {
    lastFailure = r?.error?.description || 'please try again or choose another method.';
    $('#co-err').textContent = `Payment failed: ${lastFailure}`;
  });
  setBusy(true, 'Waiting for payment…');
  checkout.open();
}

function placeOrder(e) {
  e.preventDefault();
  if ($('#co-submit').disabled) return;
  const v = id => $(id).value.trim();
  const checks = [
    ['#co-name', v('#co-name').length >= 2, 'Enter your full name.'],
    ['#co-phone', /^[6-9]\d{9}$/.test(v('#co-phone')), 'Enter a valid 10-digit Indian mobile number.'],
    ['#co-address', v('#co-address').length >= 6, 'Enter your full address.'],
    ['#co-state', !!v('#co-state'), 'Select your state.'],
    ['#co-city', !!v('#co-city'), 'Select your city.'],
    ['#co-city-other', v('#co-city') !== OTHER || v('#co-city-other').length >= 2, 'Enter the name of your city, town or village.'],
    ['#co-pin', /^[1-9]\d{5}$/.test(v('#co-pin')), 'Enter a valid 6-digit PIN code.'],
  ];
  const bad = checks.find(c => !c[1]);
  if (bad) { $('#co-err').textContent = bad[2]; $(bad[0]).focus(); return; }
  $('#co-err').textContent = '';
  const { subtotal, discount, total } = totals();
  const order = {
    id: 'FM' + Date.now().toString(36).toUpperCase().slice(-7), date: new Date().toISOString(), payment: 'Cash on Delivery',
    subtotal, discount, coupon: coupon?.code || '', total,
    preorder: preorderOpen(), deliveryBy: preorderOpen() ? deliveryBy().toISOString() : '',
    items: state.checkout.map(l => ({ id: l.p.id, name: l.p.name, size: l.size, qty: l.qty, price: l.p.price })),
    customer: { name: v('#co-name'), phone: '+91 ' + v('#co-phone'), address: v('#co-address'), city: v('#co-city') === OTHER ? v('#co-city-other') : v('#co-city'), state: v('#co-state'), pin: v('#co-pin') },
  };
  if (payMode() === 'online') payOnline(order); else placeCod(order);
}

/* ------------------------------------------------------------------ feedback */
function renderStars() {
  const wrap = $('#fb-stars'); wrap.textContent = '';
  for (let n = 1; n <= 5; n++) {
    const b = el('button', n <= state.rating ? 'on' : '', '★');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(n === state.rating)); b.setAttribute('aria-label', `${n} star${n > 1 ? 's' : ''}`);
    b.addEventListener('click', () => { state.rating = n; renderStars(); });
    wrap.append(b);
  }
}
function renderFeedback() {
  const list = $('#fb-list'); list.textContent = '';
  if (!feedback.length) {
    $('#fb-avg').textContent = 'No feedback yet';
    list.append(el('p', 'empty', 'Be the first to share what you think.'));
    return;
  }
  const avg = feedback.reduce((s, f) => s + f.rating, 0) / feedback.length;
  $('#fb-avg').textContent = `${avg.toFixed(1)} ★ from ${feedback.length} review${feedback.length > 1 ? 's' : ''}`;
  [...feedback].reverse().forEach(f => {
    const card = el('article', 'fb-card');
    card.append(el('p', 'fb-stars', '★'.repeat(f.rating) + '☆'.repeat(5 - f.rating)), el('p', 'fb-text', f.text),
      el('p', 'fb-by', `${f.name}${f.product ? ' · ' + f.product : ''} · ${new Date(f.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`));
    list.append(card);
  });
}

/* ------------------------------------------------------------------ support tickets */
const TICKET_TYPES = ['Shipping issue', 'Order issue', 'Other issue'];
let tickets = load('forme-tickets', []);
function renderTypes() {
  const wrap = $('#sp-types'); wrap.textContent = '';
  TICKET_TYPES.forEach(t => {
    const b = el('button', t === state.ticketType ? 'on' : '', t);
    b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(t === state.ticketType));
    b.addEventListener('click', () => { state.ticketType = t; renderTypes(); });
    wrap.append(b);
  });
}
function renderTickets() {
  const list = $('#sp-list'); list.textContent = '';
  $('#sp-list-h').hidden = !tickets.length;
  [...tickets].reverse().forEach(t => {
    const card = el('article', 'sp-card');
    const top = el('p', 'sp-top'); top.append(el('b', '', t.id), el('span', 'sp-status', 'Open'));
    card.append(top, el('p', 'fb-by', `${t.type}${t.order ? ' · Order ' + t.order : ''} · ${new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`), el('p', 'fb-text', t.text));
    list.append(card);
  });
}
function submitTicket(e) {
  e.preventDefault();
  const v = id => $(id).value.trim(), err = (msg, id) => { $('#sp-err').textContent = msg; $(id)?.focus(); };
  if (!state.ticketType) return err('Choose what your query is about.');
  if (v('#sp-name').length < 2) return err('Enter your name.', '#sp-name');
  if (!/^[6-9]\d{9}$/.test(v('#sp-phone'))) return err('Enter a valid 10-digit Indian mobile number.', '#sp-phone');
  if (v('#sp-text').length < 10) return err('Describe your query in a few words.', '#sp-text');
  const t = { id: 'TKT' + Date.now().toString(36).toUpperCase().slice(-6), type: state.ticketType, name: v('#sp-name'), phone: '+91 ' + v('#sp-phone'), order: v('#sp-order'), text: v('#sp-text'), date: new Date().toISOString() };
  tickets.push(t); save('forme-tickets', tickets);
  e.target.reset(); state.ticketType = ''; $('#sp-err').textContent = '';
  renderTypes(); renderTickets();
  toast(`Ticket ${t.id} created`);
  $('#sp-list-h').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ------------------------------------------------------------------ UI */
function bindUI() {
  $$('[data-go]').forEach(b => b.addEventListener('click', () => { closeAll(); go(b.dataset.go); }));
  $('#back-btn').addEventListener('click', () => (cameFromSite ? history.back() : go('collection')));
  addEventListener('hashchange', route);
  $$('[data-close]').forEach(b => b.addEventListener('click', () => setOpen('#' + b.parentElement.id, false)));
  $('#scrim').addEventListener('click', closeAll);
  $('#bag-btn').addEventListener('click', () => ($('#cart').classList.contains('open') ? closeAll() : only('#cart')));
  $('#wish-btn').addEventListener('click', () => ($('#wish').classList.contains('open') ? closeAll() : only('#wish')));
  $('#menu-btn').addEventListener('click', () => setOpen('#menu', true));
  $('#support-btn').addEventListener('click', () => { $('#sp-err').textContent = ''; only('#support'); });
  $('#sp-form').addEventListener('submit', submitTicket);
  renderTypes(); renderTickets();
  addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 30);
  const baseTitle = document.title;
  addEventListener('hashchange', () => { if (!byId(decodeURIComponent(location.hash.slice(1)))) document.title = baseTitle; });
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const sizes = $('#d-sizes');
  SIZES.forEach(s => {
    const b = el('button', s === state.size ? 'on' : '', s);
    b.addEventListener('click', () => { state.size = s; [...sizes.children].forEach(c => c.classList.toggle('on', c === b)); });
    sizes.append(b);
  });
  const setQty = q => { state.qty = clamp(q, 1, 9); $('#q-val').textContent = state.qty; };
  $('#q-minus').addEventListener('click', () => setQty(state.qty - 1));
  $('#q-plus').addEventListener('click', () => setQty(state.qty + 1));
  $('#add-btn').addEventListener('click', () => {
    const p = PRODUCTS[state.current];
    addToCart(p, state.size, state.qty);
    toast(`${p.name} added to your cart`);
    only('#cart');
  });
  $('#buy-btn').addEventListener('click', () => openCheckout([{ p: PRODUCTS[state.current], size: state.size, qty: state.qty }], false));
  $('#d-wish').addEventListener('click', () => toggleWish(PRODUCTS[state.current].id));
  $('#checkout-btn').addEventListener('click', () => openCheckout(cartLines(), true));
  $('#co-form').addEventListener('submit', placeOrder);
  $('#cp-apply').addEventListener('click', () => applyCoupon($('#cp-code').value));
  $('#cp-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon($('#cp-code').value); } });
  $('#cp-remove').addEventListener('click', () => { coupon = null; $('#cp-msg').textContent = ''; renderTotals(); });
  $$('#cp-offers [data-code]').forEach(b => b.addEventListener('click', () => applyCoupon(b.dataset.code)));
  $$('input[name="pay"]').forEach(r => r.addEventListener('change', () => { $('#co-err').textContent = ''; syncPay(); }));
  Object.keys(INDIA).forEach(st => $('#co-state').append(new Option(st, st)));
  $('#co-state').addEventListener('change', fillCities);
  $('#co-city').addEventListener('change', () => { $('#co-city-other-wrap').hidden = $('#co-city').value !== OTHER; });
  $$('.tel-in, .num-in').forEach(i => i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, i.maxLength); }));
  $('#co-done-btn').addEventListener('click', () => { closeAll(); $('#co-form').reset(); fillCities(); });

  const sel = $('#fb-product');
  sel.append(new Option('The store in general', ''));
  PRODUCTS.forEach(p => sel.append(new Option(p.name, p.name)));
  renderStars();
  $('#fb-form').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#fb-name').value.trim(), text = $('#fb-text').value.trim();
    if (!name) { toast('Add your name to send feedback.'); $('#fb-name').focus(); return; }
    if (text.length < 5) { toast('Write a few words of feedback first.'); $('#fb-text').focus(); return; }
    feedback.push({ name, text, product: sel.value, rating: state.rating, date: new Date().toISOString() });
    save('forme-feedback', feedback); renderFeedback();
    e.target.reset(); state.rating = 5; renderStars();
    toast('Thank you for your feedback.');
  });
  $('#news-form').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#news-email');
    if (!/^\S+@\S+\.\S+$/.test(input.value.trim())) { toast('Enter a valid email address to subscribe.'); input.focus(); return; }
    input.value = ''; toast('Thank you. You are on the list.');
  });

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach(x => io.observe(x));
}

/* ------------------------------------------------------------------ pre-order section */
function renderPreorder() {
  const sec = $('#preorder');
  if (!preorderOpen()) { sec.remove(); $$('[data-go="preorder"]').forEach(b => b.remove()); return; }
  $$('.po-days').forEach(x => (x.textContent = PREORDER.days));
  $$('.po-date').forEach(x => (x.textContent = fmtDate(deliveryBy())));
  const list = $('#po-list');
  PRODUCTS.forEach(p => {
    const row = el('article', 'po-item rv');
    const img = el('img'); img.src = thumbs[p.id]; img.alt = `${p.name} in ${p.tone}`; img.loading = 'lazy';
    const mid = el('div', 'po-mid');
    const price = el('p', 'price'); price.append(...priceNodes(p));
    mid.append(el('small', '', p.cat), el('h3', '', p.name), price);
    const btn = el('button', 'btn solid', 'Pre-order');
    btn.addEventListener('click', () => go(p.id));
    row.append(img, mid, btn);
    img.addEventListener('click', () => go(p.id));
    list.append(row);
  });
  const clock = () => {
    const ms = Date.parse(PREORDER.until) - Date.now();
    if (ms <= 0) { $('#po-clock').textContent = 'Closed'; return; }
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
    $('#po-clock').textContent = `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  };
  clock(); setInterval(clock, 30000);
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  const fill = $('#loader-fill');
  fill.style.width = '35%';
  $('#p-count').textContent = PRODUCTS.length;
  await buildCards();
  renderGrid();
  fill.style.width = '75%';
  const deals = PRODUCTS.filter(pctOff).map(p => ({ id: p.id, name: p.name, short: p.name.split(' ')[0], percent: pctOff(p) }));
  if (deals.length) $('#sale-max').textContent = Math.max(...deals.map(d => d.percent));
  initWinter($('#home'), deals, id => go(id));
  renderPreorder();
  try { initHero(); } catch (err) { console.warn('WebGL unavailable', err); $('#gl').style.display = 'none'; }
  bindUI();
  renderBag(); renderWish(); syncWish(); renderFeedback();
  route();
  fill.style.width = '100%';
  setTimeout(() => document.body.classList.add('ready'), 450);
}
boot();
