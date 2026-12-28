import { flushSync } from 'react-dom';
import './supplier-print.css';
import ShowInsights from '../components/ui/ShowInsights';
import { tr } from '../i18n/tr';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { purchasesApi, suppliersApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import { Avatar } from '../components/ui/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import PaymentModal from '../components/suppliers/PaymentModal';
import { PaymentBadge } from '../components/purchases/StatusBadges';
import { downloadCsv } from '../utils/csv';
import { formatPKR } from '../utils/format';

const TYPES = {
  OPENING: ['Opening balance', 'badge-neutral'], PURCHASE: ['Purchase bill', 'badge-info'], PAYMENT: ['Payment', 'badge-success'],
  PURCHASE_RETURN: ['Return', 'badge-warning'], ADJUSTMENT: ['Adjustment', 'badge-warning'],
};
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const money = (n) => (n > 0 ? formatPKR(n) : '—');

// The statement table. Used on screen and (with all rows) in the print layout.
function StatementTable({ rows }) {
  return (
    <table className="w-full min-w-[680px]">
      <thead><tr><th className="th">{tr('Date')}</th><th className="th">{tr('Type')}</th><th className="th">{tr('Details')}</th><th className="th text-end">{tr('Paid (Debit)')}</th><th className="th text-end">{tr('Bought (Credit)')}</th><th className="th text-end">{tr('You owe')}</th></tr></thead>
      <tbody className="divide-y divide-line-soft">
        {rows.map((r) => {
          const [label, badge] = TYPES[r.entryType] || [r.entryType, 'badge-neutral'];
          return (
            <tr key={r.id}>
              <td className="td whitespace-nowrap text-body-sm tnum">{shortDate(r.entryDate)}</td>
              <td className="td"><span className={badge}>{tr(label)}</span></td>
              <td className="td min-w-[240px] text-body-sm">{r.description || '—'}
                {r.referenceId && <div className="statement-reference">
                  #{r.id} · {[r.purchaseNumber, r.invoiceNumber, r.method, r.paymentReference, r.note, r.createdByUsername].filter(Boolean).join(' · ')}
                </div>}
              </td>
              <td className="td whitespace-nowrap text-end text-success tnum">{money(r.debit)}</td>
              <td className="td whitespace-nowrap text-end text-danger tnum">{money(r.credit)}</td>
              <td className="td whitespace-nowrap text-end text-label-lg tnum">{r.balanceAfter < 0 ? tr('{v0} adv.', { v0: formatPKR(-r.balanceAfter) }) : formatPKR(r.balanceAfter)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Supplier statement (khata): running balance, date filter, record payment, print and CSV export. */
export default function SupplierLedger() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', type: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [pay, setPay] = useState({ open: false, purchaseId: '' });
  const [refreshKey, setRefreshKey] = useState(0);
  const [report, setReport] = useState(null);
  const [printing, setPrinting] = useState(false);
  const search = useDebounce(filters.q);

  const query = { ...filters, q: search };
  Object.keys(query).forEach((k) => query[k] === '' && delete query[k]);
  const statement = useApi(() => suppliersApi.ledger(id, { ...query, page, limit: 15 }), [id, JSON.stringify(query), page, refreshKey]);
  const bills = useApi(() => purchasesApi.list({ supplierId: id, payment: 'due', limit: 10 }), [id, refreshKey], { immediate: can('purchase.view') });

  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };

  if (statement.loading && !statement.data) return <div className="card"><LoadingState rows={6} /></div>;
  if (statement.error && !statement.data) return <div className="card"><ErrorState error={statement.error} onRetry={statement.reload} title={tr('Could not load the statement')} /></div>;
  const { supplier: s, items, meta, summary } = statement.data;

  const reportQuery = { ...query, q: filters.q.trim() || undefined };
  const exportCsv = async () => {
    try {
      const rows = await suppliersApi.exportLedger(id, reportQuery);
      if (!rows.length) return toast.info(tr('No entries found'));
      downloadCsv(rows, `ledger-${s.name.replace(/\s+/g, '-').toLowerCase()}.csv`);
    } catch (err) {
      toast.error(parseError(err).message);
    }
  };

  const print = async () => {
    setPrinting(true);
    try {
      const data = await suppliersApi.fullStatement(id, reportQuery);
      // Commit the complete report before the browser captures the print DOM.
      flushSync(() => setReport({ ...data, query: reportQuery }));
      await document.fonts?.ready;
      window.print();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setPrinting(false);
    }
  };

  const onPaid = () => { setPay({ open: false, purchaseId: '' }); setRefreshKey((k) => k + 1); };
  const owes = s.balance > 0;

  return (
    <>
      <div className="print:hidden">
        <Link to="/suppliers" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Suppliers')}</Link>
        <PageHeader title={tr('Supplier Ledger')} badges={<><span className="badge-success !rounded">{tr('Entries cannot be edited')}</span><span className="badge-info tnum">{tr(s.balance < 0 ? 'Advance' : 'Balance')}: {formatPKR(Math.abs(s.balance))}</span></>}
          subtitle={tr('Every purchase and payment with this supplier, in the order it was recorded.')}
          actions={<>
            <button className="btn-secondary" disabled={printing} onClick={print}><span className="material-symbols-outlined">print</span>{tr('Print Statement')}</button>
            {can('data.export') && <button className="btn-secondary" onClick={exportCsv}><span className="material-symbols-outlined">download</span>{tr('Export CSV')}</button>}
            {can('supplier.manage') && <button className="btn-primary" onClick={() => setPay({ open: true, purchaseId: '' })}><span className="material-symbols-outlined">add_card</span>{tr('Record Payment')}</button>}
          </>} />

        <div className="card mb-6 flex flex-wrap items-center gap-4 p-5">
          <Avatar name={s.name} size={56} muted={!s.isActive} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-headline-md">{s.name}</h2>{!s.isActive && <span className="badge-danger">{tr('Inactive')}</span>}</div>
            <p className="text-body-md text-muted">{[s.contactPerson, s.phone, s.city].filter(Boolean).join(' · ')}</p>
            {s.address && <p className="text-body-sm text-muted">{s.address}</p>}
          </div>
          {can('purchase.create') && s.isActive && <Link to={`/purchases/new?supplierId=${s.id}`} className="btn-secondary"><span className="material-symbols-outlined">add_shopping_cart</span>{tr('New Purchase')}</Link>}
        </div>

        <ShowInsights printable>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={s.balance < 0 ? tr('Advance paid to supplier') : tr('You owe this supplier')} icon="account_balance_wallet" tone={owes ? 'danger' : 'success'} value={formatPKR(Math.abs(s.balance))} helper={owes ? tr('Payable (khata)') : s.balance < 0 ? tr('Paid more than owed') : tr('All settled')} />
          <StatCard label={tr('Total purchases')} icon="shopping_cart" tone="primary" value={formatPKR(s.totalPurchased)} helper={tr('{v0} posted bill{v1}', { v0: s.billCount, v1: s.billCount === 1 ? '' : 's' })} />
          <StatCard label={tr('Total paid')} icon="check_circle" tone="success" value={formatPKR(s.totalPaid)} helper={tr('All payments made')} />
          <StatCard label={tr('Unpaid bills')} icon="pending_actions" tone="warning" value={formatPKR(s.openBillsDue)} helper={tr('{v0} bill{v1} not fully paid', { v0: s.openBills, v1: s.openBills === 1 ? '' : 's' })} />
        </div>
        </ShowInsights>

        <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
              <div><label htmlFor="from" className="label">{tr('From')}</label><input id="from" type="date" className="input !w-auto" value={filters.from} onChange={setFilter('from')} /></div>
              <div><label htmlFor="to" className="label">{tr('To')}</label><input id="to" type="date" className="input !w-auto" value={filters.to} onChange={setFilter('to')} /></div>
              <div><label htmlFor="type" className="label">{tr('Type')}</label>
                <select id="type" className="input !w-auto" value={filters.type} onChange={setFilter('type')}>
                  <option value="">{tr('All entries')}</option>{Object.entries(TYPES).map(([v, [l]]) => <option key={v} value={v}>{tr(l)}</option>)}
                </select>
              </div>
              <div className="relative min-w-[180px] flex-1">
                <label htmlFor="ledger-search" className="sr-only">{tr('Search details')}</label>
                <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
                <input id="ledger-search" className="input !ps-10" placeholder={tr('Search bill number or details…')} value={filters.q} onChange={setFilter('q')} />
              </div>
              <button className="btn-ghost" onClick={() => { setFilters({ q: '', type: '', from: '', to: '' }); setPage(1); }}>{tr('Clear')}</button>
            </div>

            {filters.from && <p className="border-b border-line bg-subtle px-4 py-2 text-body-sm text-muted">{tr('Balance brought forward before {v0}:', { v0: shortDate(filters.from) })}{' '}<strong className="text-ink">{formatPKR(summary.balanceForward)}</strong></p>}
            {items.length === 0 ? <EmptyState icon="receipt_long" title={tr('No entries found')} hint={tr('Change the dates or filters, or record a purchase or payment.')} />
              : <div className="overflow-x-auto"><StatementTable rows={items} /></div>}
            <div className="flex flex-wrap justify-between gap-2 border-t border-line bg-subtle px-4 py-3 text-label-md">
              <span>{tr('Totals for this view')}</span>
              <span className="tnum">{tr('Paid')}{' '}<strong className="text-success">{formatPKR(summary.totalDebit)}</strong>{' '}{tr('· Bought')}{' '}<strong className="text-danger">{formatPKR(summary.totalCredit)}</strong></span>
            </div>
            <Pagination meta={meta} onPage={setPage} label={tr('entries')} />
          </section>

          <section className="card p-5">
            <h2 className="text-headline-sm">{tr('Unpaid bills')}</h2>
            <p className="mb-3 text-body-sm text-muted">{tr('Bills of this supplier that still have money left to pay.')}</p>
            {!can('purchase.view') ? <p className="text-body-sm text-muted">{tr('You do not have access to purchase bills.')}</p>
              : bills.loading && !bills.data ? <LoadingState rows={2} />
              : !bills.data?.items.length ? <p className="rounded-lg bg-ok-bg p-3 text-body-sm text-ok-fg">{tr('No unpaid bills. Everything is settled.')}</p>
              : (
                <ul className="space-y-3">
                  {bills.data.items.map((b) => (
                    <li key={b.id} className="rounded-xl border border-line p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={`/purchases/${b.id}`} className="text-label-lg text-primary hover:underline">{b.purchaseNumber}</Link><PaymentBadge status={b.paymentStatus} />
                      </div>
                      <p className="text-body-sm text-muted">{shortDate(b.purchaseDate)}{b.supplierInvoiceNo ? tr(' · Inv {v0}', { v0: b.supplierInvoiceNo }) : ''}</p>
                      <div className="mt-2 flex items-end justify-between">
                        <p className="text-body-sm text-muted">{tr('Total {v0}', { v0: formatPKR(b.total) })}<br />{tr('Paid {v0}', { v0: formatPKR(b.paidAmount) })}</p>
                        <p className="text-label-lg text-danger tnum">{formatPKR(b.balanceDue)}</p>
                      </div>
                      {can('supplier.manage') && <button className="btn-secondary mt-2 !h-9 w-full" onClick={() => setPay({ open: true, purchaseId: b.id })}>{tr('Pay this bill')}</button>}
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </div>
      </div>

      {report && <div className="supplier-print hidden print:block">
        <h1 className="text-headline-md">{tr('New Auto Palace — Supplier statement')}</h1>
        <h2 className="mt-2 text-headline-sm">{report.supplier.name}</h2>
        <p>{[report.supplier.contactPerson, report.supplier.phone, report.supplier.address, report.supplier.city].filter(Boolean).join(' · ')}</p>
        <p>{tr('From')} {report.query.from || '—'} · {tr('To')} {report.query.to || '—'} · {tr(TYPES[report.query.type]?.[0] || 'All entries')} {report.query.q || ''} · {report.items.length} {tr('entries')}</p>
        <p>{tr('Opening balance')} {formatPKR(report.summary.balanceForward)} · {tr('Closing balance')} {formatPKR(report.summary.balanceAtEnd)} · {tr('Current balance')} {formatPKR(report.supplier.balance)}</p>
        <p>{tr('Total purchases')} {formatPKR(report.supplier.totalPurchased)} · {tr('Total paid')} {formatPKR(report.supplier.totalPaid)} · {tr('Unpaid bills')} {report.supplier.openBills} ({formatPKR(report.supplier.openBillsDue)})</p>
        <p className="mb-3">{tr('Printed')} {new Date().toLocaleDateString('en-GB')} · {tr('Negative balances are advances. Period balances include all entry types.')}</p>
        <StatementTable rows={report.items} />
        {!report.items.length && <p>{tr('No entries found')}</p>}
        <p className="mt-3 text-end font-bold">{tr('Totals for this view')} · {tr('Paid (Debit)')} {formatPKR(report.summary.totalDebit)} · {tr('Bought (Credit)')} {formatPKR(report.summary.totalCredit)}</p>
      </div>}

      <PaymentModal open={pay.open} supplier={s} presetPurchaseId={pay.purchaseId} onClose={() => setPay({ open: false, purchaseId: '' })} onSaved={onPaid} />
    </>
  );
}
