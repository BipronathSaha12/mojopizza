# Stripe Payment & Inventory Atomicity Specification — MOJO Pizza - 2X Toppings

## 1. High-Scale Architecture Goals
The payment pipeline is designed to remain consistent and race-free under heavy concurrent load:
- **Zero Client Price Trust:** Totals are computed exclusively on the server in integer **paise** (`INR`).
- **Idempotent Gateway Calls:** Every `stripe.checkout.sessions.create` and `stripe.refunds.create` passes a deterministic `idempotencyKey`.
- **Dual-Path Verification:** Orders confirm either via immediate return-URL verification (`POST /api/payments/verify`) or asynchronous raw-body Stripe webhooks (`POST /api/payments/webhook`).
- **O(1) Webhook Deduplication:** Every received Stripe `event.id` is claimed atomically in `WebhookEvent` (unique index + 30-day TTL).
- **Automatic Refund Safety Net:** If concurrent buyers exhaust an ingredient after payment capture on Stripe, `confirmPaidOrder()` rolls back atomically and issues an automatic `stripe.refunds.create(...)`, marking the order `paymentStatus: 'refunded'`.

---

## 2. Server-Authoritative Checkout Flow (`POST /api/orders/create-checkout`)
1. **Input Validation:** Request body validated with `zod`. Client supplies only ingredient `ObjectId`s (or `varietyId`), `quantity` (integer `1..20`), `serviceType`, `deliveryAddress`, and `notes`. **Any client-supplied prices or totals are ignored.**
2. **Ingredient Aggregation & Stock Pre-Check:**
   - Compute total required units per `InventoryItem._id` across all pizzas in the order.
   - Fetch all referenced `InventoryItem` documents in one `.lean()` query.
   - Verify each item matches its expected `category` (`base`, `sauce`, `cheese`, `vegetable`), has `isAvailable === true`, and satisfies `item.stock >= requiredQty`.
   - If insufficient, return `409 Conflict` with the item name and available stock.
3. **Integer Paise Pricing:**
   - For each pizza item:
     `unitPricePaise = base.pricePaise + sauce.pricePaise + cheese.pricePaise + sum(vegetables.pricePaise) + surchargePaise`
     `lineTotalPaise = unitPricePaise * quantity`
   - `totalPaise = sum(lineTotalPaise)` (strict integer; minimum ₹1 / `100` paise).
4. **Idempotent Stripe Checkout Session Creation (`server/src/config/stripe.js`):**
   - Configured with `maxNetworkRetries: 3` and `timeout: 15000` ms.
   - Pre-allocates `orderId` (`mongoose.Types.ObjectId`) and `orderNumber`, then calls:
     ```js
     stripe.checkout.sessions.create(
       {
         mode: 'payment',
         customer_email: req.user.email,
         client_reference_id: orderId.toString(),
         expires_at: Math.floor(expiresAt.getTime() / 1000), // 30 mins
         line_items: [/* unit_amount: unitPricePaise, currency: 'inr' */],
         metadata: { orderId, orderNumber, userId },
         payment_intent_data: { metadata: { orderId, orderNumber, userId } },
         success_url: `${CLIENT_URL}/checkout?stripe_status=success&order_id=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
         cancel_url: `${CLIENT_URL}/checkout?stripe_status=canceled&order_id=${orderId}`,
       },
       { idempotencyKey } // `chk_${userId}_${headerKey}` or `chk_${orderNumber}`
     );
     ```
   - Saves an `Order` document with `paymentProvider: 'stripe'`, `paymentStatus: 'pending'`, `inventoryDeducted: false`, `orderStatus: 'Order Received'`, `stripeSessionId`, and `expiresAt`.
   - If `Order.create` throws after creating the Stripe session, the server immediately expires the orphaned Stripe session via `stripe.checkout.sessions.expire(stripeSessionId)`.
   - **Local Dev Sandbox:** When `STRIPE_SECRET_KEY` is still a placeholder (`sk_test_replace_me`) and `NODE_ENV !== 'production'`, `createCheckout` creates a simulated `cs_sim_...` session (`paymentProvider: 'stripe_sandbox'`, `simulated: true`).

---

## 3. Return-URL Session Verification (`POST /api/payments/verify`)
1. Requires authenticated `user` (`protect` + `requireRole('user')`).
2. **IDOR Prevention:** Queries `Order.findOne({ _id: orderId, user: req.user.id })`.
3. **State Guards:**
   - Already `paid` & `inventoryDeducted`: returns `200` with `alreadyProcessed: true`.
   - `refunded` or `failed`: returns `409 Conflict` to prevent replay.
   - `sessionId !== order.stripeSessionId`: returns `400 Bad Request`.
4. **Server-to-Server Stripe Retrieval:**
   - Calls `stripe.checkout.sessions.retrieve(order.stripeSessionId, { expand: ['payment_intent'] })`.
   - Enforces `session.metadata.orderId === order._id.toString()`, `session.metadata.userId === req.user.id`, `session.payment_status === 'paid'`, `Number(session.amount_total) === order.totalPaise`, and `session.currency.toLowerCase() === 'inr'`.
5. **Confirmation or Auto-Refund:**
   - Calls `confirmPaidOrder({ orderId: order._id, stripePaymentIntentId, paymentMethod, io })`.
   - If `confirmPaidOrder` throws `err.isStockShortage` (`409` due to concurrent stock exhaustion), calls `issueAutomaticStockShortageRefund()` (`stripe.refunds.create(..., { idempotencyKey: 'auto_refund_' + orderId })`), updates `Order` to `paymentStatus: 'refunded'`, and returns `409` notifying the customer of the full automatic refund.
6. **Failure & Local Sandbox Endpoints:**
   - `POST /api/payments/mark-failed` records canceled/failed attempts on `pending` orders (`paymentStatus: 'failed'`).
   - `POST /api/payments/dev-simulate` is strictly restricted to `NODE_ENV=development` when `isStripeConfigured()` is `false` (returns `403 Forbidden` otherwise).

---

## 4. Raw-Body Stripe Webhook (`POST /api/payments/webhook`)
1. **Middleware Ordering (`server/src/app.js`):**
   - Mounted **before** `express.json()` and **before** `apiLimiter` using `express.raw({ type: 'application/json', limit: '256kb' })` so `req.body` stays an exact `Buffer` and Stripe webhook bursts are never rate-limited.
2. **Signature Verification:**
   - Verifies `Stripe-Signature` via `Stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret)`.
   - Missing or invalid signatures return `400 Bad Request`.
3. **O(1) Distributed Event Deduplication (`WebhookEvent.js`):**
   - Inserts `{ eventId: event.id, provider: 'stripe', eventType: event.type }` into `WebhookEvent` (unique index on `eventId`, 30-day TTL).
   - Duplicate key (`11000`) immediately returns `200 { received: true, deduplicated: true, processed: false }`.
   - On unexpected `5xx` errors, the `WebhookEvent` record is deleted so Stripe can safely retry.
4. **Handled Stripe Events:**
   - `checkout.session.completed` / `checkout.session.async_payment_succeeded`: validates `payment_status === 'paid'`, `amount_total === order.totalPaise`, and `currency === 'inr'`, then calls `confirmPaidOrder()` (issuing automatic refund if concurrent stock exhaustion occurs).
   - `checkout.session.expired` / `checkout.session.async_payment_failed`: marks matching `pending` order as `paymentStatus: 'failed'`.
   - `payment_intent.payment_failed`: marks matching `pending` order as `paymentStatus: 'failed'` with `last_payment_error.message`.
   - `charge.refunded`: syncs `paymentStatus: 'refunded'` and `refundedAt`.

---

## 5. Idempotent & Atomic `confirmPaidOrder()` Service (`server/src/services/orderConfirmationService.js`)
1. **Atomic Claim:**
   ```js
   const claimedOrder = await Order.findOneAndUpdate(
     { _id: orderId, inventoryDeducted: false, paymentStatus: { $ne: 'refunded' } },
     {
       $set: {
         paymentStatus: 'paid',
         inventoryDeducted: true,
         stripePaymentIntentId,
         paymentMethod,
         receiptNumber,
         paymentFailureReason: null,
         paidAt: new Date(),
       },
     },
     { returnDocument: 'after', session }
   );
   ```
   - Partial unique indexes on `stripeSessionId` and `stripePaymentIntentId` (`partialFilterExpression: { $type: 'string' }`) prevent payment-intent replay across orders without colliding on unset/null values.
2. **Conditional Atomic Stock Deduction:**
   - Ingredients are sorted deterministically by `itemId` to prevent lock-order deadlocks under concurrency.
   - Each `(itemId, qty)` executes:
     ```js
     const updated = await InventoryItem.findOneAndUpdate(
       { _id: itemId, isAvailable: true, stock: { $gte: qty } },
       { $inc: { stock: -qty } },
       { returnDocument: 'after', session }
     );
     ```
   - If `updated` is `null`, throws `AppError` with `isStockShortage = true` (`409`).
3. **Replica Set Transaction & Standalone Fallback:**
   - Runs inside `session.withTransaction(...)` on MongoDB replica sets (Atlas).
   - If running on standalone MongoDB without replica set support (error code `20`), falls back to atomic claim + conditional `$inc` with compensating `$inc` rollback and `$unset: { stripePaymentIntentId: '' }`.
4. **Post-Commit Cache Invalidation & Socket Broadcast:**
   - Calls `invalidateOptionsCache()` and emits `admin:newOrder` to `admin:orders`.
