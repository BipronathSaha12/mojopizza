# Payment & Inventory Atomicity Specification — MOJO Pizza - 2X Toppings

## 1. Server-Authoritative Checkout Flow (`POST /api/orders/create-checkout`)
1. **Input Validation:** Request body validated with `zod`. Client supplies only ingredient `ObjectId`s (or `varietyId` + optional overrides), `quantity` (positive integer), `serviceType`, `deliveryAddress`, and `notes`. **Any price or total sent by the client is ignored.**
2. **Ingredient Aggregation & Stock Pre-Check:**
   - Compute total required units per `InventoryItem._id` across all pizzas in the order (accounting for `quantity` and deduplicating if the same topping appears across multiple pizzas).
   - Fetch all referenced `InventoryItem` documents from MongoDB in one query.
   - Verify every item exists, matches its expected `category` (`base`, `sauce`, `cheese`, `vegetable`), has `isAvailable === true`, and satisfies `item.stock >= requiredQty`.
   - If any item is insufficient, return `409 Conflict` with the exact item name and remaining stock.
3. **Integer Paise Pricing:**
   - For each pizza item:
     `unitPricePaise = base.pricePaise + sauce.pricePaise + cheese.pricePaise + sum(vegetables.pricePaise) + surchargePaise`
     `lineTotalPaise = unitPricePaise * quantity`
   - `totalPaise = sum(lineTotalPaise)` (strict integer; minimum ₹1 / 100 paise).
4. **Razorpay Test Order Creation:**
   - Calls `razorpay.orders.create({ amount: totalPaise, currency: 'INR', receipt: orderNumber, notes: { userId, store: 'MOJO Pizza - 2X Toppings' } })`.
   - Saves an `Order` document with `paymentStatus: 'pending'`, `inventoryDeducted: false`, `orderStatus: 'Order Received'`, and `razorpayOrderId: rzpOrder.id`.
   - Note: In local/test environments where `RAZORPAY_KEY_ID` is placeholder `rzp_test_replace_me` and `NODE_ENV !== 'production'`, a documented simulated test order mode (`order_sim_<hex>`) is available only if Razorpay credentials are unset, or standard Razorpay Test API when real test keys are configured.

---

## 2. Client Callback Verification (`POST /api/payments/verify`)
1. Requires authenticated `user` (`protect` middleware).
2. **IDOR Prevention:** Queries `Order.findOne({ _id: orderId, user: req.user.id })`. Never trusts `razorpay_order_id` from the request body for lookup or signature generation.
3. **HMAC-SHA256 Verification (DB-Authoritative):**
   ```js
   const payload = `${order.razorpayOrderId}|${razorpay_payment_id}`;
   const expectedSig = crypto
     .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
     .update(payload)
     .digest('hex');
   const isValid =
     expectedSig.length === razorpay_signature.length &&
     crypto.timingSafeEqual(
       Buffer.from(expectedSig, 'utf8'),
       Buffer.from(razorpay_signature, 'utf8')
     );
   ```
4. If invalid, returns `400 Bad Request` (`Payment signature verification failed`).
5. **Gateway Cross-Check:** When live/test Razorpay credentials are active (`getRazorpayClient()`), `verifyPayment` calls `razorpay.payments.fetch(razorpay_payment_id)` to verify `order_id`, exact `totalPaise` amount, `currency === 'INR'`, and captures `authorized` payments before confirming.
6. Calls `confirmPaidOrder({ orderId: order._id, razorpayPaymentId: razorpay_payment_id, paymentMethod, io })`, which generates `receiptNumber` (`RCPT-...`).
7. **Failure & Local Sandbox Flows:**
   - `POST /api/payments/mark-failed` records failed Razorpay modal attempts on `pending` orders (blocking future replay verification with `409`).
   - `POST /api/payments/dev-simulate` provides a local sandbox simulator strictly in `NODE_ENV=development` when placeholder Razorpay keys are active (returns `403 Forbidden` in production or whenever real keys are configured).

---

## 3. Raw-Body Webhook Fallback (`POST /api/payments/webhook`)
1. **Middleware Ordering:** Mounted in `app.js` **before** `express.json()` using `express.raw({ type: 'application/json' })` so `req.body` remains an unmodified `Buffer`.
2. **Signature Check:**
   - Reads `X-Razorpay-Signature` header.
   - Computes HMAC-SHA256 of raw `req.body` using `RAZORPAY_WEBHOOK_SECRET` and compares via `crypto.timingSafeEqual`.
   - Invalid signatures return `400 Bad Request`.
3. **Event Handling:**
   - Parses JSON after signature verification.
   - On `event === 'payment.captured'` (or `'order.paid'`), extracts `razorpay_order_id` and `razorpay_payment_id` from `payload.payment.entity`.
   - Looks up `Order.findOne({ razorpayOrderId })` and invokes `confirmPaidOrder()`.
   - Returns `200 OK` idempotently even if already processed so Razorpay stops retrying.

---

## 4. Idempotent & Atomic `confirmPaidOrder()` Service
1. **Atomic Claim:**
   ```js
   const claimedOrder = await Order.findOneAndUpdate(
     { _id: orderId, inventoryDeducted: false },
     {
       $set: {
         paymentStatus: 'paid',
         inventoryDeducted: true,
         razorpayPaymentId,
         paidAt: new Date(),
       },
     },
     { returnDocument: 'after', session }
   );
   ```
   - If `claimedOrder` is `null`, checks if the order already has `inventoryDeducted: true`: if so, returns `{ order: existingOrder, alreadyProcessed: true }` without touching stock or emitting duplicate `admin:newOrder` events!
2. **Conditional Atomic Stock Deduction:**
   - For each `(itemId, qty)` in the order's aggregated ingredient map:
     ```js
     const updated = await InventoryItem.findOneAndUpdate(
       { _id: itemId, stock: { $gte: qty } },
       { $inc: { stock: -qty } },
       { returnDocument: 'after', session }
     );
     ```
   - If any `updated` is `null` (concurrent oversell), aborts transaction (`409 Conflict`).
3. **Replica Set vs Standalone Local MongoDB Fallback:**
   - Attempts a Mongoose `ClientSession` transaction (`session.withTransaction(...)`).
   - If MongoDB returns error code `20` / `"Transaction numbers are only allowed on a replica set member or mongos"`, automatically falls back to non-transactional atomic claim + conditional `$inc` with compensating `$inc` rollback if a later item fails stock check.
4. **Post-Commit Notification:**
   - Emits `admin:newOrder` to `admin:orders` room via Socket.io.
