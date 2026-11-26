# Jewellery POS Management System

Gold & Silver Jewellery Shop — POS, Billing, Inventory & Business Management.

A fully independent project (own `backend/`, `frontend/`, database, and git history) living as a
sibling folder inside the existing `C:\xampp\htdocs\pos` workspace — same convention as `veg-pos/`.
Nothing in the sibling `AJ/`, `backend/`, `frontend/`, or `veg-pos/` projects is modified.

## Stack

- Backend: PHP 8.1+, no framework, PDO + a tiny regex router, JWT auth (`firebase/php-jwt`)
- Frontend: React 18 + Vite, Tailwind CSS, React Query, React Router, Zustand
- DB: MySQL/MariaDB (XAMPP)
- Live rates: IBJA bullion rates via `https://api.dharun.dev/v1/bullion`

## Architecture highlights

- **Product master vs. physical stock**: `items` is a style/design catalog row; every physical,
  sellable object is its own serialized row in `item_pieces` with its own barcode, HUID, purity,
  and weights. `PieceMovementService` is the only code path that changes a piece's status
  (in_stock → sold → …), which structurally prevents double-selling the same piece.
- **Billing wastage ≠ physical stock deduction**: selling a piece deducts exactly that piece's
  recorded weight. Manufacturing wastage (real metal lost at the goldsmith) is tracked separately
  via `RawMetalLedgerService` / `GoldsmithLedgerService` and `manufacturing_receipts`.
- **Old gold exchange**: purity (touch %) is applied exactly once, converting to a fine-gold
  equivalent weight, priced against the pure 24K/999 rate — never a karat-specific rate applied
  twice. See `OldGoldExchangeService`.
- **Live rates**: `MetalRateService` uses the bullion API's directly-returned per-karat rates as-is
  and only derives a purity the API doesn't return (e.g. 20K, 925 silver) via an explicit,
  documented fineness-ratio fallback, tagged `source: derived` in `metal_rate_history`.
- **GST**: configurable CGST+SGST (intra-state) vs IGST (inter-state), tax-inclusive/exclusive
  billing, per-item tax codes — see `BillingCalculationService`.
- **Cash & day closing**: `cash_sessions` + `cash_session_movements` give a full audit trail behind
  the expected-vs-actual variance computed at close time.
- **Immutability**: every invoice/exchange/manufacturing-receipt snapshots the rate/purity/tax it
  used — a later rate change or settings edit never alters a completed transaction. Corrections are
  new reversal rows (cancel/return), never in-place edits or deletes.

## Setup

### 1. Database

```bash
mysql -u root -p -e "CREATE DATABASE jewellery_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql -u root -p jewellery_pos < backend/database/schema.sql
mysql -u root -p jewellery_pos < backend/database/seed.sql
```

Default login seeded: `admin@jewellerypos.local` / `Admin@123` — change immediately.

### 2. Backend

```bash
cd backend
composer install
copy .env.example .env   # set DB_PASSWORD, JWT_SECRET (32+ random chars)
```

Served by Apache at `http://localhost/pos/jewellery-pos/backend/public/api/...` (place/keep this
folder under XAMPP's `htdocs`, Apache running).

### 3. Frontend

```bash
cd frontend
npm install
copy .env.example .env   # VITE_API_BASE_URL -> the URL above
npm run dev
```

## What's built and verified this pass

Auth/roles/permissions, full DB schema (every module), product+piece management, live/manual metal
rates, POS billing (GST, discounts, split payment, hold/resume, piece-level stock deduction,
thermal+A4 print), purchases, old gold exchange, manufacturing (raw gold issue → goldsmith →
finished pieces, with real wastage reconciliation), cash sessions/day closing, customers/suppliers/
goldsmiths, dashboard, settings, basic reports (sales, stock valuation), dark/light theme, English/
Tamil language toggle, top-nav-only layout.

Verified end-to-end (by hand, matching the engine's output): decimal-weight billing math across
wastage/making-charge/stone/discount/GST, invoice numbering uniqueness under transaction rollback,
the duplicate-sale guard on a piece, old-gold fine-weight/valuation math, manufacturing wastage
reconciliation, negative-stock rejection, invoice cancellation reversal.

## Deferred / next pass

Sales & purchase returns UI, customer repair/job-work UI, physical stock verification UI, gold
savings scheme UI, barcode label printing, audit log viewer, and the deeper report catalog from the
spec — all have DB tables and/or basic CRUD endpoints already in place (`repair_jobs`,
`stock_verification_sessions`, `gold_savings_schemes`, `sales_returns`, `purchase_returns`,
`audit_logs`), just not yet a dedicated frontend page.
