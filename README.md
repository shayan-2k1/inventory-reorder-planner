# Restock: inventory reorder and purchase-order planner

**Live demo:** https://shayan-2k1.github.io/inventory-reorder-planner/

Many small multi-site businesses still reorder from a spreadsheet and gut feel. Someone walks the stockroom, guesses what's running low, and emails suppliers. Fast movers run out, slow movers pile up, and nobody can say why an order was placed.

Restock turns usage history into clear reorder decisions:

- **Reorder points per item**, from recent average daily use, the supplier's lead time, and a safety buffer sized to how much usage swings day to day at the chosen service level (90 / 95 / 98%).
- **A stock-vs-reorder-point bar** on every item, so you can see at a glance what will run out before a delivery could arrive.
- **Suggested order quantities**, rounded up to the supplier's case size and sized to cover a chosen number of days.
- **Draft purchase orders, one per supplier**, flagged when they fall below the supplier's minimum order value.
- **An approval workflow:** the stockroom lead submits, an operations manager approves or sends back with a note, the PO is emailed, and marking a delivery received updates stock. Every step is timestamped.
- **Stock count import** from CSV or the clipboard, with a was/now preview and row-level validation before anything changes.
- **Plain-language maths.** Each item shows its usage chart and a step-by-step breakdown of how the suggestion was calculated.

## About this demo

- Harbor & Pine Coffee and all suppliers are fictional. Usage history is generated with a fixed seed so the numbers are the same on every visit.
- Everything runs in the browser and is saved to local storage. Use **Reset demo data** in the sidebar to start over, and switch **Viewing as** to try the manager approval step.

## Tech

Vue 3 (Composition API), TypeScript, Vite, Chart.js via vue-chartjs. Deployed to GitHub Pages with GitHub Actions.

```bash
npm install
npm run dev
```

## What a production version adds

- Usage pulled nightly from the POS (Square, Toast, Lightspeed, Shopify) instead of manual counts.
- A backend API (Node.js or ASP.NET Core) with PostgreSQL, user accounts and role-based permissions.
- Purchase orders emailed as PDFs, and bills synced to QuickBooks or Xero.
- Per-location stock and transfers between sites.

Built by Muhammad Shayan Khan.
