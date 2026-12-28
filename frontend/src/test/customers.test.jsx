import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { creditUsage, formatPhone, isValidPhone, normalizePhone } from '../utils/customer';

// One mock for the API and one for "who is logged in" (permissions are changed per test)
const permissions = new Set();
vi.mock('../api/services', () => ({
  customersApi: { create: vi.fn(), update: vi.fn(), receivePayment: vi.fn() },
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ can: (p) => permissions.has(p) }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));

import { customersApi } from '../api/services';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import ReceivePaymentModal from '../components/customers/ReceivePaymentModal';

describe('customer helpers', () => {
  it('writes every phone number in one format', () => {
    expect(normalizePhone('0300-1234567')).toBe('03001234567');
    expect(normalizePhone('+92 300 1234567')).toBe('03001234567');
    expect(normalizePhone('923001234567')).toBe('03001234567');
  });
  it('accepts real numbers and rejects bad ones', () => {
    expect(isValidPhone('0300 1234567')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('abc')).toBe(false);
  });
  it('shows a phone number nicely', () => {
    expect(formatPhone('03001234567')).toBe('0300-1234567');
    expect(formatPhone(null)).toBe('—');
  });
  it('works out how much credit is used', () => {
    expect(creditUsage(0, 0)).toMatchObject({ tone: 'none', label: 'No credit' });
    expect(creditUsage(30000, 100000)).toMatchObject({ percent: 30, tone: 'ok' });
    expect(creditUsage(80000, 100000)).toMatchObject({ tone: 'warning' });
    expect(creditUsage(120000, 100000)).toMatchObject({ percent: 120, tone: 'danger', label: 'Over limit' });
  });
});

describe('CustomerFormModal', () => {
  beforeEach(() => { permissions.clear(); vi.clearAllMocks(); });
  const renderForm = (props = {}) => render(<CustomerFormModal open customer={null} onClose={() => {}} onSaved={() => {}} {...props} />);

  it('shows errors and does not call the API when the form is wrong', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/mobile number/i), '12345');
    await userEvent.click(screen.getByRole('button', { name: /add customer/i }));
    expect(await screen.findByText(/at least 2 letters/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid number/i)).toBeInTheDocument();
    expect(customersApi.create).not.toHaveBeenCalled();
  });

  it('sends a null email when an existing address is cleared', async () => {
    customersApi.update.mockResolvedValue({ id: '1', name: 'Tariq Motors' });
    renderForm({ customer: { id: '1', name: 'Tariq Motors', email: 'old@example.com', customerType: 'retail', creditLimit: 0 } });
    await userEvent.clear(screen.getByLabelText(/email address/i));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(customersApi.update).toHaveBeenCalledWith('1', expect.objectContaining({ email: null })));
  });

  it('hides credit limit and opening balance without the permission', () => {
    renderForm();
    expect(screen.queryByLabelText(/credit limit/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/opening balance/i)).not.toBeInTheDocument();
  });

  it('shows them with the permission and sends the numbers to the API', async () => {
    permissions.add('customer.credit');
    customersApi.create.mockResolvedValue({ id: '1', name: 'Tariq Motors', code: 'CUST-0001' });
    renderForm();
    await userEvent.type(screen.getByLabelText(/customer \/ workshop name/i), 'Tariq Motors');
    await userEvent.type(screen.getByLabelText(/credit limit/i), '50000');
    await userEvent.type(screen.getByLabelText(/opening balance/i), '1200');
    await userEvent.click(screen.getByRole('button', { name: /add customer/i }));
    await waitFor(() => expect(customersApi.create).toHaveBeenCalled());
    expect(customersApi.create.mock.calls[0][0]).toMatchObject({ name: 'Tariq Motors', creditLimit: 50000, openingBalance: 1200 });
  });
});

describe('ReceivePaymentModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not allow more than the customer owes', async () => {
    render(<ReceivePaymentModal open customer={{ id: '1', name: 'Tariq', balance: 5000 }} onClose={() => {}} onSaved={() => {}} />);
    await userEvent.type(screen.getByLabelText(/amount received/i), '6000');
    await userEvent.click(screen.getByRole('button', { name: /save payment/i }));
    expect(await screen.findByText(/owes only/i)).toBeInTheDocument();
    expect(customersApi.receivePayment).not.toHaveBeenCalled();
  });

  it('the "Full" button fills the whole amount and the payment is sent', async () => {
    customersApi.receivePayment.mockResolvedValue({ balanceAfter: 0 });
    render(<ReceivePaymentModal open customer={{ id: '1', name: 'Tariq', balance: 5000 }} onClose={() => {}} onSaved={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /^full/i }));
    await userEvent.click(screen.getByRole('button', { name: /save payment/i }));
    await waitFor(() => expect(customersApi.receivePayment).toHaveBeenCalledWith('1', expect.objectContaining({ amount: 5000, method: 'cash' })));
  });

  it('disables saving when nothing is owed', () => {
    render(<ReceivePaymentModal open customer={{ id: '1', name: 'Tariq', balance: 0 }} onClose={() => {}} onSaved={() => {}} />);
    expect(screen.getByRole('button', { name: /save payment/i })).toBeDisabled();
  });
});
