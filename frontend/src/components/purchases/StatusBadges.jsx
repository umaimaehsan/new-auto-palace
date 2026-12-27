import { tr } from '../../i18n/tr';
// Bill status (draft / posted / cancelled) and payment status (unpaid / partial / paid)
export function PurchaseStatusBadge({ status }) {
  if (status === 'draft') return <span className="badge-warning">{tr('Draft')}</span>;
  if (status === 'posted') return <span className="badge-success">{tr('Posted')}</span>;
  if (status === 'cancelled') return <span className="badge-danger">{tr('Cancelled')}</span>;
  return <span className="badge-neutral">{status}</span>;
}

export function PaymentBadge({ status }) {
  if (status === 'paid') return <span className="badge-success">{tr('Paid')}</span>;
  if (status === 'partial') return <span className="badge-warning">{tr('Partial')}</span>;
  if (status === 'unpaid') return <span className="badge-danger">{tr('Unpaid')}</span>;
  return null;
}
