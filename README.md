# FOR ME Studios

A 3D storefront for the FOR ME Studios clothing brand. A colourful, normally scrolling page: a 3D logo cloth in the hero, a centred product grid, the studio story, feedback and contact. Each product opens on its own page at `#product-id`.

## Run it

The site now runs on a small Node.js server (Node 20.12 or newer), which also handles online payments.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your Razorpay keys (Razorpay Dashboard → Account & Settings → API Keys):

   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```

   `.env` is in `.gitignore` and must never be committed. On a hosting service, set these two as environment variables instead.

3. Start the server:

   ```bash
   npm start
   ```

   Then open http://localhost:8000 (set `PORT` to change it).

`python3 -m http.server` still shows the site, but online payment will not work there because it has no backend.

## Deploy on Netlify

Netlify serves static files only, so the payment endpoints run there as Netlify Functions (`netlify/functions/`). `netlify.toml` already sets this up.

1. Deploy from Git: in Netlify, link this GitHub repository and choose the branch to deploy. A drag-and-drop upload does not include functions, so payments would not work.
2. Under Site configuration → Environment variables, add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Trigger a new deploy (Deploys → Trigger deploy → Deploy site). Environment variables only apply to deploys made after you add them.

## Payments (Razorpay Standard Checkout)

- `POST /api/create-order` takes `{ items: [{ id, qty }], coupon? }`, prices them (and the coupon) from `js/products.js` and `lib/coupons.js` on the server, and creates a Razorpay order. The browser never decides the amount.
- `POST /api/apply-coupon` takes `{ code, items }` and returns the discount and new total, so the checkout can show it before paying.
- The checkout page opens the Razorpay window with that order.
- `POST /api/verify-payment` checks the `razorpay_signature` with HMAC-SHA256 of `order_id|payment_id` using the key secret. The order is only confirmed if it matches.
- Cash on Delivery still works without the payment server.

Test mode: with `rzp_test_` keys, use Razorpay's test cards or UPI ID `success@razorpay` to complete a payment. No real money moves.

## Orders (Supabase)

Every order placed on the site is saved to the `orders` table in Supabase, so you can see them live in the Supabase dashboard (Table Editor → orders).

- `POST /api/save-order` prices the cart again on the server, checks the customer details, and for online payments checks the Razorpay signature and that the amount paid matches, before saving.
- Online orders are saved as `payment_status = paid`; Cash on Delivery orders as `pay_on_delivery`.
- Update the `status` column as you work on an order: new → confirmed → making → shipped → delivered (or cancelled / refunded).
- The table is closed to the public (row level security with no policies); only the server, using `SUPABASE_SECRET_KEY`, can read or write it.
- Needs `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env` locally and in Netlify's environment variables.

## Coupons

Codes live only on the server in `lib/coupons.js` (percent off, last valid date, minimum order). Current codes, both valid till 31 Dec 2026:

- `WINTER5` – 5% off any order
- `FORME10` – 10% off orders of ₹3,000 or more

The tappable offer tickets in the checkout are in `index.html` (`#cp-offers`); keep them in step with `lib/coupons.js`.

## Winter sale and pre-order

- `mrp` on a product is its original price; the site shows it struck through with the % off, and the snowmen in the banner hold up those percentages (`js/winter.js`).
- `PREORDER` in `js/products.js` sets the delivery time (22 days) and the closing date (31 Dec 2026). After that date the pre-order section and labels switch off by themselves.

## Edit the products

Everything lives in `js/products.js`: name, category, price, colour and description. Add `image: 'assets/products/photo.jpg'` to a piece to show a real photo (portrait, about 8:11) instead of the drawn illustration. `CURRENCY` at the top sets the currency symbol.

## Files

- `index.html` – markup for the scenes, bag, product panel and menu
- `css/style.css` – all styling
- `lib/payments.js` – Razorpay order creation and signature check, shared by both hosts below
- `lib/coupons.js` – coupon codes and order pricing (server only)
- `lib/orders.js` – saves placed orders to Supabase (server only)
- `server.js` – local Node server: serves the site and the payment endpoints
- `netlify/functions/` – the same endpoints as Netlify Functions; `netlify.toml` configures the deploy
- `js/main.js` – product grid, cart, wishlist, feedback, support, checkout (Razorpay or Cash on Delivery)
- `js/india.js` – states and cities for the checkout dropdowns
- `js/hero.js` – hero 3D cloth (three.js)
- `js/winter.js` – falling snow and the discount snowmen in the banner
- `js/cards.js` – draws the placeholder product cards
- `js/vendor/` – three.js r170 (MIT)
- `assets/` – logo files

Prices are in INR. The cart, wishlist, feedback, support tickets and placed orders are saved only in the visitor's own browser (localStorage). Placed orders are also saved to Supabase (see above).
