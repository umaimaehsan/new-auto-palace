import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import { calcPurchaseTotals } from '../utils/purchase';
import { usePurchaseTotals } from '../hooks/usePurchaseTotals';
import { PaymentBadge, PurchaseStatusBadge } from '../components/purchases/StatusBadges';

const supplier = (over = {}) => ({
  id: 's1', name: 'Plaza Auto Parts', contactPerson: 'Haji Farooq', phone: '0321-8245670', city: 'Karachi', isActive: true,
  balance: 120000, totalPurchased: 450000, billCount: 3, ...over,
});
const META = { total: 1, page: 1, limit: 8, totalPages: 1 };

vi.mock('../api/services', () => ({
  suppliersApi: {
    stats: vi.fn().mockResolvedValue({ total: 5, active: 4, inactive: 1, totalPayable: 195000, suppliersWithPayable: 3, openBills: 2, openBillsDue: 80000 }),
    list: vi.fn(),
    get: vi.fn().mockResolvedValue({ ...{ id: 's1', name: 'Plaza Auto Parts', phone: '0321-8245670', isActive: true, balance: 120000, totalPurchased: 450000, totalPaid: 330000, openBills: 1, openBillsDue: 5000 } }),
    ledger: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 5, totalPages: 1 }, summary: {} }),
  },
  purchasesApi: { list: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 8, totalPages: 1 } }) },
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ can: (p) => ['supplier.view', 'supplier.manage'].includes(p) }) }));

import { suppliersApi } from '../api/services';
import Suppliers from '../pages/Suppliers';

describe('calcPurchaseTotals (bill maths)', () => {
  it('works out line totals, subtotal, total and balance', () => {
    const t = calcPurchaseTotals([{ quantity: '10', unitCost: '120' }, { quantity: '5', unitCost: '200' }], 200, 100, 600);
    expect(t.lineTotals).toEqual([1200, 1000]);
    expect(t.subtotal).toBe(2200);
    expect(t.total).toBe(2100); // 2200 - 200 + 100
    expect(t.balance).toBe(1500); // 2100 - 600 paid now
  });
  it('rounds to 2 decimals without floating-point noise', () => {
    expect(calcPurchaseTotals([{ quantity: 3, unitCost: 19.99 }]).total).toBe(59.97);
  });
  it('treats empty or invalid inputs as 0 and flags a too-big discount or payment', () => {
    const t = calcPurchaseTotals([{ quantity: '', unitCost: 'abc' }, { quantity: 2, unitCost: 50 }], 500, '', 900);
    expect(t.subtotal).toBe(100);
    expect(t.discountTooHigh).toBe(true);
    expect(t.paidTooHigh).toBe(true);
  });
});

describe('usePurchaseTotals hook', () => {
  it('recalculates when an input changes', () => {
    const lines = [{ quantity: 2, unitCost: 100 }];
    const { result, rerender } = renderHook(({ discount }) => usePurchaseTotals(lines, discount, 0, 0), { initialProps: { discount: 0 } });
    expect(result.current.total).toBe(200);
    rerender({ discount: 50 });
    expect(result.current.total).toBe(150);
  });
});

describe('status badges', () => {
  it('shows the status words', () => {
    render(<><PurchaseStatusBadge status="draft" /><PurchaseStatusBadge status="cancelled" /><PaymentBadge status="partial" /></>);
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
  });
});

describe('Suppliers page states', () => {
  const renderPage = () => render(<MemoryRouter><ToastProvider><Suppliers /></ToastProvider></MemoryRouter>);

  it('shows suppliers with what we owe, and the Add button for users who can manage', async () => {
    suppliersApi.list.mockResolvedValue({ items: [supplier()], meta: META });
    renderPage();
    expect(await screen.findByRole('button', { name: 'Plaza Auto Parts' })).toBeInTheDocument();
    expect(screen.getAllByText('Rs. 120,000').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Add Supplier/ })).toBeInTheDocument();
    expect(screen.queryByText(/Export/)).not.toBeInTheDocument(); // no data.export permission
  });

  it('shows an advance instead of a debt when the balance is negative', async () => {
    suppliersApi.list.mockResolvedValue({ items: [supplier({ balance: -900 })], meta: META });
    renderPage();
    expect(await screen.findByText('Advance Rs. 900')).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    suppliersApi.list.mockResolvedValue({ items: [], meta: { ...META, total: 0 } });
    renderPage();
    expect(await screen.findByText('No suppliers found')).toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    suppliersApi.list.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server broke' } } });
    renderPage();
    expect(await screen.findByText('Server broke')).toBeInTheDocument();
    suppliersApi.list.mockResolvedValue({ items: [supplier()], meta: META });
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Plaza Auto Parts' })).toBeInTheDocument());
  });

  it('opens the add-supplier form and validates it before calling the API', async () => {
    suppliersApi.list.mockResolvedValue({ items: [], meta: { ...META, total: 0 } });
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: /Add Supplier/ }))[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Add supplier' }));
    expect(await screen.findByText(/Enter the supplier name/)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid phone number/)).toBeInTheDocument();
  });
});
