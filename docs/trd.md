# Technical Requirements Document (TRD) — MOJO Pizza - 2X Toppings

## 1. Monorepo Architecture
Workspace root: `MojoPizza/`

```text
MojoPizza/
├── client/                     # React 18 + Vite + Tailwind CSS SPA
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── components/         # Navbar, Footer, ProtectedRoute, Stepper, OrnateMotifs
│       ├── context/            # AuthContext, CartContext
│       ├── pages/              # Auth pages, Dashboard, Builder, Checkout, Orders, Admin
│       ├── services/           # Axios API client + Socket.io client factory
│       └── utils/              # Currency formatters (paise -> ₹) & constants
├── server/                     # Node.js + Express + Mongoose + Socket.io API
│   ├── .env.example
│   ├── package.json            # "type": "module"
│   ├── src/
│   │   ├── config/             # db.js, devDb.js, env.js, mail.js, stripe.js
│   │   ├── controllers/        # auth, inventory, order, payment, admin
│   │   ├── jobs/               # lowStockCron.js
│   │   ├── middleware/         # authMiddleware, roleMiddleware, rateLimiter, errorHandler
│   │   ├── models/             # User, InventoryItem, Order, PizzaVariety, WebhookEvent
│   │   ├── routes/             # auth, inventory, orders, payments, admin
│   │   ├── seeds/              # seedAdminAndInventory.js, seedTestUsers.js
│   │   ├── services/           # orderConfirmationService.js, emailService.js
│   │   ├── sockets/            # index.js (Socket.io auth & room handlers)
│   │   ├── utils/              # tokenUtils.js, asyncHandler.js, AppError.js
│   │   └── validators/         # Zod request schemas
│   └── tests/                  # Integration & security verification scripts
├── docs/                       # Architecture & engineering specifications
├── postman/                    # Postman collection & environment for API simulation
└── screenshots/                # Evaluator screenshot gallery
```

---

## 2. REST API Contract Table

All JSON responses follow `{ success: boolean, message?: string, data?: ... }`.

| Method | Endpoint | Auth / Role | Request Body / Params | Response (`200`/`201`) |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | — | `200` `{ success: true, store: "MOJO Pizza - 2X Toppings", db: "connected" }` (`503` if disconnected) |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, phone? }` | `201` User summary + delivery metadata (`role` forced `'user'`) |
| `POST` | `/api/auth/resend-verification` | Public | `{ email }` | `200` Fresh verification link (60s per-email cooldown) |
| `GET` | `/api/auth/verify/:token` | Public | URL param `token` | `200` `{ success: true, message: "Email verified..." }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200` `{ token, user }` (rejects unverified with `403`) |
| `POST` | `/api/auth/admin/login` | Public | `{ email, password }` | `200` `{ token, user }` (requires `role === 'admin'`) |
| `POST` | `/api/auth/forgot-password` | Public | `{ email }` | `200` Generic success message (60s per-email cooldown) |
| `POST` | `/api/auth/reset-password/:token` | Public | `{ password }` | `200` Password updated notice |
| `GET` | `/api/auth/me` | JWT (`user`/`admin`) | — | `200` `{ user }` |
| `GET` | `/api/inventory/options` | Public | — | `200` `{ grouped: { base, sauce, cheese, vegetable }, varieties }` (live `.lean()` read by default; `OPTIONS_CACHE_TTL_MS=0`) |
| `GET` | `/api/reviews` | Public | — | `200` `{ reviews }` (latest verified customer reviews) |
| `POST` | `/api/orders/create-checkout` | JWT (`user`) | `{ items: [...], serviceType, deliveryAddress?, notes? }` | `201` `{ order, stripeCheckout: { sessionId, url, amount, currency, publishableKey, simulated } }` |
| `GET` | `/api/orders/my-orders` | JWT (`user`) | `?page=1&limit=25` | `200` `{ orders, pagination }` (scoped to `req.user.id`) |
| `GET` | `/api/orders/:id` | JWT (`user`) | URL param `id` | `200` `{ order }` (ownership enforced: `order.user === req.user.id`) |
| `POST` | `/api/orders/:id/review` | JWT (`user`) | `{ rating: 1..5, comment }` | `201` `{ order }` (requires `Delivered`; 1 review per order) |
| `POST` | `/api/payments/verify` | JWT (`user`) | `{ orderId, sessionId }` | `200` `{ order }` (Stripe session retrieve + idempotent stock deduction / auto-refund on shortage) |
| `POST` | `/api/payments/mark-failed` | JWT (`user`) | `{ orderId, reason? }` | `200` `{ order }` (marks `pending` order `failed`) |
| `POST` | `/api/payments/dev-simulate` | JWT (`user`, dev only) | `{ orderId, outcome, method }` | `200` (`403` in production or when live/test Stripe keys are set) |
| `POST` | `/api/payments/webhook` | Stripe Raw Signature | Raw JSON payload + `Stripe-Signature` header | `200` `{ received: true, processed: boolean, deduplicated?: boolean, refunded?: boolean }` |
| `GET` | `/api/admin/inventory` | JWT (`admin`) | — | `200` `{ items, lowStockCount }` |
| `PATCH` | `/api/admin/inventory/:id` | JWT (`admin`) | `{ stock?, threshold?, pricePaise?, isAvailable? }` | `200` `{ item }` (resets `lowStockAlertSent: false` if `stock >= threshold`) |
| `GET` | `/api/admin/orders` | JWT (`admin`) | `?status=&page=1&limit=25` | `200` `{ orders, pagination }` |
| `PATCH` | `/api/admin/orders/:id/approve` | JWT (`admin`) | URL param `id` | `200` `{ order }` (issues `kitchenToken`, `receiptNumber`, `adminApproved: true`) |
| `PATCH` | `/api/admin/orders/:id/status` | JWT (`admin`) | `{ orderStatus: 'Order Received' \| 'In Kitchen' \| 'Sent to Delivery' \| 'Delivered' }` | `200` `{ order }` + Socket emit |

---

## 3. Socket.io Event Contracts

- **Handshake Authentication:**
  - Client passes `{ auth: { token: "<jwt>" } }`.
  - Server middleware verifies JWT using `JWT_SECRET` and attaches `socket.user = { id, role, email, name }`. Unauthenticated sockets are rejected with `Unauthorized`.
  - Authenticated admins (`role === 'admin'`) automatically join room `admin:orders`.

| Event | Direction | Room / Scope | Payload | Ownership / Security Rule |
|---|---|---|---|---|
| `order:join` | Client → Server | `order:<orderId>` | `{ orderId: string }` (with optional ack callback) | Queries MongoDB `Order`; allows join **only** if `order.user.toString() === socket.user.id` or `socket.user.role === 'admin'`. |
| `order:leave` | Client → Server | `order:<orderId>` | `{ orderId: string }` | Leaves room `order:<orderId>`. |
| `order:statusUpdated` | Server → Client | `order:<orderId>` & `admin:orders` | `{ orderId, orderNumber, orderStatus, adminApproved, approvedAt, kitchenToken, receiptNumber, deliveredAt, updatedAt }` | Emitted on admin approval (`approveOrder`) and stage updates (`updateOrderStatus`). |
| `admin:newOrder` | Server → Client | `admin:orders` | `{ order }` (orderId, orderNumber, customerName, totalPaise, serviceType, orderStatus, createdAt) | Emitted by `confirmPaidOrder` only when payment transitions to `paid`. |

---

## 4. Environment Variables (`.env.example`)

### `server/.env.example`
| Variable | Purpose | Example / Default |
|---|---|---|
| `PORT` | Express + Socket.io HTTP port | `5000` |
| `NODE_ENV` | Runtime environment (`development`/`production`/`test`) | `development` |
| `MONGO_URI` | MongoDB connection URI | `mongodb://127.0.0.1:27017/pizzaburg_wari` |
| `MONGO_MAX_POOL_SIZE` / `MONGO_MIN_POOL_SIZE` | Mongoose connection pool bounds | `100` / `5` |
| `CLIENT_URL` | Comma-separated CORS origins & primary verification link base | `http://localhost:5173` |
| `JWT_SECRET` | HS256 JWT signing secret (≥ 32 chars; placeholder rejected in production) | `replace_with_a_strong_64_character_hex_secret` |
| `JWT_EXPIRES_IN` | JWT expiration window | `7d` |
| `STRIPE_SECRET_KEY` | Stripe Secret Key (`sk_test_...` / `sk_live_...`, required in production) | `sk_test_replace_me` |
| `STRIPE_PUBLISHABLE_KEY` | Stripe Publishable Key (`pk_test_...` / `pk_live_...`) | `pk_test_replace_me` |
| `STRIPE_WEBHOOK_SECRET` | Stripe Webhook signing secret (`whsec_...`, required in production) | `whsec_replace_me` |
| `MAIL_PROVIDER` | Mail backend (`auto`, `resend`, `smtp`, `ethereal`, `json`) | `auto` |
| `RESEND_API_KEY` | Resend HTTPS transactional email API key | `replace_with_resend_api_key` |
| `SMTP_HOST` | Pooled SMTP host (Brevo / SES / Postmark / Gmail) | `smtp-relay.brevo.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_SECURE` | TLS flag (`true` for 465, `false` for 587) | `false` |
| `SMTP_USER` | SMTP username | `replace_with_smtp_user` |
| `SMTP_PASS` | SMTP password / app password | `replace_with_smtp_pass` |
| `EMAIL_FROM` | Sender header | `"MOJO Pizza - 2X Toppings <no-reply@mojopizza.local>"` |
| `EMAIL_COOLDOWN_SECONDS` | Per-email resend/reset cooldown window | `60` |
| `ADMIN_ALERT_EMAIL` | Destination email for low-stock cron alerts | `admin@pizzaburgwari.com` |
| `LOW_STOCK_CRON_SCHEDULE` | Cron expression for `node-cron` | `*/15 * * * *` |
| `ADMIN_SEED_EMAIL` | Seeded admin login email | `admin@pizzaburgwari.com` |
| `ADMIN_SEED_PASSWORD` | Seeded admin login password | `Admin@Wari2026!` |
| `DEMO_CUSTOMER_EMAIL` | Dev/demo customer login email | `customer@mojopizza.demo` |
| `DEMO_CUSTOMER_PASSWORD` | Dev/demo customer login password | `Customer@Mojo2026!` |
| `TEST_USER_SEED_PASSWORD` | Password for 50 bulk test customer accounts (`seed:test-users`) | `TestUser@Mojo2026!` |

### `client/.env.example`
| Variable | Purpose | Example / Default |
|---|---|---|
| `VITE_API_URL` | Backend REST API base URL | `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Backend Socket.io server URL | `http://localhost:5000` |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Public Stripe Publishable Key (`pk_test_...` / `pk_live_...`) | `pk_test_replace_me` |
