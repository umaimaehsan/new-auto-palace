import { tr } from '../../i18n/tr';

import { useEffect, useMemo, useState } from 'react';
import { rolesApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

/** Roles as columns, permissions as rows. Owner column is locked; "Restricted" module is highlighted red. */
export default function PermissionMatrix({ roles, catalogue, onChanged }) {
  const { can, user } = useAuth();
  const toast = useToast();

  // Match backend security: only Owner with role.manage can edit permissions.
  const editable = user?.roleName === 'owner' && can('role.manage');

  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    setDraft(
      Object.fromEntries(
        roles.map((r) => [r.id, new Set(r.permissions)])
      )
    );
  }, [roles]);

  const groups = useMemo(() => {
    const m = new Map();

    catalogue.forEach((p) => {
      if (!m.has(p.module)) m.set(p.module, []);
      m.get(p.module).push(p);
    });

    return [...m.entries()];
  }, [catalogue]);

  const dirty = (role) => {
    const a = draft[role.id];

    if (!a) return false;

    return (
      a.size !== role.permissions.length ||
      role.permissions.some((c) => !a.has(c))
    );
  };

  const toggle = (role, code) => {
    setDraft((d) => {
      const s = new Set(d[role.id]);

      if (s.has(code)) {
        s.delete(code);
      } else {
        s.add(code);
      }

      return { ...d, [role.id]: s };
    });
  };

  const save = async (role) => {
    if (!editable || role.name === 'owner') return;

    setSaving(role.id);

    try {
      const res = await rolesApi.updatePermissions(
        role.id,
        [...draft[role.id]]
      );

      toast.success(
        tr('{v0}: {v1} granted, {v2} revoked.', { v0: role.displayName, v1: res.added.length, v2: res.removed.length })
      );

      onChanged();
    } catch (e) {
      toast.error(parseError(e).message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line p-4">
        <div>
          <h2 className="text-headline-sm">{tr('Who can do what')}</h2>

          <p className="text-body-sm text-muted">
            {editable
              ? tr('Tick the boxes to choose what each role is allowed to do.')
              : tr('You can view role permissions, but only the Owner can change them.')}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px]">
          <thead>
            <tr>
              <th className="th w-full">{tr('What they can do')}</th>

              {roles.map((r) => (
                <th key={r.id} className="th text-center normal-case">
                  <span className="block text-ink">
                    {r.displayName}
                  </span>

                  <span className="block font-normal text-muted">
                    {tr('{v0} user', { v0: r.userCount })}{r.userCount === 1 ? '' : 's'}
                  </span>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {groups.map(([module, perms]) => {
              const restricted = module.startsWith('Restricted');

              return [
                <tr key={module}>
                  <td
                    colSpan={roles.length + 1}
                    className={`px-4 py-2 text-label-md ${
                      restricted
                        ? 'bg-bad-bg text-bad-fg'
                        : 'bg-info-bg text-info-fg'
                    }`}
                  >
                    {restricted && (
                      <span className="material-symbols-outlined me-1 align-middle text-[16px]">
                        gpp_maybe
                      </span>
                    )}

                    {module}

                    {restricted && tr(' — private, owner only by default')}
                  </td>
                </tr>,

                ...perms.map((p) => (
                  <tr
                    key={p.code}
                    className={`border-b border-line-soft ${
                      restricted ? 'bg-bad-bg/40' : ''
                    }`}
                  >
                    <td className="td">
                      <p className="text-label-lg text-ink">
                        {tr(p.label)}
                      </p>

                      <p className="text-body-sm text-muted">
                        {p.description}
                      </p>
                    </td>

                    {roles.map((r) => {
                      const checked =
                        draft[r.id]?.has(p.code) ?? false;

                      const locked =
                        r.name === 'owner' || !editable;

                      return (
                        <td key={r.id} className="td text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggle(r, p.code)}
                            aria-label={`${r.displayName}: ${tr(p.label)}`}
                            className="h-4 w-4 accent-primary-container disabled:opacity-50"
                          />
                        </td>
                      );
                    })}
                  </tr>
                )),
              ];
            })}
          </tbody>

          {editable && (
            <tfoot>
              <tr>
                <td className="td text-body-sm text-muted">
                  {tr('Owner always keeps every permission.')}
                </td>

                {roles.map((r) => (
                  <td key={r.id} className="td text-center">
                    {r.name !== 'owner' && (
                      <button
                        className="btn-primary !h-8 !px-3 text-label-md"
                        disabled={!dirty(r) || saving === r.id}
                        onClick={() => save(r)}
                      >
                        {saving === r.id ? '…' : tr('Save')}
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
