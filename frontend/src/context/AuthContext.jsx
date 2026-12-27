import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/services';
import { tokenStore } from '../api/client';
import { disablePush } from '../utils/push';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const clearSession = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  // Restore the session on page load.
  useEffect(() => {
    if (!tokenStore.get()) return;
    authApi.me().then(setUser).catch(clearSession).finally(() => setLoading(false));
  }, [clearSession]);

  // Interceptor events: token rejected by the server / temp password still active.
  useEffect(() => {
    const expired = () => clearSession();
    const mustChange = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener('auth:expired', expired);
    window.addEventListener('auth:must-change-password', mustChange);
    return () => {
      window.removeEventListener('auth:expired', expired);
      window.removeEventListener('auth:must-change-password', mustChange);
    };
  }, [clearSession]);

  const login = useCallback(async ({ identifier, password, workstation, remember }) => {
    const res = await authApi.login({ identifier, password, workstation: workstation || undefined });
    tokenStore.set(res.accessToken, remember);
    tokenStore.setWorkstation(res.workstation, remember);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    // Stop this device's notifications first, while the token still works. Never block signing out.
    await Promise.race([disablePush(), new Promise((done) => setTimeout(done, 3000))]).catch(() => {});
    try {
      await authApi.logout(); // server-side invalidation + audit entry
    } catch {
      /* already expired - nothing to invalidate */
    }
    clearSession();
  }, [clearSession]);

  /** After a password change the server issues a fresh token (old ones are void). */
  const applyNewToken = useCallback(async (accessToken) => {
    const remember = !!localStorage.getItem('nap.token');
    tokenStore.set(accessToken, remember);
    setUser(await authApi.me());
  }, []);

  const can = useCallback((perm) => !!user?.permissions?.includes(perm), [user]);
  const canAny = useCallback((perms) => perms.some((p) => user?.permissions?.includes(p)), [user]);

  const value = useMemo(
    () => ({ user, loading, isAuthenticated: !!user, login, logout, can, canAny, applyNewToken }),
    [user, loading, login, logout, can, canAny, applyNewToken],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
