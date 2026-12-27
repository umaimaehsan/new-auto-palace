import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

vi.mock('../api/services', () => ({
  authApi: {
    workstations: vi.fn().mockResolvedValue([{ id: 'till-1', name: 'Till #1 • Main Counter' }]),
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
  },
}));
vi.mock('../api/client', async (orig) => {
  const real = await orig();
  return { ...real, api: { get: vi.fn().mockResolvedValue({}), interceptors: real.api.interceptors } };
});

import { authApi } from '../api/services';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LanguageProvider } from '../context/LanguageContext';
import Login from '../pages/Login';
import ProtectedRoute from '../components/ProtectedRoute';
import PermissionGate from '../components/ui/PermissionGate';

const wrap = (ui, route = '/login') =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <LanguageProvider><ToastProvider><AuthProvider>{ui}</AuthProvider></ToastProvider></LanguageProvider>
    </MemoryRouter>,
  );

const loginRoutes = (
  <Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<ProtectedRoute />}><Route path="/dashboard" element={<p>SECRET DASHBOARD</p>} /></Route>
  </Routes>
);

describe('Login page', () => {
  it('shows client-side validation errors and does not call the API', async () => {
    wrap(loginRoutes);
    await userEvent.click(screen.getByRole('button', { name: /^login/i }));
    expect(await screen.findByText(/enter your username/i)).toBeInTheDocument();
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('labels inputs accessibly', () => {
    wrap(loginRoutes);
    expect(screen.getByLabelText(/username or email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toBeInTheDocument();
  });

  it('shows the server error message on bad credentials', async () => {
    authApi.login.mockRejectedValueOnce({ response: { status: 401, data: { message: 'Invalid username or password.' } } });
    wrap(loginRoutes);
    await userEvent.type(screen.getByLabelText(/username or email/i), 'bilal');
    await userEvent.type(screen.getByLabelText(/^password/i), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: /^login/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password.');
  });

  it('logs in and lands on the protected dashboard', async () => {
    authApi.login.mockResolvedValueOnce({
      accessToken: 't', workstation: 'till-1',
      user: { id: '1', fullName: 'Bilal', username: 'bilal', mustChangePassword: false, role: { name: 'cashier', displayName: 'POS Cashier' }, permissions: ['dashboard.view'] },
    });
    wrap(loginRoutes);
    await userEvent.type(screen.getByLabelText(/username or email/i), 'bilal');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Good1234');
    await userEvent.click(screen.getByRole('button', { name: /^login/i }));
    await waitFor(() => expect(screen.getByText('SECRET DASHBOARD')).toBeInTheDocument());
  });
});

describe('Route protection', () => {
  it('redirects anonymous visitors to /login', async () => {
    wrap(loginRoutes, '/dashboard');
    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();
    expect(screen.queryByText('SECRET DASHBOARD')).not.toBeInTheDocument();
  });

  it('PermissionGate hides content the user may not see', () => {
    wrap(<PermissionGate perm="cost.view" fallback={<p>masked</p>}><p>COST 100</p></PermissionGate>);
    expect(screen.getByText('masked')).toBeInTheDocument();
    expect(screen.queryByText('COST 100')).not.toBeInTheDocument();
  });
});
