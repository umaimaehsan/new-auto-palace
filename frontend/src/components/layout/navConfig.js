/**
 * Single source of truth for navigation (sidebar, header quick-jump, route guards).
 * `built: false` items are rendered greyed-out until their module ships.
 */
export const NAV_SECTIONS = [
  {
    titleKey: 'nav.operations',
    items: [
      { key: 'dashboard', labelKey: 'nav.dashboard', icon: 'dashboard', to: '/dashboard', perm: 'dashboard.view', built: true },
      { key: 'pos', labelKey: 'nav.pos', icon: 'point_of_sale', to: '/pos', perm: 'pos.use', built: true, module: 5 },
      { key: 'sales-history', labelKey: 'nav.salesHistory', icon: 'receipt_long', to: '/sales-history', perm: 'sale.view', built: true, module: 5 },
      { key: 'sales-returns', labelKey: 'nav.salesReturns', icon: 'assignment_return', to: '/sales-returns', perm: 'return.process', built: true, module: 5 },
      { key: 'inventory', labelKey: 'nav.inventory', icon: 'inventory_2', to: '/inventory', perm: 'inventory.view', built: true },
      { key: 'purchases', labelKey: 'nav.purchases', icon: 'shopping_cart', to: '/purchases', perm: 'purchase.view', built: true },
      { key: 'customers', labelKey: 'nav.customers', icon: 'groups', to: '/customers', perm: 'customer.view', built: true },
      { key: 'business-insights', labelKey: 'Business Insights', icon: 'insights', to: '/business-insights', anyPerms: ['inventory.view', 'approval.manage', 'pos.use', 'customer.view', 'report.view'], built: true },
      { key: 'suppliers', labelKey: 'nav.suppliers', icon: 'local_shipping', to: '/suppliers', perm: 'supplier.view', built: true },
      { key: 'expenses', labelKey: 'nav.expenses', icon: 'receipt_long', to: '/expenses', perm: 'expense.view', built: false, module: 7 },
      { key: 'owner-ledger', labelKey: 'nav.ownerLedger', icon: 'account_balance_wallet', to: '/owner-ledger', perm: 'owner_ledger.view', built: false, module: 7 },
      { key: 'reports', labelKey: 'nav.reports', icon: 'bar_chart', to: '/reports', perm: 'report.view', built: true, module: 8 },
      { key: 'cash-closing', labelKey: 'nav.cashClosing', icon: 'point_of_sale', to: '/cash-closing', perm: 'cash.close', built: false, module: 7 },
    ],
  },
  {
    titleKey: 'nav.configuration',
    items: [
      { key: 'users', labelKey: 'nav.users', icon: 'manage_accounts', to: '/users', perm: 'user.view', built: true },
      { key: 'audit', labelKey: 'nav.auditLog', icon: 'history', to: '/audit', perm: 'audit.view', built: true },
      { key: 'settings', labelKey: 'nav.settings', icon: 'settings', to: '/settings', perm: 'settings.view', built: false, module: 9 },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);
