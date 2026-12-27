import { tr } from '../i18n/tr';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usersApi, authApi } from '../api/services';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import { Avatar, RoleBadge, StatusBadge } from '../components/ui/Badges';
import { ErrorState, LoadingState } from '../components/ui/States';
import AuditLogPanel from '../components/AuditLogPanel';
import { formatDateTime } from '../utils/format';

/** Details / profile page. /users/:id for staff (user.view), /profile for yourself. */
export default function UserProfile({ self = false }) {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(() => (self ? authApi.me() : usersApi.get(id)), [id, self]);

  if (loading && !data) return <div className="card"><LoadingState rows={5} /></div>;
  if (error && !data) return <div className="card"><ErrorState error={error} onRetry={reload} title={tr('Could not load profile')} /></div>;

  const u = data;
  const status = u.status || 'active';
  const rows = [
    ['Username', `@${u.username}`], ['Employee code', u.employeeCode], ['Mobile', u.phone], ['Email', u.email],
    ['Counter', u.assignedWorkstation], ['Last login', formatDateTime(u.lastLoginAt)], ['Account created', formatDateTime(u.createdAt)],
  ];
  return (
    <>
      <PageHeader title={self ? tr('My Profile') : tr('Staff Profile')}
        actions={<>
          {!self && <button className="btn-secondary" onClick={() => navigate('/users')}><span className="material-symbols-outlined rtl:rotate-180">arrow_back</span>{tr('Back to users')}</button>}
          {self && <Link to="/change-password" className="btn-secondary"><span className="material-symbols-outlined">key</span>{tr('Change password')}</Link>}
        </>} />
      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="card self-start p-6">
          <div className="flex items-center gap-4">
            <Avatar name={u.fullName} size={64} />
            <div className="min-w-0"><h2 className="truncate text-headline-md">{u.fullName}</h2><div className="mt-1 flex flex-wrap gap-2"><RoleBadge role={u.role} />{!self && <StatusBadge status={status} />}</div></div>
          </div>
          <dl className="mt-6 divide-y divide-line-soft">
            {rows.map(([k, v]) => (<div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-body-sm text-muted">{k}</dt><dd className="text-end text-body-md text-ink">{v || '—'}</dd></div>))}
          </dl>
        </div>
        <div>
          <h2 className="mb-3 text-headline-sm">{tr('Recent activity')}</h2>
          {can('audit.view') ? <AuditLogPanel userId={u.id} compact /> : <div className="card p-6 text-body-md text-muted">{tr('Activity history is visible to the store owner only.')}</div>}
        </div>
      </div>
    </>
  );
}
