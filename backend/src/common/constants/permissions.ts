/**
 * Central permission catalogue (SRS 4.5 - granular, backend-enforced).
 * Every future module adds its codes here; RbacBootstrapService syncs them to the DB at startup.
 */
export interface PermissionDef {
  code: string;
  module: string;
  label: string;
  description: string;
  /** Sensitive = cost / profit / owner-ledger / administration (shown in the "Restricted" band of the matrix). */
  sensitive?: boolean;
}

export const P = {
  DASHBOARD_VIEW: 'dashboard.view',

  POS_USE: 'pos.use',
  SALE_VIEW: 'sale.view',
  SALE_CANCEL: 'sale.cancel',
  PRICE_CHANGE: 'price.change',
  DISCOUNT_APPLY: 'discount.apply',
  CREDIT_SELL: 'credit.sell',
  PAYMENT_RECEIVE: 'payment.receive',
  RETURN_PROCESS: 'return.process',
  CASH_CLOSE: 'cash.close',

  PRODUCT_VIEW: 'product.view',
  PRODUCT_CREATE: 'product.create',
  PRODUCT_EDIT: 'product.edit',
  PRODUCT_DEACTIVATE: 'product.deactivate',
  INVENTORY_VIEW: 'inventory.view',
  STOCK_ADJUST: 'stock.adjust',
  STOCK_RECEIVE: 'stock.receive',
  IMPORT_RUN: 'import.run',
  DATA_EXPORT: 'data.export',

  PURCHASE_VIEW: 'purchase.view',
  PURCHASE_CREATE: 'purchase.create',
  PURCHASE_CANCEL: 'purchase.cancel',
  SUPPLIER_VIEW: 'supplier.view',
  SUPPLIER_MANAGE: 'supplier.manage',
  SUPPLIER_LEDGER_VIEW: 'supplier_ledger.view',

  CUSTOMER_VIEW: 'customer.view',
  CUSTOMER_MANAGE: 'customer.manage',
  CUSTOMER_LEDGER_VIEW: 'customer_ledger.view',
  CUSTOMER_CREDIT: 'customer.credit',

  EXPENSE_VIEW: 'expense.view',
  EXPENSE_CREATE: 'expense.create',
  REPORT_VIEW: 'report.view',
  APPROVAL_MANAGE: 'approval.manage',

  COST_VIEW: 'cost.view',
  PROFIT_VIEW: 'profit.view',
  OWNER_LEDGER_VIEW: 'owner_ledger.view',
  OWNER_LEDGER_MANAGE: 'owner_ledger.manage',

  USER_VIEW: 'user.view',
  USER_MANAGE: 'user.manage',
  ROLE_MANAGE: 'role.manage',
  AUDIT_VIEW: 'audit.view',
  SETTINGS_VIEW: 'settings.view',
  SETTINGS_MANAGE: 'settings.manage',
} as const;

export type PermissionCode = (typeof P)[keyof typeof P];

const M = {
  DASH: 'Dashboard',
  POS: 'POS & Counter Operations',
  INV: 'Inventory & Catalog',
  PUR: 'Purchases & Suppliers',
  CUS: 'Customers & Ledger',
  FIN: 'Expenses & Reports',
  RES: 'Restricted Financial Modules',
  ADM: 'Administration & Security',
};
export const PERMISSION_MODULE_ORDER = [M.DASH, M.POS, M.INV, M.PUR, M.CUS, M.FIN, M.RES, M.ADM];

export const PERMISSION_CATALOG: PermissionDef[] = [
  { code: P.DASHBOARD_VIEW, module: M.DASH, label: 'View dashboard', description: 'See daily KPI tiles and recent transactions.' },

  { code: P.POS_USE, module: M.POS, label: 'Use POS counter', description: 'Open POS, scan items, complete sales and print invoices.' },
  { code: P.SALE_VIEW, module: M.POS, label: 'View sales history', description: 'Search and open posted invoices.' },
  { code: P.SALE_CANCEL, module: M.POS, label: 'Cancel / reverse sale', description: 'Reverse a posted invoice with a reason.' },
  { code: P.PRICE_CHANGE, module: M.POS, label: 'Change selling price', description: 'Override the catalogue price on a POS line.' },
  { code: P.DISCOUNT_APPLY, module: M.POS, label: 'Apply discount', description: 'Give discounts within configured limits.' },
  { code: P.CREDIT_SELL, module: M.POS, label: 'Sell on credit', description: 'Post a sale against a customer account.' },
  { code: P.PAYMENT_RECEIVE, module: M.POS, label: 'Receive payment', description: 'Record customer receipts and allocations.' },
  { code: P.RETURN_PROCESS, module: M.POS, label: 'Process returns / exchange', description: 'Create customer returns and exchanges.' },
  { code: P.CASH_CLOSE, module: M.POS, label: 'Close daily cash', description: 'Perform the end-of-day cash reconciliation.' },

  { code: P.PRODUCT_VIEW, module: M.INV, label: 'View products', description: 'Browse the parts catalogue.' },
  { code: P.PRODUCT_CREATE, module: M.INV, label: 'Create products', description: 'Add new spare parts and fitment data.' },
  { code: P.PRODUCT_EDIT, module: M.INV, label: 'Edit products', description: 'Update product details and prices.' },
  { code: P.PRODUCT_DEACTIVATE, module: M.INV, label: 'Deactivate products', description: 'Hide a product from sale without deleting history.' },
  { code: P.INVENTORY_VIEW, module: M.INV, label: 'View inventory', description: 'See stock quantity, bins and movement history.' },
  { code: P.STOCK_ADJUST, module: M.INV, label: 'Adjust stock', description: 'Record damage, loss and manual adjustments.' },
  { code: P.STOCK_RECEIVE, module: M.INV, label: 'Receive stock', description: 'Receive goods against purchases.' },
  { code: P.IMPORT_RUN, module: M.INV, label: 'Bulk import', description: 'Import products and opening stock.' },
  { code: P.DATA_EXPORT, module: M.INV, label: 'Export data', description: 'Download CSV / Excel exports.' },

  { code: P.PURCHASE_VIEW, module: M.PUR, label: 'View purchases', description: 'Browse supplier purchase records.' },
  { code: P.PURCHASE_CREATE, module: M.PUR, label: 'Record purchase', description: 'Create and post supplier purchases.' },
  { code: P.PURCHASE_CANCEL, module: M.PUR, label: 'Cancel purchase', description: 'Reverse a posted purchase.' },
  { code: P.SUPPLIER_VIEW, module: M.PUR, label: 'View suppliers', description: 'See supplier profiles and balances.' },
  { code: P.SUPPLIER_MANAGE, module: M.PUR, label: 'Manage suppliers', description: 'Create / edit suppliers and record payments.' },
  { code: P.SUPPLIER_LEDGER_VIEW, module: M.PUR, label: 'View supplier ledger', description: 'Open supplier statements.' },

  { code: P.CUSTOMER_VIEW, module: M.CUS, label: 'View customers', description: 'Look up customer profiles and history.' },
  { code: P.CUSTOMER_MANAGE, module: M.CUS, label: 'Manage customers', description: 'Create and edit customers.' },
  { code: P.CUSTOMER_LEDGER_VIEW, module: M.CUS, label: 'View customer ledger', description: 'Open customer khata / statements.' },
  { code: P.CUSTOMER_CREDIT, module: M.CUS, label: 'Set credit limit', description: 'Set a customer credit limit and opening balance.' },

  { code: P.EXPENSE_VIEW, module: M.FIN, label: 'View expenses', description: 'Browse shop expenses.' },
  { code: P.EXPENSE_CREATE, module: M.FIN, label: 'Record expenses', description: 'Add new expense entries.' },
  { code: P.REPORT_VIEW, module: M.FIN, label: 'View reports', description: 'Sales, stock, receivable and payable reports.' },
  { code: P.APPROVAL_MANAGE, module: M.POS, label: 'Review discount approvals', description: 'Approve or reject staff discount requests.' },

  { code: P.COST_VIEW, module: M.RES, label: 'See purchase cost (COGS)', description: 'Wholesale purchase cost is masked without this.', sensitive: true },
  { code: P.PROFIT_VIEW, module: M.RES, label: 'See profit & margins', description: 'Profit reports and margin analytics.', sensitive: true },
  { code: P.OWNER_LEDGER_VIEW, module: M.RES, label: 'View owner ledger', description: 'Capital and drawings (owner-only by default).', sensitive: true },
  { code: P.OWNER_LEDGER_MANAGE, module: M.RES, label: 'Manage owner ledger', description: 'Record capital contributions and drawings.', sensitive: true },

  { code: P.USER_VIEW, module: M.ADM, label: 'View users', description: 'List staff accounts.', sensitive: true },
  { code: P.USER_MANAGE, module: M.ADM, label: 'Manage users', description: 'Create, disable and reset staff accounts.', sensitive: true },
  { code: P.ROLE_MANAGE, module: M.ADM, label: 'Manage role permissions', description: 'Edit the permission matrix.', sensitive: true },
  { code: P.AUDIT_VIEW, module: M.ADM, label: 'View audit trail', description: 'Read the server-side activity log.', sensitive: true },
  { code: P.SETTINGS_VIEW, module: M.ADM, label: 'View settings', description: 'Open system configuration.' },
  { code: P.SETTINGS_MANAGE, module: M.ADM, label: 'Manage settings', description: 'Change business profile and configuration.', sensitive: true },
];

export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.map((p) => p.code);

export interface SystemRoleDef {
  name: string;
  displayName: string;
  description: string;
  permissions: string[];
}

/** Defaults applied once, when a system role is first created. Later edits via the matrix are never overwritten. */
export const SYSTEM_ROLES: SystemRoleDef[] = [
  {
    name: 'owner',
    displayName: 'Proprietor / Owner',
    description: 'Full system access including cost, profit, owner ledger, users and settings.',
    permissions: ALL_PERMISSION_CODES,
  },
  {
    name: 'manager',
    displayName: 'Store Manager',
    description: 'Supervises operations. Cost, profit and owner ledger are NOT granted by default.',
    permissions: [
      P.DASHBOARD_VIEW, P.POS_USE, P.SALE_VIEW, P.SALE_CANCEL, P.DISCOUNT_APPLY, P.CREDIT_SELL,
      P.PAYMENT_RECEIVE, P.RETURN_PROCESS, P.CASH_CLOSE, P.PRODUCT_VIEW, P.PRODUCT_CREATE,
      P.PRODUCT_EDIT, P.INVENTORY_VIEW, P.STOCK_ADJUST, P.STOCK_RECEIVE, P.DATA_EXPORT,
      P.PURCHASE_VIEW, P.PURCHASE_CREATE, P.SUPPLIER_VIEW, P.SUPPLIER_MANAGE, P.SUPPLIER_LEDGER_VIEW,
      P.CUSTOMER_VIEW, P.CUSTOMER_MANAGE, P.CUSTOMER_LEDGER_VIEW, P.CUSTOMER_CREDIT, P.EXPENSE_VIEW, P.EXPENSE_CREATE,
      P.REPORT_VIEW, P.APPROVAL_MANAGE, P.USER_VIEW, P.SETTINGS_VIEW,
    ],
  },
  {
    name: 'cashier',
    displayName: 'POS Cashier',
    description: 'Counter billing, customer lookup and receipts. No cost, margin or profit access.',
    permissions: [
      P.DASHBOARD_VIEW, P.POS_USE, P.SALE_VIEW, P.PRODUCT_VIEW, P.INVENTORY_VIEW,
      P.CUSTOMER_VIEW, P.CUSTOMER_MANAGE, P.PAYMENT_RECEIVE,
    ],
  },
  {
    name: 'inventory',
    displayName: 'Warehouse & Stock Staff',
    description: 'Product catalogue, stock receiving, adjustments and movement history.',
    permissions: [
      P.DASHBOARD_VIEW, P.PRODUCT_VIEW, P.PRODUCT_CREATE, P.PRODUCT_EDIT, P.PRODUCT_DEACTIVATE,
      P.INVENTORY_VIEW, P.STOCK_ADJUST, P.STOCK_RECEIVE, P.IMPORT_RUN,
    ],
  },
];
