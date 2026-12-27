import { useAuth } from '../../context/AuthContext';

/** Hides UI the user may not use. NOTE: this is cosmetic - the API enforces the real permission. */
export default function PermissionGate({ perm, any, children, fallback = null }) {
  const { can, canAny } = useAuth();
  const ok = perm ? can(perm) : any ? canAny(any) : true;
  return ok ? children : fallback;
}
