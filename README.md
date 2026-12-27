# New Auto Palace by Malik Wajahat
**Spare Parts Management & Smart POS System** — CS-301L Semester Project

Full-stack web application: **React (Vite) + Tailwind** · **NestJS** · **PostgreSQL + TypeORM** · JWT auth · RBAC · server-side audit trail.
UI follows the supplied Stitch designs; scope follows the instructor's *Semester Project Requirements* and the project SRS v1.0.

> **Build status:** delivered module by module (Modules 1-3 done). Check the table below.

| # | Module | Status |
|---|--------|--------|
| 1 | Foundation: auth, roles/permissions, users, audit trail, app shell, login, dashboard shell | ✅ Done |
| 2 | Product catalogue, vehicle fitment, inventory, stock movements, bulk CSV import | ✅ Done |
| 3 | Suppliers, purchases, supplier ledger (khata), supplier payments | ✅ Done |
| 4 | Customers, customer ledger (khata), receiving payments | ✅ Done |
| 5 | POS counter, sales & invoices, receipt, sales history | ⏳ |
| 5B | Sales returns (small, optional) | ⏳ optional |
| 6 | Expenses, owner ledger, daily cash closing | ⏳ |
| 7 | Reports & the real dashboard | ⏳ |
| 8 | Small settings screen + final delivery (report, deployment, viva guide) | ⏳ |

*Left out on purpose to keep the project simple (listed as future work in the report): offline POS (PWA), full Urdu translation,
exchange / supplier-return screens, held carts, split payments, approval pop-ups, Docker.*

## Project structure
```
backend/    NestJS API (modules, controllers, services, DTOs, TypeORM entities, guards)
frontend/   React app (pages, reusable components, contexts, hooks)
postman/    Postman collection (run with Collection Runner or newman)
docs/       Requirements traceability, architecture notes
.github/    GitHub Actions CI
```

## Prerequisites
Node.js 20+ (tested on 22), PostgreSQL 14+.

## 1. Database
```sql
CREATE USER napuser WITH PASSWORD 'choose_a_password';
CREATE DATABASE new_auto_palace OWNER napuser;
```

## 2. Backend
```bash
cd backend
cp .env.example .env        # then edit DB_PASSWORD and set a long random JWT_SECRET
npm install
npm run start:dev           # API on http://localhost:3000/api  (Swagger: /api/docs)
npm run seed                # (second terminal) creates roles, permissions and demo accounts
```
In development `DB_SYNC=true` lets TypeORM create the tables automatically. Roles and the permission catalogue are also
synced on every start (idempotent).

## 3. Frontend
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173  (Vite proxies /api to the backend)
```
For a deployed API set `VITE_API_URL=https://your-api/api` in `frontend/.env` before `npm run build`.

## Demo accounts (password for all: `ChangeMe@123`, from `SEED_DEFAULT_PASSWORD`)
| Role | Username | What to show in the viva |
|------|----------|--------------------------|
| Owner | `malik.wajahat` | Everything: users, permission matrix, audit trail, restricted data |
| Store Manager | `hamza.mgr` | Operations; **no** cost/profit/owner ledger; cannot manage users |
| POS Cashier | `bilal.pos01` | Counter only; gets **403** on users / audit |
| Warehouse Staff | `usman.inv` | Catalogue & stock only |

## Tests
```bash
cd backend  && npm run lint && npm test && npm run test:e2e   # e2e needs a test DB: CREATE DATABASE new_auto_palace_test OWNER napuser;
cd frontend && npm run lint && npm test
newman run postman/NewAutoPalace.postman_collection.json       # API running + seeded
```
Results after Module 4: **14 backend unit + 111 backend e2e + 39 frontend tests**, Postman **84 requests / 147 assertions** — all passing.

## Module 2 - Products, Inventory, Stock (how it works)
* **Products** have SKU (unique, cannot change), category, brand, origin, unit, quality, prices, minimum stock, rack location,
  many **barcodes**, many **part numbers** (OEM / Internal / Alternate) and many **vehicle fitments** (make, model, years).
* **Stock never changes directly.** Only `StockService.applyMovement()` changes `current_stock`, and it always writes a row in
  `stock_movements` (before, change, after, reason, user). Purchases and sales in later modules reuse the same function.
* **No negative stock** (SRS BR-03). The product row is locked during a change, so two cashiers at the same time cannot oversell.
* **Cost price is hidden** from users without the `cost.view` permission, in lists, details, exports and stats (SRS BR-10).
* **Delete = deactivate** (history is kept). Search works on name, SKU, any part number and any barcode.
* **Bulk import** (CSV, max 2000 rows): upload -> map columns -> check (preview) -> import. Existing SKUs/barcodes are skipped,
  never overwritten. Opening stock becomes `OPENING` movements. Each import is saved in `import_batches` and the audit log.
* Sample data: `npm run seed` adds 8 demo spare parts with fitment and stock.

| Method | Endpoint | Permission |
|--------|----------|-----------|
| GET | `/catalog` | `product.view` |
| POST | `/catalog/categories` `/manufacturers` `/vehicle-brands` `/vehicle-models` | `product.create` |
| GET POST | `/products` | `product.view` / `product.create` |
| GET PATCH DELETE | `/products/:id` (DELETE = deactivate) | view / `product.edit` / `product.deactivate` |
| PATCH | `/products/:id/activate` | `product.deactivate` |
| GET | `/products/stats` `/products/export` | `inventory.view` / `data.export` |
| GET | `/stock/movements` `/stock/summary` | `inventory.view` |
| POST | `/stock/adjustments` | `stock.adjust` |
| POST | `/import/products/preview` `/commit` · GET `/history` | `import.run` |

## Module 3 - Suppliers, Purchases, Supplier ledger (how it works)
* **Supplier** = a shop we buy from (name + phone must be unique together). There is **no balance column**: what we owe is always the
  sum of the supplier's **ledger rows** (`supplier_ledger_entries`, SRS BR-06). A supplier with purchases or ledger rows can only be
  **deactivated**; a never-used supplier can be deleted.
* **Ledger ("khata")**: `credit` = we owe more (purchase, opening balance), `debit` = we owe less (payment, reversal). Every row stores the
  running balance. Rows are **only added, never edited or deleted** - a mistake is fixed with a new row. A negative balance means we paid in advance.
* **Purchase life cycle**: `draft` (editable / deletable, changes nothing) -> `posted` -> `cancelled`.
  The bill number (`PUR-2026-0001`) is made on the server with one atomic SQL statement, so two users can never get the same number.
* **Posting** (one DB transaction): re-check supplier + products -> `StockService.applyMovement` type `PURCHASE` for each item ->
  **weighted-average cost** -> ledger row (supplier balance goes up by the bill total) -> payment + ledger row if paid now -> audit row.
  If any step fails, everything is rolled back (tested). The browser only sends quantities and unit costs; **totals are always computed on the server**.
* **Weighted-average cost**: `new_avg = (old_qty x old_cost + new_qty x new_cost) / (old_qty + new_qty)`.
  Example: 10 pcs at Rs. 100 + 10 pcs bought at Rs. 120 -> (1000 + 1200) / 20 = **Rs. 110**. Empty shelf -> the new cost becomes the cost.
  If stock exists but its cost was never entered (cost 0), the new cost is used instead of averaging with 0.
* **Posted purchase is immutable.** To correct it: **Cancel** (permission `purchase.cancel`, reason required). Cancel puts the stock back out
  **only if the parts are still on the shelf** (otherwise: clear error, nothing changes), undoes the average cost and adds a reversing ledger row.
  Money already paid is *not* reversed (it really left the shop), so it shows as an **advance** (negative balance) with that supplier.
* **Payments**: cash / bank / JazzCash / Easypaisa, optionally against one bill (cannot exceed what that bill still owes). A payment above the
  balance is allowed - the screen warns and the extra becomes an advance.
* **Cost visibility**: purchase screens show unit costs to users with `purchase.view`. The *product's* average cost, margins and exports stay
  hidden without `cost.view` (the purchase API never sends the product's `costPrice`). Which roles should see purchase cost is an **open decision** (SRS OD list).
* **Default roles**: Owner = everything (incl. cancel). Manager = view/create purchases, manage suppliers, ledger view; **no** `purchase.cancel`.
  Cashier and Warehouse staff = none of these.
* Duplicate **supplier invoice number** for the same supplier is rejected (409). Sample data: `npm run seed` adds 5 suppliers, 5 posted
  purchases, 3 payments and 1 draft (safe to run twice).

| Method | Endpoint | Permission |
|--------|----------|-----------|
| GET POST | `/suppliers` | `supplier.view` / `supplier.manage` |
| GET | `/suppliers/stats` | `supplier.view` |
| GET PATCH DELETE | `/suppliers/:id` (DELETE only if never used) | view / `supplier.manage` |
| PATCH | `/suppliers/:id/deactivate` `/activate` | `supplier.manage` |
| GET | `/suppliers/:id/ledger` (date, type, search, paging) | `supplier_ledger.view` |
| GET | `/suppliers/:id/ledger/export` (CSV rows) | `supplier_ledger.view` + `data.export` |
| POST | `/suppliers/:id/payments` | `supplier.manage` |
| GET POST | `/purchases` (list with filters / create **draft**) | `purchase.view` / `purchase.create` |
| GET | `/purchases/stats` | `purchase.view` |
| GET PATCH DELETE | `/purchases/:id` (edit / delete only while draft) | view / `purchase.create` |
| POST | `/purchases/:id/post` | `purchase.create` |
| POST | `/purchases/:id/cancel` (reason required) | `purchase.cancel` |

## Module 4 - Customers & Customer ledger (how it works)
* **Customer** = a person or workshop that buys from us. Types: `retail`, `workshop`, `wholesale` (Module 5 uses the type to choose the price).
  Every customer gets a code `CUST-0001`, made by one atomic SQL statement (two users can never get the same code).
* **Walk-in Customer** (`CUST-0000`) is created automatically at start-up and is used for cash sales. It cannot be edited, deactivated, deleted
  or given a credit limit.
* **Phone number** is optional, but when given it is saved in ONE format (`03001234567`), so `0300-1234567` and `+92 300 1234567` are the same
  person - a second customer with that number is refused (409).
* **No balance column.** What a customer owes is always the sum of his **ledger rows** (`customer_ledger_entries`). `debit` = he owes more
  (credit sale, opening balance), `credit` = he owes less (payment). Every row stores the running balance. Rows are only added, never edited or
  deleted - a mistake is fixed with a new row. This is the mirror image of the supplier ledger in Module 3.
* **Opening balance** (what he already owes today) becomes the first ledger row. **Credit limit** = the most he may owe (0 = no udhaar).
  Both need the new permission `customer.credit` (owner and manager have it by default; the cashier does not), so a cashier cannot raise his own friend's limit.
* **Receive payment**: needs `payment.receive`. The amount must be more than 0 and **not more than he owes** (no advances in this version).
  One transaction: payment row + ledger row + audit. The customer row is locked, so two payments at the same moment can never take the balance below zero.
* **Credit-limit rule for the POS**: `CustomerLedgerService.assertCanTakeCredit()` refuses credit for the walk-in customer, inactive customers, and (in `block`
  mode) a sale that would push the balance over the limit. The mode is one constant in `backend/src/common/constants/business-rules.ts` (Module 8 moves it to Settings).
* A customer with ledger rows can only be **deactivated**; a never-used customer can be deleted.
* Cashier can see balances (needed at the counter) but needs `customer_ledger.view` to open the statement.
* Demo data: `npm run seed` adds 8 customers (workshops, wholesale, retail) with opening balances, one over its credit limit, and 3 payments.

| Method | Endpoint | Permission |
|--------|----------|-----------|
| GET POST | `/customers` (search, filters: type, status, hasBalance, overLimit) | `customer.view` / `customer.manage` |
| GET PATCH DELETE | `/customers/:id` (DELETE only if never used) | view / manage |
| PATCH | `/customers/:id/deactivate` · `/customers/:id/activate` | `customer.manage` |
| GET | `/customers/stats` | `customer.view` |
| GET | `/customers/:id/ledger` · `/customers/:id/ledger/export` | `customer_ledger.view` (+ `data.export`) |
| POST | `/customers/:id/payments` | `payment.receive` |

> If you already have a database from Module 3, the **Manager** role will not have the new `customer.credit` permission (defaults are only applied when
> a role is first created). The owner can tick it in *Staff & Access -> Permission Matrix*; a fresh database gets it automatically.

## Security design (Requirements §4.C)
* Passwords hashed with **bcrypt**; the hash column is `select: false` and never returned by any endpoint.
* **JWT** auth; every request re-loads the user, so disabling an account, resetting a password, logging out or removing a
  permission takes effect **immediately** (`token_version`).
* **Two layers of guards** (global): `JwtAuthGuard` → `RolesGuard` (`@Roles('owner')`) → `PermissionsGuard` (`@RequirePermissions(...)`).
  Four roles with granular, editable permissions (SRS 4.5). All enforcement is on the **API**, the UI only hides things.
* **Validation:** class-validator DTOs + global `ValidationPipe` (whitelist, forbid unknown fields); consistent error envelope
  `{statusCode,error,message,details?,path,timestamp}`; mirrored client-side validation.
* Secrets only via environment variables (`.env` is git-ignored; see `.env.example`). Helmet, CORS allow-list, login rate-limit.

## Audit trail (Requirements §5)
Table `audit_logs`: **who** (user id + username/role snapshot), **action**, **affected record** (type, id, label), **timestamp**,
outcome, IP, workstation, sanitised details. Written **inside the same DB transaction** as the change, so a failed change leaves
no success entry. Denied attempts are logged as `ACCESS_DENIED`. Passwords/tokens/hashes are stripped by `audit.sanitizer.ts`.
Admin review: `GET /api/audit-logs` (permission `audit.view`) and the **Audit Trail** screen. There is no update/delete path.

## API summary (Module 1)
| Method | Endpoint | Access |
|--------|----------|--------|
| POST | `/auth/login` · `/auth/logout` · `/auth/change-password` | public / authenticated |
| GET | `/auth/me` · `/auth/workstations` · `/health` | authenticated / public |
| GET POST | `/users` | `user.view` / `user.manage` |
| GET PATCH DELETE | `/users/:id` | view / manage (DELETE = archive) |
| PATCH POST | `/users/:id/status` · `/users/:id/reset-password` | `user.manage` |
| GET | `/users/stats` · `/users/username-available/:u` | view / manage |
| GET | `/roles` · `/permissions` | `user.view` |
| PUT | `/roles/:id/permissions` | **Owner role** + `role.manage` |
| GET | `/audit-logs` · `/audit-logs/facets` | `audit.view` |

## Notes & decisions
* Instructor's stack (**TypeORM**) is used instead of the SRS's Prisma suggestion; entities follow the Step-3 database design (UUID keys).
* Passwords: minimum 8 chars with a letter and a number (the design mentions PINs — a 6-digit PIN is too weak for a shop system).
* Business details (address etc.) on the login screen are placeholders in `frontend/src/utils/business.js`; Module 9 moves them to Settings.
* Ledger rows use a growing number as id (not a UUID) so the order of rows is exact; everything else uses UUIDs.
* Migrations: development uses `DB_SYNC`; a generated initial migration is produced in Module 10 once the schema is final.
* UI polish (after Module 4): login page is a clean brand panel (no feature text); sidebar shows only finished screens (unfinished modules stay hidden
  until their `built` flag is set to `true` in `frontend/src/components/layout/navConfig.js`); the dashboard no longer has a "Coming soon" box.

## Theme, password reset, email and notifications

### Upgrade steps
1. `npm ci` in both `backend/` and `frontend/`.
2. Database: with `DB_SYNC=true` the new tables are created automatically. Otherwise run once:
   `psql "$DATABASE_URL" -f backend/src/database/notifications-and-password-reset.sql`
3. Add the variables below to `backend/.env` (names are also in `.env.example`).

### Email
`MAIL_ENABLED=true` with `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`.
Set `APP_URL` to the public address of the frontend; it is used for reset-password links.
Invoices are emailed after the sale is saved, to customers who have an email. Staff without an email are reset by the owner.

### Notifications (Web Push)
1. Generate keys once: `cd backend && npx web-push generate-vapid-keys`
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:you@yourdomain`, and optionally `TASK_REMINDER_HOUR` (default 9, Pakistan time). Never commit the private key.
3. On each device: sign in, open the bell, press **Enable notifications**.

Deployment requirements:
- **HTTPS** for the frontend and API. Browsers allow push only on secure pages (`http://localhost` is the one exception).
- `/sw.js` must be served from the site root, and unknown paths must fall back to `index.html` (so `/reset-password` opens).
- The server needs outbound HTTPS to the browser push services.
- The backend must stay running for the daily task reminder; a host that sleeps will send it late.
- Desktop Chrome must still be running (it may be in the background) to show messages while the tab is closed. On iPhone, add the site to the Home Screen first.
