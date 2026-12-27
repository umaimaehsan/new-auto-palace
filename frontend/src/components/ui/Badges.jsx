import { tr } from '../../i18n/tr';
import { initials } from '../../utils/format';

const ROLE_STYLE = {
  owner: 'badge-info',
  manager: 'badge-warning',
  cashier: 'badge-success',
  inventory: 'badge-neutral',
};

export function RoleBadge({ role }) {
  if (!role) return null;
  return <span className={ROLE_STYLE[role.name] || 'badge-neutral'}>{role.displayName}</span>;
}

export function StatusBadge({ status }) {
  if (status === 'active') return <span className="badge-success"><span className="h-1.5 w-1.5 rounded-full bg-success" />{tr('Active')}</span>;
  if (status === 'disabled') return <span className="badge-danger">{tr('Stopped')}</span>;
  if (status === 'archived') return <span className="badge-neutral">{tr('Removed')}</span>;
  return <span className="badge-neutral">{status}</span>;
}

export function OutcomeBadge({ outcome }) {
  if (outcome === 'success') return <span className="badge-success">{tr('Success')}</span>;
  if (outcome === 'denied') return <span className="badge-danger">{tr('Denied')}</span>;
  return <span className="badge-warning">{tr('Failed')}</span>;
}

const AVATAR_TONES = ['bg-[#1F5EFF] text-white', 'bg-[#0EA5E9] text-white', 'bg-[#10B981] text-white', 'bg-[#8B5CF6] text-white', 'bg-[#F59E0B] text-white'];
export function Avatar({ name, size = 32, muted = false }) {
  const tone = muted ? 'bg-line-soft text-muted' : AVATAR_TONES[(name?.charCodeAt(0) || 0) % AVATAR_TONES.length];
  return (
    <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${tone}`}>
      {initials(name)}
    </span>
  );
}
