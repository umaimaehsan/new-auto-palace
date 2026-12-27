NEW AUTO PALACE - DASHBOARD UPDATE

Included replacements/new files:
backend/src/app.module.ts
backend/src/dashboard/dashboard-task.entity.ts
backend/src/dashboard/dashboard.dto.ts
backend/src/dashboard/dashboard.service.ts
backend/src/dashboard/dashboard.controller.ts
backend/src/dashboard/dashboard.module.ts
frontend/src/api/services.js
frontend/src/pages/Dashboard.jsx

INSTALLATION (Windows)
1. Stop backend and frontend terminals (Ctrl+C).
2. Extract this ZIP into your existing project root:
   C:\Users\marya\Desktop\NewAutoPalace_Module4\new-auto-palace
   Allow the files to merge and replace the listed existing files.
3. Start backend:
   cd C:\Users\marya\Desktop\NewAutoPalace_Module4\new-auto-palace\backend
   npm run start:dev
4. Start frontend in a second terminal:
   cd C:\Users\marya\Desktop\NewAutoPalace_Module4\new-auto-palace\frontend
   npm run dev
5. Open http://localhost:5173 and refresh Dashboard.

DATABASE NOTE
The backend adds one table: dashboard_tasks. Your existing DB_SYNC=true setting lets TypeORM create this new table at backend startup. It does not seed sample tasks or create test sales/payments. Existing sales, stock and ledger rows are read only by the dashboard summary. Do not run the seed command for this update.

BEHAVIOUR
- Today's net sales = posted sales dated today minus sales returns dated today.
- Items sold = quantities on posted sales dated today (gross sold quantity).
- Stock valuation uses cost only when the signed-in user has cost.view; otherwise it displays retail valuation.
- Customer receivables and supplier payables are read-only ledger summaries, shown only with their respective ledger permissions.
- Tasks are private to the signed-in staff account. Add/edit/complete task operations do not create customer receipts, supplier payments, sales, or stock movements.

VERIFICATION
- Backend NestJS production build completed successfully.
- Frontend Dashboard.jsx and services.js passed ESLint and JSX/module parsing.
- Full Vite frontend build could not run in this Linux packaging environment because the uploaded Windows node_modules archive lacks Rollup's Linux optional native package. This is an environment packaging limitation; run npm run build on your Windows machine if you want a production build.
