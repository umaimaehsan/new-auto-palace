import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import StockCell from '../components/inventory/StockCell';
import { ToastProvider } from '../context/ToastContext';

// One product used by the tests. Cost is only present when the API allows it.
const product = (over = {}) => ({
  id: '1', name: 'Brake Pads', sku: 'BRK-1', category: { name: 'Brakes' }, origin: { countryName: 'Japan' }, quality: 'Genuine',
  unit: { abbreviation: 'set' }, currentStock: 42, minimumStock: 15, stockStatus: 'in', rackLocation: 'A-14', salePrice: 8500,
  partNumbers: [{ partNumber: '04465-02220' }], compatibilities: [], barcodes: [], isActive: true, ...over,
});

vi.mock('../api/services', () => ({
  catalogApi: { all: vi.fn().mockResolvedValue({ categories: [], vehicleBrands: [] }) },
  productsApi: {
    stats: vi.fn().mockResolvedValue({ total: 1, inStock: 1, low: 0, out: 0, stockValueAtCost: null, stockValueAtRetail: 8500 }),
    list: vi.fn(),
  },
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ can: (p) => p === 'product.create' }) }));

import { productsApi } from '../api/services';
import Inventory from '../pages/Inventory';

describe('StockCell', () => {
  it('shows Safe for healthy stock', () => {
    render(<StockCell product={product()} />);
    expect(screen.getByText('Safe')).toBeInTheDocument();
    expect(screen.getByText(/Min: 15/)).toBeInTheDocument();
  });
  it('shows Low and Empty labels', () => {
    const { rerender } = render(<StockCell product={product({ stockStatus: 'low', currentStock: 4 })} />);
    expect(screen.getByText('Low')).toBeInTheDocument();
    rerender(<StockCell product={product({ stockStatus: 'out', currentStock: 0 })} />);
    expect(screen.getByText('Empty')).toBeInTheDocument();
  });
});

describe('Inventory page', () => {
  const renderPage = () => render(<MemoryRouter><ToastProvider><Inventory /></ToastProvider></MemoryRouter>);

  it('lists products and hides cost when the API did not send it', async () => {
    productsApi.list.mockResolvedValue({ items: [product()], meta: { total: 1, page: 1, limit: 10, totalPages: 1 } });
    renderPage();
    expect(await screen.findByText('Brake Pads')).toBeInTheDocument();
    expect(screen.queryByText(/Cost Rs/)).not.toBeInTheDocument();
    expect(screen.getByText(/buying prices are private/i)).toBeInTheDocument();
  });

  it('shows cost only when the API sends costPrice', async () => {
    productsApi.list.mockResolvedValue({ items: [product({ costPrice: 6200 })], meta: { total: 1, page: 1, limit: 10, totalPages: 1 } });
    renderPage();
    expect(await screen.findByText(/Cost Rs. 6,200/)).toBeInTheDocument();
  });

  it('shows an empty state, and the Add button only for users with permission', async () => {
    productsApi.list.mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 10, totalPages: 1 } });
    renderPage();
    expect(await screen.findByText('No products found')).toBeInTheDocument();
    expect(screen.getAllByText(/Add New Product/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Import Products/)).not.toBeInTheDocument(); // no import.run permission
  });

  it('shows an error with a retry button when loading fails', async () => {
    productsApi.list.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server broke' } } });
    renderPage();
    expect(await screen.findByText('Server broke')).toBeInTheDocument();
    productsApi.list.mockResolvedValue({ items: [product()], meta: { total: 1, page: 1, limit: 10, totalPages: 1 } });
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(screen.getByText('Brake Pads')).toBeInTheDocument());
  });
});
