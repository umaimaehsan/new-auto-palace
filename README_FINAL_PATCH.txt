NEW AUTO PALACE - FINAL INTEGRATION REVIEW PATCH

Apply this ZIP at the project root:
C:\Users\marya\Desktop\NewAutoPalace_Module4\new-auto-palace

Choose Replace files if prompted.

Files:
- backend/src/sales/sales.entities.ts
  Removes two unused imports reported by backend ESLint. No entity/schema behavior is changed.
- frontend/src/pages/SalesReturns.jsx
  Escapes an apostrophe in JSX text so frontend ESLint passes. No return workflow behavior is changed.

Review findings:
- Sales return service already validates posted sale, locks relevant rows, checks remaining returnable quantities, restores stock, applies customer-ledger adjustment/refund transactionally, and sends return email outside the transaction.
- Sales history invoice search/details already exist; search results are capped at 50 and default history at 100 records.
- POS uses salePrice; JazzCash personal-wallet records require permission, staff verification flag, amount, and reference.
- EmailModule is already registered in AppModule in this uploaded version.
- Dashboard summary/tasks and recent-activity removal are present.
- No test sales/payments or dummy records were created.

Validation:
- Backend Nest build: passed.
- Backend ESLint: passed.
- Frontend ESLint: passed.
- Frontend Vite build could not be run in this Linux review environment because the uploaded node_modules archive lacks @rollup/rollup-linux-x64-gnu. This is a platform-specific optional dependency issue; run npm install on the Windows project before the final frontend build if needed.
- Application/database workflow tests were intentionally not run, in line with the instruction to reserve testing for the next phase.

No .env, secrets, node_modules, or dist folders are included.
