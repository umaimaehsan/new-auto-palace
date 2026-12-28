import { tr } from '../i18n/tr';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingState } from './ui/States';
import Forbidden from '../pages/Forbidden';

/**
 * <ProtectedRoute />                 -> must be signed in
 * <ProtectedRoute perm="audit.view"/> -> must also hold the permission (UX only; the API re-checks)
 */
export default function ProtectedRoute({ perm, anyPerms = [] }) {
  const { isAuthenticated, loading, user, can } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-10"><LoadingState label={tr('Restoring your session…')} /></div>;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  if (perm && !can(perm)) return <Forbidden />;
  if (anyPerms.length && !anyPerms.some((code) => can(code))) return <Forbidden />;
  return <Outlet />;
}
