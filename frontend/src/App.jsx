import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

import { useLanguage } from './context/LanguageContext';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import UsersPermissions from './pages/UsersPermissions';
import UserProfile from './pages/UserProfile';
import AuditLog from './pages/AuditLog';
import ChangePassword from './pages/ChangePassword';
import NotFound from './pages/NotFound';

import Inventory from './pages/Inventory';
import ProductForm from './pages/ProductForm';
import ProductDetails from './pages/ProductDetails';
import StockMovements from './pages/StockMovements';
import BulkImport from './pages/BulkImport';

import Suppliers from './pages/Suppliers';
import Customers from './pages/Customers';
import CustomerLedger from './pages/CustomerLedger';
import SupplierLedger from './pages/SupplierLedger';

import Purchases from './pages/Purchases';
import PurchaseForm from './pages/PurchaseForm';
import PurchaseDetails from './pages/PurchaseDetails';

import POS from './pages/pos';
import SalesHistory from './pages/SalesHistory';
import SalesReturns from './pages/SalesReturns';
import BusinessInsights from './pages/BusinessInsights';

export default function App() {
  useLanguage(); // re-render every page when the language changes (see i18n/tr.js)
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/profile" element={<UserProfile self />} />

          <Route element={<ProtectedRoute anyPerms={["inventory.view", "approval.manage", "pos.use", "customer.view", "report.view"]} />}><Route path="/business-insights" element={<BusinessInsights />} /></Route>
          <Route element={<ProtectedRoute perm="report.view" />}><Route path="/reports" element={<Navigate to="/business-insights?tab=analytics" replace />} /></Route>

          <Route element={<ProtectedRoute perm="dashboard.view" />}>
            <Route path="/dashboard" element={<Dashboard />} />
          </Route>

          <Route element={<ProtectedRoute perm="user.view" />}>
            <Route path="/users" element={<UsersPermissions />} />
            <Route path="/users/:id" element={<UserProfile />} />
          </Route>

          <Route element={<ProtectedRoute perm="audit.view" />}>
            <Route path="/audit" element={<AuditLog />} />
          </Route>

          {/* POS also reads the product catalogue and customer directory. */}
          <Route element={<ProtectedRoute perm="pos.use" />}>
            <Route element={<ProtectedRoute perm="product.view" />}>
              <Route element={<ProtectedRoute perm="customer.view" />}>
                <Route path="/pos" element={<POS />} />
              </Route>
            </Route>
          </Route>

          <Route element={<ProtectedRoute perm="sale.view" />}>
            <Route path="/sales-history" element={<SalesHistory />} />
          </Route>

          {/* Returns page reads sales history and requires return permission to process. */}
          <Route element={<ProtectedRoute perm="sale.view" />}>
            <Route element={<ProtectedRoute perm="return.process" />}>
              <Route path="/sales-returns" element={<SalesReturns />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute perm="inventory.view" />}>
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/inventory/stock" element={<StockMovements />} />
            <Route path="/inventory/:id" element={<ProductDetails />} />
          </Route>

          <Route element={<ProtectedRoute perm="product.create" />}>
            <Route path="/inventory/new" element={<ProductForm />} />
          </Route>

          <Route element={<ProtectedRoute perm="product.edit" />}>
            <Route path="/inventory/:id/edit" element={<ProductForm />} />
          </Route>

          <Route element={<ProtectedRoute perm="import.run" />}>
            <Route path="/inventory/import" element={<BulkImport />} />
          </Route>

          <Route element={<ProtectedRoute perm="supplier.view" />}>
            <Route path="/suppliers" element={<Suppliers />} />
          </Route>

          <Route element={<ProtectedRoute perm="customer.view" />}>
            <Route path="/customers" element={<Customers />} />
          </Route>

          <Route element={<ProtectedRoute perm="customer_ledger.view" />}>
            <Route path="/customers/:id/ledger" element={<CustomerLedger />} />
          </Route>

          <Route element={<ProtectedRoute perm="supplier_ledger.view" />}>
            <Route path="/suppliers/:id/ledger" element={<SupplierLedger />} />
          </Route>

          <Route element={<ProtectedRoute perm="purchase.view" />}>
            <Route path="/purchases" element={<Purchases />} />
            <Route path="/purchases/:id" element={<PurchaseDetails />} />
          </Route>

          <Route element={<ProtectedRoute perm="purchase.create" />}>
            <Route path="/purchases/new" element={<PurchaseForm />} />
            <Route path="/purchases/:id/edit" element={<PurchaseForm />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
