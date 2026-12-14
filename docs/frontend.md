# Frontend Architecture & UI Specification — MOJO Pizza - 2X Toppings

## 1. Route Map (`react-router-dom` v7)

### Public Routes
| Path | Page Component | Purpose |
|---|---|---|
| `/` | `HomePage` | Hero section, MOJO Pizza - 2X Toppings store card, 8 signature pizzas with real photography, category/search filters, Verified Reviews, sticky Cart bar |
| `/register` | `RegisterPage` | Customer registration form with SMTP/Ethereal status & Resend Verification button |
| `/verify-email/:token` | `VerifyEmailPage` | Calls `GET /api/auth/verify/:token` and shows status + login CTA |
| `/login` | `LoginPage` | Customer login form + resend verification action + dev-only 1-click Demo Customer sign-in |
| `/forgot-password` | `ForgotPasswordPage` | Request password reset link (with Ethereal dev preview & 60s cooldown notice) |
| `/reset-password/:token` | `ResetPasswordPage` | Set new password using email token |
| `/admin/login` | `AdminLoginPage` | Isolated Admin sign-in portal (`POST /api/auth/admin/login`) + dev-only 1-click Demo Admin sign-in |

### Protected User Routes (`ProtectedRoute allowedRoles={['user']}`)
| Path | Page Component | Purpose |
|---|---|---|
| `/build` | `PizzaBuilderPage` | 4-step Custom Pizza Builder (supports preset customization & mobile sticky bar) |
| `/checkout` | `CheckoutPage` | Itemized order summary, service option (`Delivery`, `Takeaway`, `Dine-in`, `On-site services`), Stripe Hosted Checkout redirect + return verification / Local Stripe Sandbox |
| `/orders` | `MyOrdersPage` | Live Socket.io 4-stage tracker, Admin Approval Kitchen Token & Printable Receipt modal, Delivered Green Signal & 5-star Review form |

### Protected Admin Routes (`ProtectedRoute allowedRoles={['admin']}`)
| Path | Page Component | Purpose |
|---|---|---|
| `/admin/inventory` | `AdminInventoryPage` | Grouped stock management (mobile cards + desktop table), red low-stock badges, inline updates |
| `/admin/orders` | `AdminOrdersPage` | Live `admin:newOrder` queue, Approve & Issue Token button, 4-stage status transitions, customer review badges |

---

## 2. State Management Design

### `AuthContext` (`client/src/context/AuthContext.jsx`)
- **State:** `user` (`{ id, name, email, role } | null`), `token` (`string | null`), `loading` (`boolean`).
- **Storage:** Persists JWT token in `localStorage` (`mojo_pizza_token`) and hydrates via `GET /api/auth/me` on boot.
- **Methods:**
  - `loginCustomer(email, password)` → calls `POST /api/auth/login`
  - `loginAdmin(email, password)` → calls `POST /api/auth/admin/login`
  - `register(payload)` → calls `POST /api/auth/register`
  - `logout()` → clears token, user, and dispatches `mojo:auth-logout` so `CartContext` clears persisted cart state.

### `CartContext` (`client/src/context/CartContext.jsx`)
- **State:** `items` (array of pizza items, each carrying `{ id, type: 'signature' | 'custom', name, varietyId?, base, sauce, cheese, vegetables[], quantity, unitPricePaise }`), `serviceType` (`'Delivery' | 'Takeaway' | 'Dine-in' | 'On-site services'`), `deliveryAddress`, `notes`.
- **Persistence:** Synced to `localStorage` (`mojo_pizza_cart_v1`) so page reloads before checkout do not lose selections; automatically cleared on `mojo:auth-logout`.
- **Note on Authority:** Display prices are strictly informational; `POST /api/orders/create-checkout` computes the authoritative total in paise on the server.
- **Methods:** `addItem(item)`, `removeItem(id)`, `updateQuantity(id, qty)`, `clearCart()`, `setServiceType`, `setDeliveryAddress`, `setNotes`.

---

## 3. 4-Step Custom Pizza Builder State Machine (`/build`)

| Step | Category | Constraint | UI Behavior |
|---|---|---|---|
| **Step 1** | `base` (5 options) | Exactly **1** required | Radio cards; items with `stock <= 0` or `!isAvailable` disabled with "Out of Stock" pill |
| **Step 2** | `sauce` (5 options) | Exactly **1** required | Radio cards; "Next" disabled until 1 sauce chosen |
| **Step 3** | `cheese` (4 options) | Exactly **1** required | Radio cards; displays 2X cheese/topping highlight |
| **Step 4** | `vegetable` (8 options) | **0 or more** multi-select | Checkbox toggle chips/cards; shows running vegetable count |

- **Step Transitions:**
  - Users can jump back to completed steps or click `Back` / `Next`.
  - Live sticky summary panel updates in real time: selected Base, Sauce, Cheese, Vegetables list, quantity selector, and total in `₹`.
  - Primary CTA: **Add to Cart & Checkout** (or **Add Another Pizza**).

---

## 4. Visual Design Tokens (MOJO Pizza - 2X Toppings)
- **Backgrounds:** Warm Ivory `#FDF8F2`, Soft Cream `#FAF1E6`, Pure Card `#FFFFFF`
- **Primary Accents:** Rich Crimson `#B91C1C` (hover `#991B1B`), Terracotta `#C2410C` (hover `#9A3412`)
- **Ornate & Badge Accents:** Warm Gold `#D97706`, Olive Herb `#15803D`, Charcoal Ink `#1F1715`, Muted Stone `#6B5B53`
- **Typography:** Display headings in `'Playfair Display', Georgia, serif` (via Google Fonts with clean fallback); UI body in `'Plus Jakarta Sans', system-ui, sans-serif`.
- **Floral & Ornate Accents:** Lightweight inline SVG filigree dividers and subtle corner botanical flourishes on hero cards and headers (zero external image asset dependencies that could 404).
- **Visual Assets & SPA Routing:** Custom brand logo & favicon (`/logo.jpg`), 8 studio-lit food photos (`/images/pizzas/*.jpg`), and SPA deep-link rewrites (`client/vercel.json`, `client/public/_redirects`).
- **Header & Footer Content:**
  - Store Name: **MOJO Pizza - 2X Toppings**
  - Address: **1 Ground Floor, 8, A/8, Jessore Rd, K.B.Sarani, Shibrenu Apartment, Ward Number 21, Kolkata, North Dumdum, West Bengal 700080, India**
  - Hours: **Open Daily, 11:00 AM – 2:00 AM**
  - Phone: **+918068172526**
  - Rating: **4.6★ (13,194 reviews)**
  - Service Options Badges: **Delivery**, **On-site services**, **Takeaway**, **Dine-in**
