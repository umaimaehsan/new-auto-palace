import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Link, Route, Routes } from 'react-router-dom';
import AppLayout from '../components/layout/AppLayout';

vi.mock('../api/client', () => ({ api: { get: vi.fn().mockResolvedValue({}) } }));
vi.mock('../components/layout/Sidebar', () => ({ default: () => null }));
vi.mock('../components/layout/Header', () => ({
  default: ({ onToggleSidebar }) => (
    <header>
      <Link to="/customers">Customers</Link>
      <Link to="?page=2">Next page</Link>
      <button onClick={onToggleSidebar}>Toggle sidebar</button>
    </header>
  ),
}));

function openShop() {
  const user = userEvent.setup();
  const { container } = render(
    <MemoryRouter initialEntries={['/inventory']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/inventory" element={<input aria-label="Product" />} />
          <Route path="/customers" element={<h1>Customer list</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return { user, page: () => container.querySelector('.route-content') };
}

describe('Page transitions', () => {
  it('starts a fresh entrance with the destination immediately available', async () => {
    const { user, page } = openShop();
    const original = page();
    await user.click(screen.getByText('Customers'));
    expect(original).not.toBeInTheDocument();
    expect(page()).toBeInTheDocument();
    expect(screen.getByRole('heading')).toHaveTextContent('Customer list');
  });

  it('keeps the page mounted while paging or resizing the sidebar', async () => {
    const { user, page } = openShop();
    const original = page();
    await user.type(screen.getByRole('textbox'), 'brake');
    await user.click(screen.getByText('Next page'));
    await user.click(screen.getByText('Toggle sidebar'));
    expect(page()).toBe(original);
    expect(screen.getByRole('textbox')).toHaveValue('brake');
  });
});
