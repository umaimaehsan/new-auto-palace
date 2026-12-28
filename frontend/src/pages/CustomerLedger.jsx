import { CreditFuel } from '../components/ui/FuelGauge';
import ShowInsights from '../components/ui/ShowInsights';
import { tr } from '../i18n/tr';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { customersApi } from '../api/services';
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
import ReceivePaymentModal from '../components/customers/ReceivePaymentModal';
import { downloadCsv } from '../utils/csv';
import { formatPKR } from '../utils/format';
import { TYPE_BADGE, TYPE_LABEL, creditUsage, formatPhone } from '../utils/customer';

const TYPES = { OPENING: ['Opening balance', 'badge-neutral'], SALE: ['Sale', 'badge-info'], PAYMENT: ['Payment', 'badge-success'], ADJUSTMENT: ['Adjustment', 'badge-warning'] };
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const money = (n) => (n > 0 ? formatPKR(n) : '—');

/** Customer statement (khata): running balance, date filter, receive payment and CSV export. */
export default function CustomerLedger() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', type: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [paying, setPaying] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const search = useDebounce(filters.q);

  const query = { ...filters, q: search };
  Object.keys(query).forEach((k) => query[k] === '' && delete query[k]);
  const statement = useApi(() => customersApi.ledger(id, { ...query, page, limit: 15 }), [id, JSON.stringify(query), page, refreshKey]);
  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };

  if (statement.loading && !statement.data) return <div className="card"><LoadingState rows={6} /></div>;
  if (statement.error && !statement.data) return <div className="card"><ErrorState error={statement.error} onRetry={statement.reload} title={tr('Could not load the statement')} /></div>;
  const { customer: c, items, meta, summary } = statement.data;
  const usage = creditUsage(c.balance, c.creditLimit);

  const exportCsv = async () => {
    try {
      const rows = await customersApi.exportLedger(id, { ...query, q: filters.q.trim() || undefined });
      if (!rows.length) return toast.info(tr('No entries found'));
      downloadCsv(rows.map(row => ({ customer: c.name, code: c.code, ...row })), `ledger-${c.code.toLowerCase()}.csv`);
    } catch (err) {
      toast.error(parseError(err).message);
    }
  };

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Customers')}</Link>
      <PageHeader title={tr('Customer Ledger')} badges={<><span className="badge-success !rounded">{tr('Entries cannot be edited')}</span><span className="badge-info tnum">{tr(c.balance < 0 ? 'Advance' : 'Balance')}: {formatPKR(Math.abs(c.balance))}</span></>}
        subtitle={tr('Every sale and payment with this customer, in the order it was recorded.')}
        actions={<>
          {can('data.export') && <button className="btn-secondary" onClick={exportCsv}><span className="material-symbols-outlined">download</span>{tr('Export CSV')}</button>}
          {can('payment.receive') && c.balance > 0 && <button className="btn-primary" onClick={() => setPaying(true)}><span className="material-symbols-outlined">payments</span>{tr('Receive Payment')}</button>}
        </>} />

      <div className="card mb-6 flex flex-wrap items-center gap-4 p-5">
        <Avatar name={c.name} size={56} muted={!c.isActive} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-headline-md">{c.name}</h2><span className={TYPE_BADGE[c.customerType]}>{tr(TYPE_LABEL[c.customerType])}</span>{!c.isActive && <span className="badge-danger">{tr('Inactive')}</span>}</div>
          <p className="text-body-md text-muted">{c.code} · {formatPhone(c.phone)}{c.city ? ` · ${c.city}` : ''}</p>
        </div>
        <CreditFuel customer={c} />
      </div>

      <ShowInsights printable>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={c.balance < 0 ? tr('Advance paid by customer') : tr('Customer owes you')} icon="account_balance_wallet" tone={c.balance > 0 ? 'danger' : 'success'} value={formatPKR(Math.abs(c.balance))} helper={c.balance > 0 ? tr('Receivable (khata)') : tr('All settled')} />
        <StatCard label={tr('Credit limit')} icon="credit_score" tone="primary" value={formatPKR(c.creditLimit)} helper={tr(usage.label)} />
        <StatCard label={tr('Available credit')} icon="savings" tone="success" value={formatPKR(c.availableCredit)} helper={c.creditLimit > 0 ? tr('{v0}% used', { v0: usage.percent }) : tr('No credit allowed')} />
        <StatCard label={tr('Total received')} icon="check_circle" tone="warning" value={formatPKR(c.totalPaid)} helper={tr('All payments received')} />
      </div>
      </ShowInsights>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div><label htmlFor="from" className="label">{tr('From')}</label><input id="from" type="date" className="input !w-auto" value={filters.from} onChange={setFilter('from')} /></div>
          <div><label htmlFor="to" className="label">{tr('To')}</label><input id="to" type="date" className="input !w-auto" value={filters.to} onChange={setFilter('to')} /></div>
          <div><label htmlFor="type" className="label">{tr('Type')}</label>
            <select id="type" className="input !w-auto" value={filters.type} onChange={setFilter('type')}><option value="">{tr('All entries')}</option>{Object.entries(TYPES).map(([v, [l]]) => <option key={v} value={v}>{tr(l)}</option>)}</select>
          </div>
          <div className="relative min-w-[180px] flex-1">
            <label htmlFor="ledger-search" className="sr-only">{tr('Search details')}</label>
            <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
            <input id="ledger-search" className="input !ps-10" placeholder={tr('Search details…')} value={filters.q} onChange={setFilter('q')} />
          </div>
          <button className="btn-ghost" onClick={() => { setFilters({ q: '', type: '', from: '', to: '' }); setPage(1); }}>{tr('Clear')}</button>
        </div>

        {filters.from && <p className="border-b border-line bg-subtle px-4 py-2 text-body-sm text-muted">{tr('Balance brought forward before {v0}:', { v0: shortDate(filters.from) })}{' '}<strong className="text-ink">{formatPKR(summary.balanceForward)}</strong></p>}
        {items.length === 0 ? <EmptyState icon="receipt_long" title={tr('No entries found')} hint={tr('Change the dates or filters.')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead><tr><th className="th">{tr('Date')}</th><th className="th">{tr('Type')}</th><th className="th">{tr('Details')}</th><th className="th text-end">{tr('Sold on credit (Debit)')}</th><th className="th text-end">{tr('Received (Credit)')}</th><th className="th text-end">{tr('He owes')}</th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {items.map((r) => {
                  const [label, badge] = TYPES[r.entryType] || [r.entryType, 'badge-neutral'];
                  return (
                    <tr key={r.id}>
                      <td className="td whitespace-nowrap text-body-sm tnum">{shortDate(r.entryDate)}</td>
                      <td className="td"><span className={badge}>{tr(label)}</span></td>
                      <td className="td min-w-[220px] text-body-sm">{r.description || '—'}</td>
                      <td className="td whitespace-nowrap text-end text-danger tnum">{money(r.debit)}</td>
                      <td className="td whitespace-nowrap text-end text-success tnum">{money(r.credit)}</td>
                      <td className="td whitespace-nowrap text-end text-label-lg tnum">{r.balanceAfter < 0 ? tr('{v0} adv.', { v0: formatPKR(-r.balanceAfter) }) : formatPKR(r.balanceAfter)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2 border-t border-line bg-subtle px-4 py-3 text-label-md">
          <span>{tr('Totals for this view')}</span>
          <span className="tnum">{tr('Sold on credit')}{' '}<strong className="text-danger">{formatPKR(summary.totalDebit)}</strong>{' '}{tr('· Received')}{' '}<strong className="text-success">{formatPKR(summary.totalCredit)}</strong></span>
        </div>
        <Pagination meta={meta} onPage={setPage} label={tr('entries')} />
      </section>

      <ReceivePaymentModal open={paying} customer={c} onClose={() => setPaying(false)} onSaved={() => { setPaying(false); setRefreshKey((k) => k + 1); }} />
    </>
  );
}
