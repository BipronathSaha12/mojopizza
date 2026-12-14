# MOJO Pizza - 2X Toppings — Backend API (`server/`)

Node.js (ESM), Express, Mongoose, Socket.io, Stripe, Nodemailer, and `node-cron` API service.

## Scripts

| Command | Description |
|---|---|
| `npm start` | Run production API server (`node src/server.js`) |
| `npm run dev` | Run development server with `--watch` (requires MongoDB on `MONGO_URI`) |
| `npm run dev:standalone` | Run development server with automatic embedded MongoDB fallback (`.mongo-data/`) and auto-seed |
| `npm run seed` | Idempotently seed Admin, Demo Customer (non-prod), 22 ingredients, and 8 signature pizzas |
| `npm run seed:test-users` | Idempotently seed 50 verified test customer accounts (`testuser01`–`testuser50@mojopizza.test`) |
| `npm test` | Run integration & security test suite (`node --test tests/*.test.js`) |

## Key Modules (`src/`)
- `config/` — `env.js` (production secret validation), `db.js`, `devDb.js`, `mail.js`, `stripe.js`
- `controllers/` — `authController.js`, `inventoryController.js`, `orderController.js`, `paymentController.js`, `adminController.js`
- `services/` — `orderConfirmationService.js` (atomic stock deduction + transactions), `emailService.js` (Resend/SMTP/Ethereal with HTML escaping)
- `sockets/` — JWT-authenticated Socket.io server with order room ownership enforcement
- `jobs/` — `lowStockCron.js` automated low-stock email alerts with spam guard
- `validators/` — Zod request schemas
