import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi, rolesApi, usersApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import FormField from '../components/ui/FormField';
import { Avatar, RoleBadge, StatusBadge } from '../components/ui/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import UserForm from '../components/users/UserForm';
import PermissionMatrix from '../components/users/PermissionMatrix';
import MaskingRules from '../components/users/MaskingRules';
import AuditLogPanel from '../components/AuditLogPanel';
import { PASSWORD_HINT, PASSWORD_RULE, generatePassword, timeAgo } from '../utils/format';

const TABS = [
  { key: 'users', label: 'Staff List', icon: 'group' },
  { key: 'matrix', label: 'Who Can Do What', icon: 'grid_on', perm: 'user.view' },
  { key: 'logs', label: 'Login & Activity History', icon: 'history', perm: 'audit.view' },
  { key: 'masking', label: 'Private Information', icon: 'visibility_off' },
];

export default function UsersPermissions() {
  const { can, user: me } = useAuth();
  const { t } = useLanguage();
  const toast = useToast();
  const [tab, setTab] = useState('users');
  const [filters, setFilters] = useState({ q: '', roleId: '', status: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null); // { type, user }
  const [reset, setReset] = useState(null);
  const [busy, setBusy] = useState(false);
  const canManage = can('user.manage');
  const q = useDebounce(filters.q);

  const stats = useApi(() => usersApi.stats(), []);
  const roles = useApi(() => rolesApi.list(), []);
  const catalogue = useApi(() => rolesApi.permissions(), []);
  const wss = useApi(() => authApi.workstations(), []);
  const params = { q: q || undefined, roleId: filters.roleId || undefined, status: filters.status || undefined, page, limit: 10 };
  const list = useApi(() => usersApi.list(params), [q, filters.roleId, filters.status, page]);

  const refresh = () => { list.reload(); stats.reload(); roles.reload(); };
  const setF = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };

  const runConfirm = async () => {
    setBusy(true);
    try {
      const { type, user } = confirm;
      if (type === 'delete') await usersApi.remove(user.id);
      else await usersApi.setStatus(user.id, type === 'disable' ? 'disabled' : 'active');
      toast.success(type === 'delete' ? tr('{v0} archived.', { v0: user.fullName }) : `${user.fullName} ${type === 'disable' ? 'disabled' : 'enabled'}.`);
      setConfirm(null); refresh();
    } catch (e) { toast.error(parseError(e).message); setConfirm(null); } finally { setBusy(false); }
  };

  const roleList = roles.data || [];
  return (
    <>
      <PageHeader
        title={t('users.title')}
        
        subtitle={tr('Add your staff, give them a role and choose what each role can do. Every change is saved in the activity history.')}
        actions={canManage && <button className="btn-primary" onClick={() => { setEditing(null); setTab('users'); document.getElementById('user-form')?.scrollIntoView({ behavior: 'smooth' }); }}><span className="material-symbols-outlined">add</span>{t('users.addNew')}</button>}
      />

      <ShowInsights>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('All staff')} icon="group" tone="primary" loading={stats.loading && !stats.data} value={stats.data?.total} helper={tr('In {v0} roles', { v0: stats.data?.roles ?? '–' })} />
        <StatCard label={tr('Working staff')} icon="check_circle" tone="success" loading={stats.loading && !stats.data} value={stats.data?.active} helper={tr('Can log in now')} />
        <StatCard label={tr('Stopped')} icon="person_off" tone="danger" loading={stats.loading && !stats.data} value={stats.data?.disabled} helper={tr('Cannot log in')} />
        <StatCard label={tr('Roles')} icon="shield_person" tone="warning" loading={stats.loading && !stats.data} value={stats.data?.roles} helper={tr('Owner · Manager · Cashier · Inventory')} />
      </div>
      </ShowInsights>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <div role="tablist" aria-label={tr('Users sections')} className="flex flex-wrap gap-1 rounded-lg bg-info-bg p-1">
            {TABS.filter((x) => !x.perm || can(x.perm)).map((x) => (
              <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
                className={`flex items-center gap-2 rounded px-3 py-2 text-label-md transition ${tab === x.key ? 'bg-panel text-primary-container shadow-card' : 'text-muted hover:text-ink'}`}>
                <span className="material-symbols-outlined text-[18px]">{x.icon}</span>{tr(x.label)}
              </button>
            ))}
          </div>

          {tab === 'users' && (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap gap-3 border-b border-line p-4">
                <div className="relative min-w-[200px] flex-1">
                  <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
                  <input aria-label={tr('Search users')} className="input !ps-10" placeholder={tr('Search name, username, phone…')} value={filters.q} onChange={setF('q')} />
                </div>
                <select aria-label={tr('Filter by role')} className="input !w-auto" value={filters.roleId} onChange={setF('roleId')}>
                  <option value="">{tr('Role: All')}</option>{roleList.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                </select>
                <select aria-label={tr('Filter by status')} className="input !w-auto" value={filters.status} onChange={setF('status')}>
                  <option value="">{tr('Status: All')}</option><option value="active">{tr('Active')}</option><option value="disabled">{tr('Stopped')}</option><option value="archived">{tr('Removed')}</option>
                </select>
              </div>
              {list.loading && !list.data ? <LoadingState rows={6} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data.items.length === 0 ? (
                <EmptyState icon="group_off" title={tr('No users match')} hint={tr('Adjust the search or filters.')} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead><tr><th className="th">{tr('Staff member')}</th><th className="th">{tr('Username & phone')}</th><th className="th">{tr('Role')}</th><th className="th">{tr('Status')}</th><th className="th hidden 2xl:table-cell">{tr('Last login')}</th><th className="th text-end">{tr('Actions')}</th></tr></thead>
                    <tbody className="divide-y divide-line-soft">
                      {list.data.items.map((u) => {
                        const inactive = u.status !== 'active';
                        return (
                          <tr key={u.id} className="hover:bg-subtle">
                            <td className="td"><Link to={`/users/${u.id}`} className="flex items-center gap-3 hover:underline"><Avatar name={u.fullName} muted={inactive} /><span><span className="block text-label-lg text-ink">{u.fullName}</span><span className="block text-body-sm text-muted">{u.employeeCode || '—'}</span></span></Link></td>
                            <td className="td"><p className="font-mono text-body-sm text-primary-container">@{u.username}</p><p className="text-body-sm text-muted tnum">{u.phone || '—'}</p>{canManage && <p className="break-all text-body-sm text-muted">{u.email || tr('No recovery email')}</p>}</td>
                            <td className="td"><RoleBadge role={u.role} /></td>
                            <td className="td"><StatusBadge status={u.status} /></td>
                            <td className="td hidden text-body-sm text-muted 2xl:table-cell">{timeAgo(u.lastLoginAt)}</td>
                            <td className="td">
                              <div className="flex justify-end gap-1">
                                <Link to={`/users/${u.id}`} className="btn-ghost !h-8 !px-2" aria-label={tr('View {v0}', { v0: u.fullName })} title={tr('View profile')}><span className="material-symbols-outlined">visibility</span></Link>
                                {canManage && u.status !== 'archived' && (
                                  <>
                                    <button className="btn-ghost !h-8 !px-2" aria-label={tr('Edit {v0}', { v0: u.fullName })} title={tr('Edit')} onClick={() => { setEditing(u); document.getElementById('user-form')?.scrollIntoView({ behavior: 'smooth' }); }}><span className="material-symbols-outlined">edit</span></button>
                                    <button className="btn-ghost !h-8 !px-2" aria-label={tr('Reset password for {v0}', { v0: u.fullName })} title={tr('Reset password')} onClick={() => setReset(u)}><span className="material-symbols-outlined">key</span></button>
                                    {u.id !== me.id && (
                                      <>
                                        <button className="btn-ghost !h-8 !px-2" aria-label={u.status === 'active' ? tr('Disable {v0}', { v0: u.fullName }) : tr('Enable {v0}', { v0: u.fullName })} title={u.status === 'active' ? tr('Disable') : tr('Enable')} onClick={() => setConfirm({ type: u.status === 'active' ? 'disable' : 'enable', user: u })}><span className="material-symbols-outlined">{u.status === 'active' ? 'person_off' : 'person'}</span></button>
                                        <button className="btn-ghost !h-8 !px-2 text-danger" aria-label={tr('Archive {v0}', { v0: u.fullName })} title={tr('Archive')} onClick={() => setConfirm({ type: 'delete', user: u })}><span className="material-symbols-outlined">delete</span></button>
                                      </>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination meta={list.data?.meta} onPage={setPage} label={tr('employees')} />
            </div>
          )}

          {tab === 'matrix' && (roles.loading && !roles.data ? <div className="card"><LoadingState rows={8} /></div> : roles.error ? <div className="card"><ErrorState error={roles.error} onRetry={roles.reload} /></div> : catalogue.data && <PermissionMatrix roles={roleList} catalogue={catalogue.data} onChanged={roles.reload} />)}
          {tab === 'logs' && <AuditLogPanel />}
          {tab === 'masking' && <MaskingRules roles={roleList} />}
        </div>

        <aside id="user-form" className="space-y-4">
          {canManage ? (
            roleList.length > 0 && <UserForm user={editing} roles={roleList} workstations={wss.data || []} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
          ) : (
            <div className="card p-5 text-body-md text-muted"><span className="material-symbols-outlined mb-2 block text-warning">lock</span>{tr('You can view staff accounts, but only the owner can create or change them.')}</div>
          )}
          
        </aside>
      </div>

      <ConfirmDialog open={!!confirm} busy={busy} danger={confirm?.type !== 'enable'}
        title={confirm?.type === 'delete' ? tr('Remove staff?') : confirm?.type === 'disable' ? tr('Stop this staff account?') : tr('Allow this staff to log in?')}
        message={confirm?.type === 'delete' ? tr('{v0} will be removed from the list and logged out. Their past work stays saved.', { v0: confirm?.user.fullName }) : confirm?.type === 'disable' ? tr('{v0} will be logged out now and cannot log in until you allow it again.', { v0: confirm?.user.fullName }) : tr('{v0} can log in again.', { v0: confirm?.user.fullName })}
        confirmLabel={confirm?.type === 'delete' ? tr('Archive') : confirm?.type === 'disable' ? tr('Disable') : tr('Enable')}
        onConfirm={runConfirm} onCancel={() => setConfirm(null)} />
      <ResetPasswordModal user={reset} onClose={() => setReset(null)} />
    </>
  );
}

function ResetPasswordModal({ user, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [must, setMust] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setPw(''); setError(''); onClose(); };
  const submit = async () => {
    if (!PASSWORD_RULE.test(pw)) { setError(tr(PASSWORD_HINT)); return; }
    setBusy(true);
    try { await usersApi.resetPassword(user.id, { password: pw, mustChangePassword: must }); toast.success(tr('Password reset for {v0}.', { v0: user.fullName })); close(); }
    catch (e) { setError(parseError(e).message); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!user} title={tr('Reset password — {v0}', { v0: user?.fullName })} onClose={close} size="sm"
      footer={<><button className="btn-secondary" onClick={close}>{tr('Cancel')}</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? tr('Saving…') : tr('Reset password')}</button></>}>
      <FormField label={tr('New temporary password')} error={error} hint={!error ? tr('They will be logged out everywhere.') : undefined}
        trailing={<button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => { setPw(generatePassword()); setError(''); }}>{tr('Auto-generate')}</button>}>
        {(p) => <input {...p} className="input font-mono" value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} autoComplete="off" />}
      </FormField>
      <label className="mt-4 flex items-center gap-2 text-body-md"><input type="checkbox" className="h-4 w-4 accent-primary-container" checked={must} onChange={(e) => setMust(e.target.checked)} />{tr('Force change on next login')}</label>
    </Modal>
  );
}
