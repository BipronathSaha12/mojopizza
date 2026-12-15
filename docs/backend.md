# Backend Architecture & Database Specification — MOJO Pizza - 2X Toppings

## 1. Mongoose Schemas (`server/src/models/`)

### 1.1 `User` (`User.js`)
| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `name` | `String` | required, trim, min 2, max 80 | Display name |
| `email` | `String` | required, unique, lowercase, trim | Indexed |
| `password` | `String` | required, `select: false` | Hashed via `bcryptjs` (12 rounds) |
| `phone` | `String` | optional, trim | Customer contact phone |
| `role` | `String` | enum `['user', 'admin']`, default `'user'` | Hardcoded `'user'` on registration |
| `isVerified` | `Boolean` | default `false` | Must be `true` to log in |
| `verificationTokenHash` | `String` | `select: false` | SHA-256 hex of raw email token |
| `verificationTokenExpires` | `Date` | `select: false` | 24 hours from generation |
| `resetPasswordTokenHash` | `String` | `select: false` | SHA-256 hex of reset token |
| `resetPasswordExpires` | `Date` | `select: false` | 30 minutes from generation |
| `timestamps` | `Date` | `createdAt`, `updatedAt` | Automatic |

### 1.2 `InventoryItem` (`InventoryItem.js`)
| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `name` | `String` | required, trim | e.g., `"2X Hand-Tossed Classic Base"` |
| `slug` | `String` | required, unique, lowercase | Deterministic key for idempotent seeding |
| `category` | `String` | enum `['base', 'sauce', 'cheese', 'vegetable']`, required | Indexed with `isAvailable` |
| `description` | `String` | default `''` | Short culinary note |
| `pricePaise` | `Number` | required, integer, min 0 | Authoritative price in integer paise |
| `stock` | `Number` | required, integer, min 0, default `30` | Decremented atomically on payment |
| `threshold` | `Number` | required, integer, min 0, default `20` | Low-stock alert trigger |
| `lowStockAlertSent` | `Boolean` | default `false` | Spam guard for `node-cron` |
| `isAvailable` | `Boolean` | default `true` | Admin manual toggle |
| `timestamps` | `Date` | `createdAt`, `updatedAt` | Automatic |

### 1.3 `PizzaVariety` (`PizzaVariety.js`)
Signature MOJO Pizza - 2X Toppings varieties mapped directly to `InventoryItem` ObjectIds so every signature pizza deducts real ingredients!
| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `name` | `String` | required, trim | e.g., `"2X Double Cheese Margherita"` |
| `slug` | `String` | required, unique, lowercase | Deterministic seed key |
| `description` | `String` | required | Menu description |
| `tag` | `String` | default `'2X Toppings'` | Bestseller / Spicy / Veg badge |
| `base` | `ObjectId` | ref `'InventoryItem'`, required | Default base ID |
| `sauce` | `ObjectId` | ref `'InventoryItem'`, required | Default sauce ID |
| `cheese` | `ObjectId` | ref `'InventoryItem'`, required | Default cheese ID |
| `vegetables` | `[ObjectId]` | ref `'InventoryItem'` | Default toppings IDs |
| `surchargePaise` | `Number` | integer, min 0, default `0` | Optional chef craft fee (default 0 so sum = ingredients) |
| `isFeatured` | `Boolean` | default `true` | Shown on Home Dashboard |

### 1.4 `Order` (`Order.js`)
| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `orderNumber` | `String` | required, unique | e.g., `MOJO-20261213-XXXX` |
| `user` | `ObjectId` | ref `'User'`, required, indexed | Ownership boundary for IDOR & sockets |
| `items` | `Array<OrderItemSchema>` | min 1 item | Snapshot of selected ingredients + `unitPricePaise` + `quantity` |
| `serviceType` | `String` | enum `['Delivery', 'On-site services', 'Takeaway', 'Dine-in']`, default `'Delivery'` | Store service mode |
| `deliveryAddress` | `String` | trim, default `''` | Required when `serviceType === 'Delivery'` |
| `notes` | `String` | trim, max 300 | Special kitchen instructions |
| `totalPaise` | `Number` | required, integer, min 100 | Server-computed total in integer paise |
| `currency` | `String` | default `'INR'` | Stripe currency (`inr` in Checkout) |
| `paymentProvider` | `String` | enum `['stripe', 'stripe_sandbox']`, default `'stripe'` | Active gateway mode |
| `paymentStatus` | `String` | enum `['pending', 'paid', 'failed', 'refunded']`, default `'pending'` | Updated only after Stripe verification / webhook / refund |
| `inventoryDeducted` | `Boolean` | default `false` | Atomic idempotency lock |
| `orderStatus` | `String` | enum `['Order Received', 'In Kitchen', 'Sent to Delivery', 'Delivered']`, default `'Order Received'` | Real-time tracked stage |
| `stripeSessionId` | `String` | required, partial unique index (`$type: 'string'`) | DB-authoritative Stripe Checkout Session ID |
| `stripePaymentIntentId` | `String` | partial unique index (`$type: 'string'`) | Set on verification/webhook; prevents intent replay |
| `stripeRefundId` / `refundedAt` | `String` / `Date` | default `null` | Populated on automatic stock-shortage or Stripe refund |
| `expiresAt` | `Date` | default `+30m` | Checkout session expiration timestamp |
| `paymentMethod` / `paymentFailureReason` | `String` | default `null` | Gateway audit trail |
| `adminApproved` / `approvedAt` | `Boolean` / `Date` | `false` / `null` | Set when admin approves paid order |
| `kitchenToken` / `receiptNumber` | `String` | default `null` | Token (`TKN-...`) & receipt (`RCPT-...`) |
| `deliveredAt` | `Date` | default `null` | Set on `Delivered` green signal |
| `review` | `Object` | `{ rating, comment, customerName, createdAt }` | Single verified post-delivery review |
| `paidAt` | `Date` | default `null` | Confirmation timestamp |
| `timestamps` | `Date` | `createdAt`, `updatedAt` | Automatic |

Each element of `Order.items`:
- `itemType`: `'custom' | 'signature'`
- `varietyId`: `ObjectId` (optional)
- `title`: `String`
- `base`: `{ itemId, name, pricePaise }`
- `sauce`: `{ itemId, name, pricePaise }`
- `cheese`: `{ itemId, name, pricePaise }`
- `vegetables`: `[{ itemId, name, pricePaise }]`
- `quantity`: `Number` (integer ≥ 1)
- `unitPricePaise`: `Number` (sum of base + sauce + cheese + vegetables + surchargePaise)
- `lineTotalPaise`: `Number` (`unitPricePaise * quantity`)

---

### 1.5 `WebhookEvent` (`WebhookEvent.js`)
| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `eventId` | `String` | required, unique, trim | Stripe `evt_...` identifier for O(1) webhook deduplication |
| `provider` | `String` | enum `['stripe']`, default `'stripe'` | Webhook source |
| `eventType` | `String` | required, trim | e.g. `checkout.session.completed`, `checkout.session.expired` |
| `processedAt` | `Date` | default `Date.now`, TTL `30d` | Auto-expires old deduplication markers after 30 days |

---

## 2. Idempotent Seed Scripts (`server/src/seeds/`)
- **`seedAdminAndInventory.js` (`npm run seed`):** Uses `findOneAndUpdate(..., { upsert: true })` keyed by `email` (for Admin / Demo Customer) and `slug` (for InventoryItem & PizzaVariety) so re-running never creates duplicates or overwrites modified live stock unless explicitly forced.
- **`seedTestUsers.js` (`npm run seed:test-users`):** Bulk-upserts `50` verified test customer accounts (`testuser01@mojopizza.test` – `testuser50@mojopizza.test`, `role: 'user'`) for QA/load testing; blocked in `NODE_ENV=production` unless `ALLOW_TEST_USER_SEED=true`.
- **Admin:** Reads `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` from `.env`, sets `role: 'admin'`, `isVerified: true`.
- **5 Pizza Bases** (`stock: 30, threshold: 20`):
  1. Classic Hand-Tossed Crust (`₹149` / `14900` paise)
  2. Thin & Crispy Artisan Crust (`₹159` / `15900` paise)
  3. Cheese Burst Stuffed Crust (`₹219` / `21900` paise)
  4. Whole Wheat Multigrain Base (`₹169` / `16900` paise)
  5. Garlic Herb Pan Crust (`₹179` / `17900` paise)
- **5 Sauces** (`stock: 30, threshold: 20`):
  1. Classic San Marzano Marinara (`₹49` / `4900` paise)
  2. Fiery Peri-Peri Tomato Sauce (`₹59` / `5900` paise)
  3. Creamy Makhani Fusion Sauce (`₹69` / `6900` paise)
  4. Smoky Chipotle BBQ Drizzle (`₹59` / `5900` paise)
  5. Fresh Basil Pesto Base (`₹79` / `7900` paise)
- **4 Cheeses** (`stock: 30, threshold: 20`):
  1. 2X Fresh Buffalo Mozzarella (`₹89` / `8900` paise)
  2. Aged Cheddar & Mozzarella Blend (`₹99` / `9900` paise)
  3. Smoked Gouda & Provolone (`₹119` / `11900` paise)
  4. Lite Paneer & Herb Cheese (`₹95` / `9500` paise)
- **8 Vegetables** (`stock: 30, threshold: 20`):
  1. Roasted Red Bell Peppers (`₹35` / `3500` paise)
  2. Sweet Golden Corn (`₹30` / `3000` paise)
  3. Sliced Black Olives (`₹45` / `4500` paise)
  4. Pickled Jalapeños (`₹35` / `3500` paise)
  5. Caramelized Red Onions (`₹30` / `3000` paise)
  6. Garlic Button Mushrooms (`₹49` / `4900` paise)
  7. Sun-Ripened Cherry Tomatoes (`₹40` / `4000` paise)
  8. Baby Spinach & Basil (`₹40` / `4000` paise)
- **8 Signature MOJO Pizza - 2X Toppings Varieties** across `Classics`, `Fusion`, `Spicy`, and `Gourmet` categories mapped to the above ingredient IDs.

---

## 2.5 High-Scale Database Hardening
- **Connection Pooling (`db.js`):** Tunable via `MONGO_MAX_POOL_SIZE` (default `100`) and `MONGO_MIN_POOL_SIZE` (default `5`), with `maxIdleTimeMS: 30000` and `socketTimeoutMS: 45000` to sustain high concurrent traffic without connection exhaustion.
- **Compound & Partial Unique Indexes:**
  - `User`: unique `email`, sparse indexes on `verificationTokenHash` & `resetPasswordTokenHash`.
  - `InventoryItem`: `{ category: 1, isAvailable: 1, pricePaise: 1 }` and `{ lowStockAlertSent: 1, stock: 1, threshold: 1 }`.
  - `PizzaVariety`: `{ isFeatured: 1, category: 1 }`.
  - `Order`: `{ user: 1, createdAt: -1 }`, `{ paymentStatus: 1, orderStatus: 1, createdAt: -1 }`, `{ createdAt: -1 }`, plus partial unique indexes (`$type: 'string'`) on `stripeSessionId` and `stripePaymentIntentId`.
  - `WebhookEvent`: unique `eventId` with 30-day TTL on `processedAt`.
- **Read-Path Consistency & Optimization:** `.lean()` on read-only queries, live MongoDB catalog reads on `GET /api/inventory/options` by default (`OPTIONS_CACHE_TTL_MS=0` for multi-instance stock accuracy, with optional in-process TTL + `invalidateOptionsCache()`), and server-side pagination (`?page=&limit=`) on `GET /api/orders/my-orders` and `GET /api/admin/orders`.

---

## 3. `node-cron` Low-Stock Alert Logic (`server/src/jobs/lowStockCron.js`)
- Schedule loaded from `process.env.LOW_STOCK_CRON_SCHEDULE` (validated via `cron.validate()`, fallback `'*/15 * * * *'`).
- On each tick:
  1. Query `InventoryItem.find({ $expr: { $lt: ['$stock', '$threshold'] }, lowStockAlertSent: false }).sort({ category: 1, stock: 1 })`.
  2. If empty, return quietly.
  3. Render a clean HTML table (Ingredient Name, Category, Current Stock, Threshold, Deficit) and send via `nodemailer` to `process.env.ADMIN_ALERT_EMAIL`.
  4. Only after email dispatch succeeds (or graceful dev log transport completes), atomically update matched IDs with `lowStockAlertSent: true` so the admin is not spammed every 15 minutes.
  5. When an admin restocks an item via `PATCH /api/admin/inventory/:id` such that `updatedStock >= updatedThreshold`, the controller automatically sets `lowStockAlertSent: false` to re-arm alerts for future drops.
