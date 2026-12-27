# Requirements traceability

## Instructor requirements (Full_Stack_Project_Requirements.docx)
| Requirement | Where it is met | Status |
|---|---|---|
| ≥5 routes, responsive, nav, search/filter, loading & error states | Login, Dashboard, Users & Permissions, User profile, Audit Trail, Change password (+ more per module) | ✅ M1 |
| Reusable components, props, state, controlled forms | `components/ui/*`, `UserForm` | ✅ |
| Custom hook | `useApi`, `useDebounce` | ✅ |
| Context API shared state | `AuthContext`, `ToastContext`, `LanguageContext` | ✅ |
| ≥8 endpoints / 3 business modules | Auth, Users, Roles/RBAC, Audit (M1: 19 endpoints); more in M2–M9 | ✅ |
| ≥4 related entities, PK/FK, constraints, sample data | `users`, `roles`, `permissions`, `role_permissions`, `audit_logs` + seed | ✅ |
| Login/logout, hashed passwords, protected APIs, 2+ roles | bcrypt, JWT, 4 roles, guards | ✅ |
| FE + BE validation, DTOs, ValidationPipe | `dto/*`, form validation | ✅ |
| Postman ≥10 tests (success, invalid, unauthorized, forbidden, workflow) | `postman/` (84 requests, 147 assertions) | ✅ |
| CRUD on ≥2 core entities | Users (CRUD) in M1; **Products (CRUD + deactivate)** in M2; **Suppliers (CRUD + deactivate)** and **Purchases (draft CRUD)** in M3; **Customers (CRUD + deactivate + payments)** in M4 | ✅ |
| One workflow over multiple entities | **Purchase posting (M3)**: purchase + items + stock movements + product cost + supplier ledger + payment + audit in one transaction (rolled back on failure, tested). Sale posting follows in M5 | ✅ M3 |
| Guards, env secrets, hashed passwords, API-side rejection | see README security section | ✅ |
| Audit trail: who/action/record/time; authorized, unauthorized, admin review; no secrets | `audit` module + e2e tests | ✅ |
| GitHub Actions: build + test/lint | `.github/workflows/ci.yml` | ✅ |
| Deployment / runnable demo, report, README, team evidence | README now; report + deployment in M10 | ⏳ |

## SRS items delivered in Module 4
FR-CUS (customer profile, type retail / workshop / wholesale, protected Walk-in customer, unique phone in one format, active / inactive),
FR-LED-CUS (customer ledger with running balance, receive payment, statement filters, CSV export), BR-06 (balance = sum of ledger, no balance column),
credit limit + opening balance (permission `customer.credit`), `CustomerLedgerService.assertCanTakeCredit()` ready for the POS (Module 5), BR-17 (CREATE, UPDATE, PAYMENT,
ACTIVATE, DEACTIVATE, DELETE audited), concurrency-safe payments (row lock, tested).
Left out on purpose (not needed for the teacher's minimum): customer vehicles table, statement printing, advance / overpayment, price-tier tables, ageing buckets, SMS / WhatsApp.

## SRS items delivered in Module 3
FR-SUP (supplier profile, active/inactive, unique name+phone, opening balance), FR-PUR (draft -> post -> cancel, supplier invoice no.,
duplicate invoice check, discount + freight, paid now, stock-in through movements), FR-LED-SUP (supplier ledger with running balance,
payments by cash/bank/JazzCash/Easypaisa, advance as negative balance, print + CSV export), BR-06 (balance = sum of ledger),
BR-09 (stock only via `applyMovement`), BR-10 (product cost still hidden), BR-17 (every action audited: CREATE, UPDATE, POST, CANCEL, PAYMENT,
DEACTIVATE, DELETE), costing = weighted average (OD-01 assumption).
Left out on purpose (no data behind them, or not in scope yet): credit limit, NTN / bank account, importer categories, overdue ageing and
due dates, the monthly procurement chart, FIFO bill allocation, supplier returns screen (ledger type `PURCHASE_RETURN` is ready for Module 6).

## SRS items delivered in Module 2
FR-PROD (SKU, barcodes, part numbers, fitment, categories, brands, origin, unit, quality), FR-STOCK (movement ledger, adjustments,
low/out of stock), FR-IMPORT (preview, mapping, duplicate rule, history), BR-03 (no negative stock), BR-09 (stock only via movements),
BR-10 (cost hidden), AC-10 (cost visibility by permission). Product-level workflow with several tables: create product -> barcodes ->
part numbers -> fitment -> opening stock movement -> audit, all in one transaction.

## SRS items delivered in Module 1
FR-USER (users, roles, granular permissions, audit), AC-01, AC-10 (partly: backend enforcement in place; cost/profit fields arrive with products),
BR-10 (permission model), BR-17 (attributable changes), 7.1 (security), 7.8 (EN/Urdu + RTL toggle infrastructure).

## Open SRS decisions still needed from the instructor/owner (OD-01 … OD-10)
**Which roles may see purchase cost (OD new in M3: currently everyone with `purchase.view`; product average cost still needs `cost.view`)**, costing method (weighted average assumed), negative stock (disabled by default), credit-limit/discount rules, tax/invoice rules, hardware.
