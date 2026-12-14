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
- **Server-Authoritative Stripe Checkout & High-Scale Resilience:** Integer paise totals computed strictly from MongoDB `InventoryItem` prices, `Idempotency-Key` support on `stripe.checkout.sessions.create`, server-to-server `stripe.checkout.sessions.retrieve` cross-checks, raw-body `Stripe-Signature` webhook verification (`/api/payments/webhook`) with 30-day TTL `WebhookEvent` O(1) deduplication, automatic Stripe refunds if concurrent traffic exhausts stock before confirmation, failed/expired session tracking, and a strictly dev-only Local Stripe Sandbox (`403` in production).
- **Atomic & Idempotent Stock Deduction:** `confirmPaidOrder()` atomically claims `{ _id, inventoryDeducted: false }` and performs conditional `$inc` (`stock >= qty`) inside a MongoDB transaction (with standalone-MongoDB compensating rollback fallback).
- **Security & High-Scale Hardening:** Configurable MongoDB connection pooling, compound & partial unique indexes, `.lean()` read paths, 5-second TTL catalog cache with mutation invalidation, Zod request & admin filter validation, HTML-escaped transactional email templates, strict production boot secret validation, and paginated order endpoints.
- **Automated Low-Stock Alerts (`node-cron`):** Scheduled cron job checks `stock < threshold` with a `lowStockAlertSent` spam guard, emails an HTML summary table to the admin, and automatically resets when the admin restocks `stock >= threshold`.
- **Real-Time Tracking, Kitchen Token, Delivered Green Signal & Reviews (`Socket.io`):** JWT-authenticated Socket.io handshakes, room ownership checks (`order:join`), `admin:newOrder` live feed, admin approval issuing `kitchenToken` + printable official receipt, 4-stage live stepper (`Order Received` → `In Kitchen` → `Sent to Delivery` → `Delivered` Green Signal), and verified 5-star customer reviews.

---

## Tech Stack
- **Frontend (`client/`):** React 18, Vite 6, React Router 7, Tailwind CSS 3, Axios, Lucide React, Socket.io Client
- **Backend (`server/`):** Node.js (ESM), Express 4, Mongoose 9 (MongoDB), Socket.io 4, Stripe SDK, Nodemailer, node-cron, Zod 4, Helmet, CORS, Express Rate Limit, bcryptjs, jsonwebtoken
- **Testing:** Node.js built-in test runner (`node --test`) + `mongodb-memory-server` + `socket.io-client`

---

## Repository Structure
```text
MojoPizza/
├── client/          # React 18 + Vite + Tailwind CSS storefront & admin console
├── server/          # Express + Mongoose + Socket.io + Stripe + cron API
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
- [Stripe Payment & Atomicity Spec](./docs/payment.md)
- [Security Audit Checklist](./docs/security.md)

---

## Local Setup & Run Commands

### Prerequisites
- **Node.js** `>= 20.x`
- **MongoDB** (local daemon or MongoDB Atlas — or use `npm run dev:standalone` in `server/` for zero-config embedded MongoDB)

### 1. Backend (`server/`)
```bash
cd server
npm install
```

Seed the database (idempotent upsert for Admin, Demo Customer, 5 Bases, 5 Sauces, 4 Cheeses, 8 Vegetables, and 8 Signature Pizzas):
```bash
npm run seed
```

Optionally seed **50 verified test customer accounts** for QA/load testing:
```bash
npm run seed:test-users
```

Start the API + Socket.io + `node-cron` server:
```bash
# With configured MongoDB database:
npm run dev

# Or zero-config standalone mode (embedded MongoDB + auto-seed):
npm run dev:standalone
```

Run the backend integration & security test suite:
```bash
npm test
```

### 2. Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

Build the production bundle:
```bash
npm run build
```

---

## Stripe Checkout & Webhook Testing
1. Configure your Stripe Test Mode keys and webhook signing secret in your runtime configuration (via Stripe Dashboard **Developers → API keys**).
2. For local webhook forwarding with Stripe CLI:
   ```bash
   stripe listen --forward-to http://localhost:5000/api/payments/webhook
   ```
3. In local development without live/test Stripe keys configured, `/checkout` automatically runs the built-in **Local Stripe Sandbox**; once Stripe keys are active, `/checkout` redirects to **Stripe Hosted Checkout** and verifies sessions + signed webhooks atomically before deducting stock (with automatic refunds if concurrent traffic exhausts stock).

---

## Postman API Simulation (`postman/`)
Import both files into **Postman** to run the complete 13-step simulation (including automatic `Stripe-Signature` header generation and O(1) webhook deduplication checks in Postman pre-request scripts):
1. Import [MOJO-Pizza-2X-Toppings.postman_collection.json](./postman/MOJO-Pizza-2X-Toppings.postman_collection.json)
2. Import [MOJO-Pizza-Local.postman_environment.json](./postman/MOJO-Pizza-Local.postman_environment.json) and select it in Postman's environment dropdown.
3. Run steps `1` through `13` sequentially (after step `3`, open the Ethereal preview URL from the response or your email inbox to copy the `verifyToken` into the environment before step `4`).

---

## Production Deployment Architecture
- **Database:** MongoDB Atlas (replica set required for native multi-document ACID transactions).
- **Backend (`server/`):** Deploy on a persistent Node.js host (**Render** / **Railway** / **VPS**) using `npm start` (`node src/server.js`) so Socket.io WebSockets and `node-cron` remain continuously active, and configure your production secrets (database URI, CORS origin, JWT secret, Stripe keys/webhook secret, and transactional mail credentials) in your host's environment dashboard.
- **Frontend (`client/`):** Deploy on **Vercel** or **Netlify** (`npm run build` → `dist/`, SPA rewrites preconfigured via [vercel.json](./client/vercel.json) and [public/_redirects](./client/public/_redirects)).
