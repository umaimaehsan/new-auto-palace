import { tr } from '../i18n/tr';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { purchasesApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import FormField from '../components/ui/FormField';
import { ErrorState, LoadingState } from '../components/ui/States';
import PaymentModal from '../components/suppliers/PaymentModal';
import { PaymentBadge, PurchaseStatusBadge } from '../components/purchases/StatusBadges';
import { formatDateTime, formatPKR } from '../utils/format';
import { methodLabel } from '../utils/purchase';

const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** One purchase bill: items, totals, payments, and the actions allowed for its status. */
export default function PurchaseDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const toast = useToast();
  const { data: p, loading, error, reload } = useApi(() => purchasesApi.get(id), [id]);
  const [dialog, setDialog] = useState(null); // 'post' | 'delete' | 'cancel' | 'pay'
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading && !p) return <div className="card"><LoadingState rows={6} /></div>;
  if (error && !p) return <div className="card"><ErrorState error={error} onRetry={reload} title={tr('Could not load purchase')} /></div>;

  // Runs an action, shows a toast and reloads the bill
  const act = async (fn, okMessage, after) => {
    setBusy(true);
    try {
      await fn();
      toast.success(okMessage);
      setDialog(null);
      if (after) after(); else reload();
    } catch (err) {
      toast.error(parseError(err).message);
      setDialog(null);
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    if (reason.trim().length < 5) { setReasonError(tr('Write a reason of at least 5 characters.')); return; }
    act(() => purchasesApi.cancel(id, reason.trim()), `${p.purchaseNumber} cancelled. Stock and ledger reversed.`);
  };

  const draft = p.status === 'draft';
  const posted = p.status === 'posted';

  return (
    <>
      <Link to="/purchases" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline print:hidden"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Purchases')}</Link>
      <PageHeader title={p.purchaseNumber} badges={<><PurchaseStatusBadge status={p.status} /><PaymentBadge status={p.paymentStatus} /></>}
        subtitle={`${p.supplier.name} · ${shortDate(p.purchaseDate)}${p.supplierInvoiceNo ? tr(' · Supplier invoice {v0}', { v0: p.supplierInvoiceNo }) : ''}`}
        actions={<div className="flex flex-wrap items-center gap-2 print:hidden">
          <button className="btn-secondary" onClick={() => window.print()}><span className="material-symbols-outlined">print</span>{tr('Print')}</button>
          {draft && can('purchase.create') && <Link to={`/purchases/${p.id}/edit`} className="btn-secondary"><span className="material-symbols-outlined">edit</span>{tr('Edit')}</Link>}
          {draft && can('purchase.create') && <button className="btn-secondary text-danger" onClick={() => setDialog('delete')}><span className="material-symbols-outlined">delete</span>{tr('Delete draft')}</button>}
          {draft && can('purchase.create') && <button className="btn-primary" onClick={() => setDialog('post')}><span className="material-symbols-outlined">inventory</span>{tr('Post purchase')}</button>}
          {posted && p.balanceDue > 0 && can('supplier.manage') && <button className="btn-primary" onClick={() => setDialog('pay')}><span className="material-symbols-outlined">payments</span>{tr('Record payment')}</button>}
          {posted && can('purchase.cancel') && <button className="btn-secondary text-danger" onClick={() => { setReason(''); setReasonError(''); setDialog('cancel'); }}><span className="material-symbols-outlined">cancel</span>{tr('Cancel purchase')}</button>}
        </div>} />

      {p.status === 'cancelled' && (
        <div role="status" className="mb-4 rounded-lg border border-bad-line bg-bad-bg p-4 text-body-md text-bad-fg">
          <p className="font-semibold">{tr('This purchase was cancelled')}{p.cancelledAt ? tr(' on {v0}', { v0: formatDateTime(p.cancelledAt) }) : ''}{p.cancelledByUsername ? tr(' by {v0}', { v0: p.cancelledByUsername }) : ''}.</p>
          <p>{tr('Reason: {v0}', { v0: p.cancelReason })}</p>
          <p className="mt-1 text-body-sm">{tr('Stock was taken out again and the supplier ledger was reversed. Money already paid stays with the supplier as an advance.')}</p>
        </div>
      )}
      {draft && <div role="status" className="mb-4 rounded-lg border border-warn-line bg-warn-bg p-4 text-body-md text-warn-fg">{tr('This bill is a draft. Stock and the supplier balance will change only when you post it.')}</div>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <h2 className="border-b border-line p-4 text-headline-sm">{tr('Items')}</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead><tr><th className="th">{tr('Part')}</th><th className="th text-end">{tr('Quantity')}</th><th className="th text-end">{tr('Unit cost')}</th><th className="th text-end">{tr('Line total')}</th></tr></thead>
                <tbody className="divide-y divide-line-soft">
                  {p.items.map((i) => (
                    <tr key={i.id}>
                      <td className="td"><Link to={`/inventory/${i.productId}`} className="text-label-lg hover:underline">{i.productName}</Link><p className="font-mono text-body-sm text-muted">{i.productSku}</p></td>
                      <td className="td text-end tnum">{i.quantity} {i.unit}</td>
                      <td className="td text-end tnum">{formatPKR(i.unitCost)}</td>
                      <td className="td text-end text-label-lg tnum">{formatPKR(i.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card overflow-hidden">
            <h2 className="border-b border-line p-4 text-headline-sm">{tr('Payments on this bill')}</h2>
            {p.payments.length === 0 ? <p className="p-6 text-body-md text-muted">{draft ? tr('Payments can be recorded after the bill is posted.') : tr('No payment made yet. The full amount is on credit.')}</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px]">
                  <thead><tr><th className="th">{tr('Date')}</th><th className="th">{tr('Method')}</th><th className="th">{tr('Details')}</th><th className="th text-end">{tr('Amount')}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">
                    {p.payments.map((x) => (
                      <tr key={x.id}><td className="td tnum">{shortDate(x.paymentDate)}</td><td className="td">{methodLabel(x.method)}</td><td className="td text-body-sm text-muted">{[x.reference, x.note].filter(Boolean).join(' · ') || '—'}</td><td className="td text-end text-label-lg text-success tnum">{formatPKR(x.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 text-headline-sm">{tr('Bill total')}</h2>
            <dl className="space-y-2 text-body-md">
              <div className="flex justify-between"><dt className="text-muted">{tr('Items total')}</dt><dd className="tnum">{formatPKR(p.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{tr('Discount')}</dt><dd className="tnum">− {formatPKR(p.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{tr('Freight / extra')}</dt><dd className="tnum">+ {formatPKR(p.freight)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-headline-sm"><dt>{tr('Total')}</dt><dd className="tnum">{formatPKR(p.total)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{draft ? tr('To be paid at posting') : tr('Paid so far')}</dt><dd className="text-success tnum">{formatPKR(p.paidAmount)}</dd></div>
              {posted && <div className="flex justify-between rounded-lg bg-subtle p-3"><dt className="text-label-lg">{tr('Still to pay')}</dt><dd className={`text-label-lg tnum ${p.balanceDue > 0 ? 'text-danger' : ''}`}>{formatPKR(p.balanceDue)}</dd></div>}
            </dl>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 text-headline-sm">{tr('Supplier')}</h2>
            <p className="text-label-lg">{p.supplier.name}</p>
            <p className="text-body-sm text-muted">{p.supplier.phone}{p.supplier.city ? ` · ${p.supplier.city}` : ''}</p>
            {can('supplier_ledger.view') && <Link to={`/suppliers/${p.supplierId}/ledger`} className="mt-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px]">receipt_long</span>{tr('Open supplier ledger')}</Link>}
            <dl className="mt-4 space-y-1 border-t border-line pt-3 text-body-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">{tr('Entered by')}</dt><dd>{p.createdByUsername || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{tr('Created')}</dt><dd>{formatDateTime(p.createdAt)}</dd></div>
              {p.postedAt && <div className="flex justify-between gap-3"><dt className="text-muted">{tr('Posted')}</dt><dd>{formatDateTime(p.postedAt)}</dd></div>}
            </dl>
            {p.notes && <p className="mt-3 rounded-lg bg-subtle p-3 text-body-sm">{p.notes}</p>}
          </section>
        </div>
      </div>

      <ConfirmDialog open={dialog === 'post'} busy={busy} title={tr('Post this purchase?')}
        message={tr('Stock will go up and {v0} will be added to what you owe {v1}. A posted bill cannot be edited — it can only be cancelled.', { v0: formatPKR(Math.max(p.total - p.paidAmount, 0)), v1: p.supplier.name })}
        confirmLabel={tr('Post purchase')} onConfirm={() => act(() => purchasesApi.post(id), `${p.purchaseNumber} posted. Stock updated.`)} onCancel={() => setDialog(null)} />
      <ConfirmDialog open={dialog === 'delete'} busy={busy} danger title={tr('Delete this draft?')} message={tr('{v0} will be removed. Nothing else is affected because it was never posted.', { v0: p.purchaseNumber })}
        confirmLabel={tr('Delete draft')} onConfirm={() => act(() => purchasesApi.remove(id), 'Draft deleted.', () => navigate('/purchases'))} onCancel={() => setDialog(null)} />
      <Modal open={dialog === 'cancel'} onClose={busy ? undefined : () => setDialog(null)} title={tr('Cancel {v0}?', { v0: p.purchaseNumber })}
        footer={<><button className="btn-secondary" onClick={() => setDialog(null)} disabled={busy}>{tr('Keep purchase')}</button><button className="btn-danger" onClick={cancel} disabled={busy}>{busy ? tr('Working…') : tr('Cancel purchase')}</button></>}>
        <p className="mb-4 text-body-md text-ink-2">{tr('The received stock will be taken out again and the supplier ledger reversed. This only works if the parts are still on your shelf. Money already paid stays with the supplier as an advance.')}</p>
        <FormField label={tr('Reason for cancelling')} required error={reasonError}>
          {(f) => <textarea {...f} rows={3} className={`input !h-auto py-2 ${reasonError ? 'input-error' : ''}`} value={reason} onChange={(e) => { setReason(e.target.value); setReasonError(''); }} placeholder={tr('e.g. Wrong parts delivered')} />}
        </FormField>
      </Modal>
      <PaymentModal open={dialog === 'pay'} supplier={{ id: p.supplierId, name: p.supplier.name }} presetPurchaseId={p.id} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); reload(); }} />
    </>
  );
}
