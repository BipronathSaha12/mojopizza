# Security Architecture & Audit Checklist — MOJO Pizza - 2X Toppings

## 1. Defense-in-Depth Controls

| Control Area | Implementation | File(s) |
|---|---|---|
| **Password Hashing** | `bcryptjs` with cost factor `12` in Mongoose `User` pre-save / seeders; `password` field has `select: false`. | `server/src/models/User.js`, `seedAdminAndInventory.js`, `seedTestUsers.js` |
| **Token Hygiene (Email & Reset)** | Raw 32-byte crypto token sent in email; **SHA-256 hash** stored in DB (`verificationTokenHash`, `resetPasswordTokenHash`) with explicit expiry (`24h` verify, `30m` reset). Single-use: cleared upon consumption; cooldown preserves retryability on transient mail errors. | `server/src/utils/tokenUtils.js`, `authController.js` |
| **JWT & Strict RBAC** | `jsonwebtoken` HS256 signed with `JWT_SECRET`; `protect` verifies token and fetches fresh user; `requireRole('admin')` enforces admin routes; `/api/auth/register` hardcodes `role: 'user'`. | `server/src/config/env.js`, `authMiddleware.js`, `roleMiddleware.js` |
| **Production Boot Guards** | `NODE_ENV=production` aborts startup if `JWT_SECRET` (`< 32` chars or placeholder), `STRIPE_SECRET_KEY`, or `STRIPE_WEBHOOK_SECRET` (`whsec_...`) are missing or placeholders. | `server/src/config/env.js` |
| **Admin Portal Isolation** | Separate `POST /api/auth/admin/login` verifies `user.role === 'admin'` before issuing token; rejects customer accounts with `403`. | `authController.js` |
| **IDOR Prevention** | `GET /api/orders/:id` and `POST /api/payments/verify` query `{ _id: orderId, user: req.user.id }` and verify Stripe `session.metadata.userId` + `order.stripeSessionId`. | `orderController.js`, `paymentController.js` |
| **Socket.io Room Ownership** | Handshake middleware verifies `socket.handshake.auth.token`; `order:join` loads `Order` from MongoDB and verifies `order.user.toString() === socket.user.id` (or `role === 'admin'`). Only admins join `admin:orders`. | `server/src/sockets/index.js` |
| **Server-Authoritative Pricing & Idempotency** | Checkout calculates `totalPaise` exclusively from DB `InventoryItem.pricePaise` values in integer paise and passes deterministic `idempotencyKey` values to Stripe APIs. | `orderController.js`, `paymentController.js` |
| **Stripe Signature & Replay Defense** | `Stripe.webhooks.constructEvent` verifies `Stripe-Signature` against raw wire bytes; `WebhookEvent` unique `eventId` + 30-day TTL deduplicates webhooks in O(1); partial unique index on `stripePaymentIntentId` blocks replay. | `server/src/config/stripe.js`, `WebhookEvent.js`, `Order.js`, `paymentController.js` |
| **Raw Body Webhook Integrity** | `/api/payments/webhook` mounted before `express.json()` and `apiLimiter` with `express.raw({ type: 'application/json', limit: '256kb' })`, validating `amount_total` and `currency`. | `server/src/app.js`, `paymentController.js` |
| **Concurrent Stock-Shortage Auto-Refund** | If stock runs out between checkout start and payment confirmation, `confirmPaidOrder` rolls back and triggers an idempotent `stripe.refunds.create`, marking the order `refunded`. | `paymentController.js`, `orderConfirmationService.js` |
| **HTML Email XSS Escaping** | `escapeHtml()` sanitizes customer names and item metadata before rendering transactional HTML emails. | `server/src/services/emailService.js` |
| **Query & Input Validation** | `zod` schema validation on all request bodies; Mongoose ObjectId checks (`mongoose.isValidObjectId`); strict enum allowlists on `GET /api/admin/orders` query params (`status`, `paymentStatus`). | `server/src/validators/*`, `adminController.js` |
| **Rate Limiting & Email Cooldown** | `express-rate-limit` (`apiLimiter`, `authLimiter`, `checkoutLimiter`) plus 60-second per-email cooldown on verification & password reset emails. | `server/src/middleware/rateLimiter.js`, `authController.js` |
| **HTTP Headers & CORS** | `helmet()` security headers enabled; `cors({ origin: CLIENT_ORIGINS, credentials: true })` supports single or comma-separated production origins. | `server/src/app.js`, `sockets/index.js` |
| **Sandbox Isolation** | `POST /api/payments/dev-simulate`, demo customer seeding, and `seedTestUsers` (`seed:test-users`) are hard-blocked in `NODE_ENV=production`. | `paymentController.js`, `seedAdminAndInventory.js`, `seedTestUsers.js` |
| **Generic Auth Errors** | Login returns `"Invalid email or password"` for both missing email and wrong password; forgot-password always returns generic `"If an account with that email exists..."`. | `authController.js` |
