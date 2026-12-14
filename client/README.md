# MOJO Pizza - 2X Toppings — Storefront & Admin UI (`client/`)

React 18, Vite 6, React Router 7, Tailwind CSS 3, Axios, and Socket.io Client single-page application.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server on `http://localhost:5173` |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview production bundle locally |

## Environment Variables
Copy `.env.example` to `.env` and configure:
- `VITE_API_URL` — Backend REST API base URL (default `http://localhost:5000/api`)
- `VITE_SOCKET_URL` — Backend Socket.io server URL (default `http://localhost:5000`)
- `VITE_STRIPE_PUBLISHABLE_KEY` — Stripe public Publishable Key (`pk_test_...` / `pk_live_...`)

## Deployment
Configured for SPA client-side routing on Vercel ([vercel.json](./vercel.json)) and Netlify ([public/_redirects](./public/_redirects)).
