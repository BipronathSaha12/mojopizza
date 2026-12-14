# Product Requirements Document (PRD) — MOJO Pizza - 2X Toppings

## 1. Product Overview & Brand Identity
**MOJO Pizza - 2X Toppings** is a full-stack MERN Pizza Delivery & Inventory Management Platform built to fulfill 100% of the Oasis Infobyte (OIBSIP) Level 3 Web Development internship requirements.

- **Store Name:** MOJO Pizza - 2X Toppings
- **Store Address:** 1 Ground Floor, 8, A/8, Jessore Rd, K.B.Sarani, Shibrenu Apartment, Ward Number 21, Kolkata, North Dumdum, West Bengal 700080, India
- **Operating Hours:** Open Daily, 11:00 AM – 2:00 AM
- **Contact Phone:** +918068172526
- **Store Rating:** 4.6★ (13,194 reviews)
- **Service Options:** Delivery · On-site services · Takeaway · Dine-in
- **Currency:** Indian Rupee (INR / ₹), persisted and computed strictly in integer **paise** (100 paise = ₹1) on the backend.
- **Visual Identity:** Bright, casual eatery aesthetic featuring warm ivory backgrounds (`#FDF8F2`), rich crimson (`#B91C1C`) & terracotta (`#C2410C`) accents, subtle floral and ornate corner motifs, and a responsive mobile-first layout.

---

## 2. Target Personas
1. **Customer (`role: 'user'`):** Hungry local diners in Kolkata / North Dumdum ordering signature 2X-topping pizzas or crafting custom pizzas across 4 steps, paying securely via Stripe Checkout, and tracking kitchen/delivery status live.
2. **Store Admin (`role: 'admin'`):** Kitchen & store manager operating from an isolated Admin Portal to monitor ingredient stock levels (Bases, Sauces, Cheeses, Vegetables), restock items, receive automated low-stock email alerts, and advance active orders through kitchen stages.

---

## 3. User Stories & Acceptance Criteria (OIBSIP Level 3)

### US-1: Customer Registration, Email Verification & Secure Auth
- **Story:** As a customer, I want to register with my name, email, and password, verify my email via link, log in securely, and reset a forgotten password.
- **Acceptance Criteria:**
  - `POST /api/auth/register` always assigns `role: 'user'` server-side (ignores any client-supplied role).
  - Passwords are hashed using `bcryptjs` (salt rounds ≥ 10).
  - Verification token is cryptographically random (`crypto.randomBytes(32)`), stored as a SHA-256 hash with a 24-hour expiry (`verifyTokenExpires`), and emailed via `nodemailer`.
  - Unverified users cannot log in (`403 Forbidden`).
  - Invalid credentials return a generic `401 Invalid email or password` message (no account enumeration).
  - Forgot password sends a time-limited (15–30 min) SHA-256 hashed reset token via email; reset endpoint clears the token after one use.

### US-2: Isolated Admin Authentication & RBAC
- **Story:** As a store admin, I want a separate admin login flow so customer accounts can never access inventory or order management endpoints.
- **Acceptance Criteria:**
  - `/admin/login` posts to `POST /api/auth/admin/login`, which explicitly requires `user.role === 'admin'`.
  - All `/api/admin/*` endpoints enforce both `protect` (valid JWT) and `requireAdmin` (`req.user.role === 'admin'`).
  - Customer tokens hitting `/api/admin/*` receive `403 Forbidden`.

### US-3: Customer Dashboard, Real Food Catalog & Verified Reviews
- **Story:** As a customer, I want to browse MOJO Pizza - 2X Toppings signature varieties with real food photography, filter by category/search, read verified customer reviews, and launch either quick checkout or the Custom Pizza Builder.
- **Acceptance Criteria:**
  - Home/Dashboard displays store details (address, hours, phone, 4.6★ rating, Delivery/On-site services/Takeaway/Dine-in badges) and custom brand logo/favicon.
  - 8 signature MOJO Pizza varieties are loaded from the backend catalog with real food photography, category filters (`Classics`, `Fusion`, `Spicy`, `Gourmet`), search, and one-click customization into the 4-Step Builder.
  - Verified customer reviews submitted after delivery appear in the public reviews showcase.

### US-4: 4-Step Custom Pizza Builder
- **Story:** As a customer, I want to build my own pizza step-by-step by picking 1 base, 1 sauce, 1 cheese, and multiple vegetables while seeing live pricing and out-of-stock status.
- **Acceptance Criteria:**
  - Fetches live options from `GET /api/inventory/options` grouped by `base` (5), `sauce` (5), `cheese` (4), and `vegetable` (8).
  - Step 1: Select exactly 1 of 5 Pizza Bases (out-of-stock items disabled with clear badge).
  - Step 2: Select exactly 1 of 5 Sauces.
  - Step 3: Select 1 Cheese type.
  - Step 4: Multi-select Vegetables (0 or more).
  - Supports choosing service option (`Delivery`, `Takeaway`, `Dine-in`, `On-site services`) and delivery address/notes.
  - Live summary card displays chosen ingredients, itemized breakdown, and running INR total.

### US-5: Server-Authoritative Stripe Checkout & Verification
- **Story:** As a customer, I want to pay via Stripe Checkout and have my order confirmed only after server-side session verification or signed Stripe webhook confirmation.
- **Acceptance Criteria:**
  - `POST /api/orders/create-checkout` recalculates total strictly from MongoDB `InventoryItem.pricePaise` values (never trusting client totals), verifies `stock >= requiredQty` for every ingredient, creates an idempotent Stripe Checkout Session, and saves a `pending` `Order` with `stripeSessionId`.
  - `POST /api/payments/verify` scopes lookup by `{ _id: orderId, user: req.user.id }`, verifies `sessionId === order.stripeSessionId`, retrieves the session from Stripe (`payment_status === 'paid'`, exact `amount_total` & `currency === 'inr'`), and invokes idempotent `confirmPaidOrder()` (auto-refunding via `stripe.refunds.create` if concurrent traffic exhausted stock).
  - `POST /api/payments/webhook` accepts raw JSON body, verifies `Stripe-Signature` via `Stripe.webhooks.constructEvent`, deduplicates `event.id` via `WebhookEvent`, and processes `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, and `charge.refunded`.

### US-6: Atomic & Idempotent Inventory Deduction
- **Story:** As a store owner, I need stock levels to decrement reliably once per paid order without race conditions or double-deduction.
- **Acceptance Criteria:**
  - `confirmPaidOrder()` atomically claims `{ _id: orderId, inventoryDeducted: false }` and sets `paymentStatus: 'paid'`, `inventoryDeducted: true`, `orderStatus: 'Order Received'`.
  - Decrements each used `InventoryItem` using conditional `$inc` (`stock: { $gte: qty }`) inside a MongoDB transaction (with documented compensating rollback fallback for standalone local MongoDB without replica set).
  - Duplicate verify + webhook calls for the same order do NOT decrement stock twice.

### US-7: Real-Time Order Tracking, Admin Approval Token, Delivered Green Signal & Reviews
- **Story:** As a customer, I want my order approved with a Kitchen Token and printable Receipt, live 4-stage tracking (`Order Received` → `In Kitchen` → `Sent to Delivery` → `Delivered`) with a Green Signal when delivered, and the ability to submit a 1–5 star review.
- **Acceptance Criteria:**
  - Socket.io authenticates handshake via JWT (`socket.handshake.auth.token`).
  - `order:join` checks `order.user.toString() === socket.user.id` before joining room `order:<orderId>`.
  - Admins auto-join `admin:orders`, receive `admin:newOrder` on confirmed payments, and can issue approval (`PATCH /api/admin/orders/:id/approve`) or advance stages.
  - Approval issues `kitchenToken` and `receiptNumber` live via Socket.io and unlocks the printable receipt modal.
  - Reaching `Delivered` records `deliveredAt`, displays a prominent **Green Signal** banner, and unlocks a single-use 5-star customer review (`POST /api/orders/:id/review`).

### US-8: Admin Inventory Management & Automated Low-Stock Email Alerts
- **Story:** As an admin, I want to view and update ingredient stock/thresholds and receive automatic email alerts when any ingredient falls below threshold.
- **Acceptance Criteria:**
  - `/admin/inventory` groups ingredients by `base`, `sauce`, `cheese`, `vegetable`, highlights `stock < threshold` with a red low-stock badge, and supports inline stock/threshold updates.
  - Updating `stock >= threshold` automatically resets `lowStockAlertSent: false`.
  - `node-cron` runs on `LOW_STOCK_CRON_SCHEDULE` (default `*/15 * * * *`), finds items with `stock < threshold` and `lowStockAlertSent: false`, sends an HTML summary table to `ADMIN_ALERT_EMAIL` via `nodemailer`, and marks `lowStockAlertSent: true` to prevent alert spam.
