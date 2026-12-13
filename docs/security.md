# Security Architecture & Audit Checklist — MOJO Pizza - 2X Toppings

## 1. Defense-in-Depth Controls

| Control Area | Implementation | File(s) |
|---|---|---|
| **Password Hashing** | `bcryptjs` with cost factor `12` in Mongoose `User` pre-save / controller; `password` field has `select: false`. | `server/src/models/User.js`, `authController.js` |
| **Token Hygiene (Email & Reset)** | Raw 32-byte crypto token sent in email; **SHA-256 hash** stored in DB (`verificationTokenHash`, `resetPasswordTokenHash`) with explicit expiry (`24h` verify, `30m` reset). Single-use: cleared upon consumption. | `server/src/utils/tokenUtils.js`, `authController.js` |
| **JWT & Strict RBAC** | `jsonwebtoken` HS256 signed with `JWT_SECRET` (production boot guard rejects placeholders or secrets `< 32` chars); `protect` verifies token and fetches fresh user; `requireRole('admin')` enforces admin routes; `/api/auth/register` hardcodes `role: 'user'`. | `server/src/config/env.js`, `authMiddleware.js`, `roleMiddleware.js` |
| **Admin Portal Isolation** | Separate `POST /api/auth/admin/login` verifies `user.role === 'admin'` before issuing token; rejects customer accounts with `403`. | `authController.js` |
| **IDOR Prevention** | `GET /api/orders/:id` and `POST /api/payments/verify` query `{ _id: orderId, user: req.user.id }`. Customers can never read or verify another user's order. | `orderController.js`, `paymentController.js` |
| **Socket.io Room Ownership** | Handshake middleware verifies `socket.handshake.auth.token`; `order:join` loads `Order` from MongoDB and verifies `order.user.toString() === socket.user.id` (or `role === 'admin'`). Only admins join `admin:orders`. | `server/src/sockets/index.js` |
| **Server-Authoritative Pricing** | Checkout calculates `totalPaise` exclusively from DB `InventoryItem.pricePaise` values in integer paise. Client-submitted prices/totals are ignored. | `orderController.js` |
| **Constant-Time Crypto** | Both Razorpay payment verification and webhook verification use `crypto.timingSafeEqual` over equal-length buffers. | `paymentController.js` |
| **Raw Body Webhook Integrity** | `/api/payments/webhook` mounted before `express.json()` with `express.raw({ type: 'application/json', limit: '256kb' })` to verify exact wire bytes and check payment amounts. | `server/src/app.js`, `paymentController.js` |
| **Rate Limiting & Email Cooldown** | `express-rate-limit` (`apiLimiter`, `authLimiter`, `checkoutLimiter`) plus 60-second per-email cooldown on verification & password reset emails. | `server/src/middleware/rateLimiter.js`, `authController.js` |
| **HTTP Headers & CORS** | `helmet()` security headers enabled; `cors({ origin: CLIENT_ORIGINS, credentials: true })` supports single or comma-separated production origins. | `server/src/app.js`, `sockets/index.js` |
| **Sandbox Isolation** | `POST /api/payments/dev-simulate` and demo account seeding are hard-blocked (`403` / skipped) in `NODE_ENV=production`. | `paymentController.js`, `seedAdminAndInventory.js` |
| **Input Validation** | `zod` schema validation on all request payloads; Mongoose ObjectId format checks (`mongoose.isValidObjectId`) before DB queries to prevent CastError leakage. | `server/src/validators/*` |
| **Generic Auth Errors** | Login returns `"Invalid email or password"` for both missing email and wrong password; forgot-password always returns generic `"If that email is registered..."`. | `authController.js` |
