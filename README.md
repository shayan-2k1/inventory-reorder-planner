# Restock: inventory reorder and purchase-order planner

**Run it locally:** `npm install && npm run dev` (the hosted demo has been taken down).

Many small multi-site businesses still reorder from a spreadsheet and gut feel. Someone walks the stockroom, guesses what's running low, and emails suppliers. Fast movers run out, slow movers pile up, and nobody can say why an order was placed.

Restock turns usage history into clear reorder decisions:

- **Reorder points per item**, from recent average daily use, the supplier's lead time, and a safety buffer sized to how much usage swings day to day at the chosen service level (90 / 95 / 98%).
- **A stock-vs-reorder-point bar** on every item, so you can see at a glance what will run out before a delivery could arrive.
- **Suggested order quantities**, rounded up to the supplier's case size and sized to cover a chosen number of days.
- **Draft purchase orders, one per supplier**, flagged when they fall below the supplier's minimum order value.
- **An approval workflow:** the stockroom lead submits, an operations manager approves or sends back with a note, the PO is emailed, and marking a delivery received updates stock. Every step is timestamped.
- **Stock count import** from CSV or the clipboard, with a was/now preview and row-level validation before anything changes.
- **Plain-language maths.** Each item shows its usage chart and a step-by-step breakdown of how the suggestion was calculated.

## Sign-in, roles and database

Sign in with one of the demo accounts on the login screen (password `demo1234`):

| Role | Email | Can do |
|---|---|---|
| Stockroom lead | stockroom@harborpine.example | Count stock, import counts, prepare and submit orders, receive deliveries |
| Operations manager | ops@harborpine.example | Everything above, plus approve and send orders, planning settings, Database page, reset |
| Finance (view only) | finance@harborpine.example | Read-only access and CSV downloads |

- **Database:** SQLite (via sql.js/WebAssembly) running in the browser and saved to IndexedDB. Tables: `users`, `sessions`, `audit_log`, `suppliers`, `skus`, `purchase_orders`, `po_lines`, `po_events`, `settings`.
- **Auth:** passwords are stored as salted PBKDF2-SHA256 hashes; sign-in creates a random session token that expires after 8 hours; sign-out deletes it. Permissions are checked both in the UI and in the store functions that change data.
- **Database page:** managers can see row counts and run read-only SELECT queries, with example queries for stock value, order totals and the audit log.

## About this demo

- Harbor & Pine Coffee and all suppliers are fictional. Usage history is generated with a fixed seed so the numbers are the same on every visit.
- Everything runs in the browser. Sign in as the stockroom lead to prepare an order, then as the operations manager to approve it. Managers can use **Reset demo data** to start over.

## Tech

Vue 3 (Composition API), TypeScript, Vite, SQLite (sql.js), Web Crypto, Chart.js via vue-chartjs. Deployed to GitHub Pages with GitHub Actions.

```bash
npm install
npm run dev
```

## What a production version adds

- Usage pulled nightly from the POS (Square, Toast, Lightspeed, Shopify) instead of manual counts.
- A backend API (Node.js or ASP.NET Core) with a hosted PostgreSQL database and single sign-on.
- Purchase orders emailed as PDFs, and bills synced to QuickBooks or Xero.
- Per-location stock and transfers between sites.

Built by Muhammad Shayan Khan.
