import { tr } from '../../i18n/tr';

export default function JazzCashAccount() {
  const title = import.meta.env.VITE_JAZZCASH_ACCOUNT_TITLE?.trim() || 'Shahzain Nadeem';
  const number = import.meta.env.VITE_JAZZCASH_MOBILE_NUMBER?.trim() || '03275279370';
  return <div className="rounded-lg border border-line bg-panel p-3 text-body-sm">
    <p><span className="text-muted">{tr('Account title:')}</span> <strong><bdi>{title}</bdi></strong></p>
    <p className="mt-1"><span className="text-muted">{tr('JazzCash number:')}</span> <strong dir="ltr">{number}</strong></p>
  </div>;
}
