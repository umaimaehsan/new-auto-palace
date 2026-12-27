import { tr } from '../../i18n/tr';
const MASKED = [
  { code: 'cost.view', title: 'Buying (cost) prices', text: 'Hidden from everyone except the roles allowed below.' },
  { code: 'profit.view', title: 'Profit and reports', text: 'Only the owner can see profit unless you allow others.' },
  { code: 'owner_ledger.view', title: 'Owner account', text: 'Owner money and withdrawals stay separate from shop expenses. Owner only.' },
];

/** Live view of who actually holds each restricted permission (derived from the roles API, not hard-coded). */
export default function MaskingRules({ roles }) {
  return (
    <div className="card divide-y divide-line">
      <div className="p-4"><h2 className="text-headline-sm">{tr('Private Information')}</h2><p className="text-body-sm text-muted">{tr('Some details are private. These roles are allowed to see them:')}</p></div>
      {MASKED.map((m) => {
        const holders = roles.filter((r) => r.permissions.includes(m.code));
        return (
          <div key={m.code} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="text-label-lg">{tr(m.title)}</p><p className="text-body-sm text-muted">{tr(m.text)}</p></div>
            <div className="flex flex-wrap gap-1.5">{holders.length ? holders.map((h) => <span key={h.id} className="badge-info">{h.displayName}</span>) : <span className="badge-neutral">{tr('Nobody')}</span>}</div>
          </div>
        );
      })}
    </div>
  );
}
