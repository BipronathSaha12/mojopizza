# MOJO Pizza - 2X Toppings — Full-Stack Pizza Delivery & Inventory Management Platform

A production-grade MERN Stack Pizza Delivery & Kitchen Inventory Management platform built for **MOJO Pizza - 2X Toppings** (Jessore Rd, North Dumdum, Kolkata).

---

## Store Brand Identity
- **Store Name:** MOJO Pizza - 2X Toppings
- **Address:** 1 Ground Floor, 8, A/8, Jessore Rd, K.B.Sarani, Shibrenu Apartment, Ward Number 21, Kolkata, North Dumdum, West Bengal 700080, India
- **Hours:** Open Daily, 11:00 AM – 2:00 AM
- **Phone:** `+918068172526`
- **Rating:** `4.6★ (13,194 reviews)`
- **Service Options:** Delivery · On-site services · Takeaway · Dine-in

---

## Key Capabilities & Production Engineering Standards
- **Customer & Isolated Admin Authentication:** Registration (`role: 'user'` hardcoded server-side), SHA-256 hashed 24-hour email verification via Resend API / pooled SMTP (`Brevo`, `SES`, `Gmail`) or Ethereal dev inbox, 60-second per-email cooldown (preserving retryability on transient mail errors), JWT sessions, 30-minute single-use password reset, and an isolated `/admin/login` portal.
- **Signature Menu & 4-Step Custom Pizza Builder:** 8 signature pizzas with real food photography, custom brand logo/favicon, category & search filters, one-click preset customization, and a 4-step builder (5 Pizza Bases with out-of-stock disabling, 5 Sauces, 4 Cheeses, 8 Vegetables).
- **Server-Authoritative Razorpay Checkout & Local Sandbox:** Integer paise totals computed strictly from MongoDB `InventoryItem` prices, HMAC-SHA256 signature verification (`crypto.timingSafeEqual`) using DB-stored `razorpayOrderId`, pre-capture stock verification + server-to-server Razorpay `payments.fetch` cross-checks, raw-body webhook fallback (`/api/payments/webhook`) with amount + currency enforcement, failed-payment tracking, and a strictly dev-only Local Razorpay Sandbox (`403` in production).
- **Atomic & Idempotent Stock Deduction:** `confirmPaidOrder()` atomically claims `{ _id, inventoryDeducted: false }` and performs conditional `$inc` (`stock >= qty`) inside a MongoDB transaction (with standalone-MongoDB compensating rollback fallback).
- **Security & High-Scale Hardening:** Connection pooling, compound/sparse indexes, `.lean()` read paths, 5-second TTL catalog cache with mutation invalidation, Zod request & admin filter validation, HTML-escaped transactional email templates, production secret boot guards (`JWT_SECRET` + `RAZORPAY_WEBHOOK_SECRET`), and paginated order endpoints.
- **Automated Low-Stock Alerts (`node-cron`):** Scheduled cron job checks `stock < threshold` with a `lowStockAlertSent` spam guard, emails an HTML summary table to the admin, and automatically resets when the admin restocks `stock >= threshold`.
- **Real-Time Tracking, Kitchen Token, Delivered Green Signal & Reviews (`Socket.io`):** JWT-authenticated Socket.io handshakes, room ownership checks (`order:join`), `admin:newOrder` live feed, admin approval issuing `kitchenToken` + printable official receipt, 4-stage live stepper (`Order Received` → `In Kitchen` → `Sent to Delivery` → `Delivered` Green Signal), and verified 5-star customer reviews.

---

## Tech Stack
- **Frontend (`client/`):** React 18, Vite 6, React Router 7, Tailwind CSS 3, Axios, Lucide React, Socket.io Client
- **Backend (`server/`):** Node.js (ESM), Express 4, Mongoose 9 (MongoDB), Socket.io 4, Razorpay SDK, Nodemailer, node-cron, Zod 4, Helmet, CORS, Express Rate Limit, bcryptjs, jsonwebtoken
- **Testing:** Node.js built-in test runner (`node --test`) + `mongodb-memory-server` + `socket.io-client`

---

## Repository Structure
```text
MojoPizza/
├── client/          # React 18 + Vite + Tailwind CSS storefront & admin console
├── server/          # Express + Mongoose + Socket.io + Razorpay + cron API
├── docs/            # PRD, TRD, Frontend, Backend, Payment & Security specs
├── postman/         # Postman collection & environment for end-to-end API testing
└── screenshots/     # Storefront & admin evaluation screenshots
```

See package-level guides in [server/README.md](./server/README.md) and [client/README.md](./client/README.md).

---

## Architecture & Engineering Specifications (`docs/`)
- [Product Requirements Document (PRD)](./docs/prd.md)
- [Technical Requirements Document (TRD)](./docs/trd.md)
- [Frontend Architecture & UI Spec](./docs/frontend.md)
- [Backend & Database Spec](./docs/backend.md)
- [Razorpay Payment & Atomicity Spec](./docs/payment.md)
- [Security Audit Checklist](./docs/security.md)

---

## Local Setup Instructions

### Prerequisites
- **Node.js** `>= 20.x`
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/pizzaburg_wari`) or MongoDB Atlas URI — **or** use `npm run dev:standalone` in `server/` to auto-boot a persistent embedded MongoDB instance.

### 1. Backend Setup (`server/`)
```bash
cd server
cp .env.example .env
npm install
```
Edit `server/.env` as needed (Mongo URI, Razorpay Test keys, SMTP/Resend credentials).

Seed the database (idempotent upsert for 1 Admin, 1 Demo Customer, 5 Bases, 5 Sauces, 4 Cheeses, 8 Vegetables, and 8 Signature Pizzas):
```bash
npm run seed
```

Optionally seed **50 verified test customer accounts** (`testuser01@mojopizza.test` – `testuser50@mojopizza.test`, password `TestUser@Mojo2026!`) for QA/load testing:
```bash
npm run seed:test-users
```

Start the API + Socket.io + `node-cron` server:
```bash
# With external MongoDB:
npm run dev

# Or zero-config standalone mode (embedded MongoDB + auto-seed):
npm run dev:standalone
```

Run the backend integration & security test suite:
```bash
npm test
```

### 2. Frontend Setup (`client/`)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

To build the production bundle:
```bash
npm run build
```

---

## Environment Variables Reference

### `server/.env.example`
| Variable | Purpose | Default / Example |
|---|---|---|
| `PORT` | Express + Socket.io port | `5000` |
| `NODE_ENV` | Runtime mode | `development` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/pizzaburg_wari` |
| `CLIENT_URL` | Allowed CORS origin(s) & email links (comma-separated for multiple) | `http://localhost:5173` |
| `JWT_SECRET` | HS256 JWT signing secret (`>= 32` chars in production) | `replace_with_a_strong_64_character_hex_secret` |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `RAZORPAY_KEY_ID` | Razorpay Test/Live Key ID | `rzp_test_replace_me` |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret | `replace_with_razorpay_test_secret` |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC secret (required in production when Razorpay is enabled) | `replace_with_razorpay_webhook_secret` |
| `MAIL_PROVIDER` | Mail backend (`auto`, `resend`, `smtp`, `ethereal`, `json`) | `auto` |
| `RESEND_API_KEY` | Transactional email API key (recommended for production) | `replace_with_resend_api_key` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | Pooled SMTP server (Brevo / SES / Postmark / Gmail) | `smtp-relay.brevo.com` / `587` / `false` |
| `SMTP_USER` / `SMTP_PASS` | SMTP relay credentials | `replace_with_smtp_user` |
| `EMAIL_FROM` | Verified sender address | `"MOJO Pizza - 2X Toppings" <no-reply@mojopizza.local>` |
| `EMAIL_COOLDOWN_SECONDS` | Per-email resend/reset cooldown in seconds | `60` |
| `ADMIN_ALERT_EMAIL` | Recipient for low-stock cron alerts | `admin@pizzaburgwari.com` |
| `LOW_STOCK_CRON_SCHEDULE` | `node-cron` schedule expression | `*/15 * * * *` |
| `ADMIN_SEED_EMAIL` | Seeded Admin email | `admin@pizzaburgwari.com` |
| `ADMIN_SEED_PASSWORD` | Seeded Admin password | `Admin@Wari2026!` |
| `DEMO_CUSTOMER_EMAIL` | Seeded Demo Customer email | `customer@mojopizza.demo` |
| `DEMO_CUSTOMER_PASSWORD` | Seeded Demo Customer password | `Customer@Mojo2026!` |
| `TEST_USER_SEED_PASSWORD` | Password for the 50 bulk test customer accounts | `TestUser@Mojo2026!` |

### `client/.env.example`
| Variable | Purpose | Default / Example |
|---|---|---|
| `VITE_API_URL` | Backend REST API URL | `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Backend Socket.io server URL | `http://localhost:5000` |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay Test/Live Key ID | `rzp_test_replace_me` |

---

## Demo Accounts (Seeded Automatically in Non-Production)

### Demo Customer Account (Order & Razorpay Test Checkout)
- **Customer Login URL:** `http://localhost:5173/login`
- **Email:** `customer@mojopizza.demo` (from `DEMO_CUSTOMER_EMAIL`)
- **Password:** `Customer@Mojo2026!` (from `DEMO_CUSTOMER_PASSWORD`)
- Includes pre-seeded paid order `MOJO-DEMO-1001` (`In Kitchen`) plus 1-click Demo Customer sign-in and Demo Razorpay Test Payment on `/checkout`.

### Demo Admin Account (Order Processing & Inventory)
- **Admin Login URL:** `http://localhost:5173/admin/login`
- **Email:** `admin@pizzaburgwari.com` (from `ADMIN_SEED_EMAIL`)
- **Password:** `Admin@Wari2026!` (from `ADMIN_SEED_PASSWORD`)
- Includes 1-click Demo Admin sign-in to process orders (`Order Received` → `In Kitchen` → `Sent to Delivery` → `Delivered`) and manage ingredient inventory.

---

## Razorpay Test Mode Instructions
1. Sign in to the [Razorpay Dashboard](https://dashboard.razorpay.com/) in **Test Mode** and generate a Test API Key (`rzp_test_...` and secret).
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`, and `VITE_RAZORPAY_KEY_ID` in `client/.env`.
3. Optionally configure a webhook pointing to `POST /api/payments/webhook` for `payment.captured` / `order.paid` / `payment.failed` and set `RAZORPAY_WEBHOOK_SECRET` in `server/.env`.
4. During checkout, select any Test UPI (`success@razorpay`) or Test Card in the Razorpay modal. The backend verifies the HMAC-SHA256 signature before confirming the order and deducting ingredient stock.

---

## Postman API Simulation (`postman/`)
Import both files into **Postman** to run the complete 13-step simulation (including automatic HMAC-SHA256 signature generation in Postman pre-request scripts):
1. Import [MOJO-Pizza-2X-Toppings.postman_collection.json](./postman/MOJO-Pizza-2X-Toppings.postman_collection.json)
2. Import [MOJO-Pizza-Local.postman_environment.json](./postman/MOJO-Pizza-Local.postman_environment.json) and select it in Postman's environment dropdown.
3. Run steps `1` through `13` sequentially (after step `3`, open the Ethereal preview URL from the response or your email inbox to copy the `verifyToken` into the environment before step `4`).

---

## Production Deployment Architecture
- **Database:** MongoDB Atlas (replica set required for native multi-document transactions; configure `MONGO_URI` with `retryWrites=true&w=majority`).
- **Backend (`server/`):** Deploy on a persistent Node.js host (**Render** / **Railway** / **VPS**) using `npm start` (`node src/server.js`) so Socket.io WebSockets and `node-cron` stay continuously active. Set `NODE_ENV=production`, a strong `JWT_SECRET` (`>= 32` chars), a non-placeholder `RAZORPAY_WEBHOOK_SECRET`, comma-separated `CLIENT_URL`, and live mail/Razorpay credentials.
- **Frontend (`client/`):** Deploy on **Vercel** or **Netlify** (`npm run build` → `dist/`, SPA rewrites preconfigured via [vercel.json](./client/vercel.json) and [public/_redirects](./client/public/_redirects)).
