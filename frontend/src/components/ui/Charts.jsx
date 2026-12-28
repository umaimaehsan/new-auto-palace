import { tr } from '../../i18n/tr';
/** Small dependency-free charts, built only from data the API already returns. */
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { customersApi, productsApi, suppliersApi } from '../../api/services';
import BarChart, { BalanceTracks, StockGauge } from '../dashboard/BarChart';

const rows = (d) => (Array.isArray(d) ? d : d?.items || []);
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA');

function Card({ title, children }) {
  return <section className="card min-w-0 p-5" aria-label={title}><h3 className="mb-4 text-headline-sm text-ink">{title}</h3>{children}</section>;
}
const Empty = () => <p className="py-8 text-center text-body-sm text-muted">{tr('No data to chart yet.')}</p>;

function WeekSales() {
  const res = useApi(() => api.get('/sales').then((r) => r.data), []);
  if (!res.data) return null;
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
  const totals = days.map((d) => rows(res.data).filter((s) => s.saleDate && dayKey(s.saleDate) === dayKey(d)).reduce((n, s) => n + Number(s.total || 0), 0));
  const items = days.map((d, i) => ({
    key: dayKey(d), value: totals[i],
    label: d.toLocaleDateString(document.documentElement.lang || 'en', { weekday: 'short' }),
  }));
  return (
    <Card title={tr('Sales in the last 7 days')}>
      {totals.some(Boolean) ? <BarChart items={items} title={tr('Sales')} /> : <Empty />}
    </Card>
  );
}

function StockHealth() {
  const res = useApi(() => productsApi.stats(), []);
  const s = res.data;
  if (!s) return null;
  const safeCount = Number(s.safe ?? Math.max(Number(s.inStock || 0) - Number(s.low || 0), 0));
  const parts = [['Safe', safeCount, '#1f5eff'], ['Low', Number(s.low || 0), '#f5a524'], ['Out', Number(s.out || 0), '#ef4444']];
  const sum = parts.reduce((n, p) => n + p[1], 0);
  const items = parts.map(([name, value, color]) => ({ key: name.toLowerCase(), value, color, label: tr(name) }));
  return (
    <Card title={tr('Stock health')}>
      {sum ? <StockGauge items={items} /> : <Empty />}
    </Card>
  );
}

function Balances({ title, load }) {
  const res = useApi(load, []);
  if (!res.data) return null;
  const top = rows(res.data).filter((r) => Number(r.balance) > 0).sort((a, b) => b.balance - a.balance).slice(0, 5);
  return (
    <Card title={title}>
      {!top.length ? <Empty /> : <BalanceTracks items={top.map(r => ({ key:r.id, label:r.name, value:Number(r.balance), customer: r.creditLimit != null ? r : null }))} />}
    </Card>
  );
}

const CHARTS = {
  sales: ['sale.view', () => <WeekSales key="sales" />],
  stock: ['inventory.view', () => <StockHealth key="stock" />],
  customers: ['customer_ledger.view', () => <Balances key="customers" title={tr('Top customer balances')} load={() => customersApi.list({ limit: 100 })} />],
  suppliers: ['supplier_ledger.view', () => <Balances key="suppliers" title={tr('Top supplier balances')} load={() => suppliersApi.list({ limit: 100 })} />],
};

export default function Insights({ show }) {
  const { can } = useAuth();
  const list = show.filter((k) => can(CHARTS[k][0]));
  if (!list.length) return null;
  return <div className={`my-6 grid gap-4 ${list.length > 1 ? 'lg:grid-cols-2' : ''}`}>{list.map((k) => CHARTS[k][1]())}</div>;
}
