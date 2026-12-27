import useSelection from '../hooks/useSelection';
import FlowPanel from '../components/ui/FlowPanel';
import { CreditFuel } from '../components/ui/FuelGauge';
import { tr } from '../i18n/tr';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { customersApi, dashboardApi, productsApi, suppliersApi } from '../api/services';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { formatNumber, formatPKR } from '../utils/format';
import Hero from '../components/ui/Hero';
import Modal from '../components/ui/Modal';
import FormField from '../components/ui/FormField';
import SidePanel from '../components/ui/SidePanel';
import Metric from '../components/dashboard/Metric';
import BarChart, { StockGauge, BalanceTracks } from '../components/dashboard/BarChart';
import { EmptyRegister } from '../components/ui/Scenes';
import { Mascot } from '../components/ui/Fun';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';

const today = () => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const rows = (d) => (Array.isArray(d) ? d : d?.items || []);
const owing = (d) => rows(d).filter((r) => Number(r.balance) > 0).sort((a, b) => b.balance - a.balance);
const TAB_PERMS = { sales: 'sale.view', stock: 'inventory.view', customers: 'customer_ledger.view', suppliers: 'supplier_ledger.view' };

function Lines({ list }) {
  return <dl className="divide-y divide-line">{list.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-3 text-body-md"><dt className="text-muted">{k}</dt><dd className="text-end font-bold tnum">{v}</dd></div>)}</dl>;
}

/** Rows for a panel list, loaded only when the panel opens. */
function PanelList({ load, map, empty }) {
  const res = useApi(load, []);
  if (res.error) return <ErrorState error={res.error} onRetry={res.reload} />;
  if (!res.data) return <LoadingState rows={3} />;
  const list = map(res.data);
  return list.length ? <Lines list={list} /> : <p className="py-4 text-body-sm text-muted">{empty}</p>;
}

export default function Dashboard() {
  const { user, can } = useAuth();
  const { t, lang } = useLanguage();
  const tf = (key, vars) => Object.entries(vars).reduce((out, [k, v]) => out.replace(`{${k}}`, v), t(key));
  const tabs = Object.keys(TAB_PERMS).filter((k) => can(TAB_PERMS[k]));
  const [picked, setPicked] = useState(null);
  const tab = picked || tabs[0];
  const tabList = useSelection(tab);
  const [panel, setPanel] = useState(null);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [jump, setJump] = useState(false);
  const summary = useApi(() => dashboardApi.summary(), []);
  const tasks = useApi(() => dashboardApi.tasks(), []);
  const daily = useApi(() => (can('sale.view') ? dashboardApi.dailySales() : Promise.resolve(null)), []);
  const stockStats = useApi(() => (can('inventory.view') ? productsApi.stats() : Promise.resolve(null)), []);
  const customers = useApi(() => (can('customer_ledger.view') ? customersApi.list({ limit: 100 }) : Promise.resolve(null)), []);
  const suppliers = useApi(() => (can('supplier_ledger.view') ? suppliersApi.list({ limit: 100 }) : Promise.resolve(null)), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [taskError, setTaskError] = useState('');

  const data = summary.data;
  const pendingTasks = useMemo(() => (tasks.data || []).filter(t => t.status === 'pending'), [tasks.data]);
  const completedTasks = useMemo(() => (tasks.data || []).filter(t => t.status === 'completed'), [tasks.data]);

  const openNew = () => {
    setEditing(null); setTitle(''); setDescription(''); setDueDate(today());
    setTaskError(''); setModalOpen(true);
  };
  const openEdit = (task) => {
    setEditing(task); setTitle(task.title); setDescription(task.description || '');
    setDueDate(task.dueDate || ''); setTaskError(''); setModalOpen(true);
  };
  const saveTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setTaskError(tr('Task title is required.')); return; }
    setSaving(true); setTaskError('');
    try {
      const body = { title: title.trim(), description: description.trim() || undefined, dueDate: dueDate || null, ...(editing ? { status: editing.status } : {}) };
      if (editing) await dashboardApi.updateTask(editing.id, body);
      else await dashboardApi.createTask(body);
      await tasks.reload(); setModalOpen(false);
    } catch (err) {
      setTaskError(err?.response?.data?.message || err.message || tr('Could not save task.'));
    } finally { setSaving(false); }
  };
  const completeTask = async (id) => {
    try { await dashboardApi.completeTask(id); setJump(true); await tasks.reload(); }
    catch (err) { setTaskError(err?.response?.data?.message || tr('Could not complete task.')); }
  };

  const stock = data?.stock;
  const sales = data?.sales;
  const locale = lang === 'ur' ? 'ur-PK' : 'en-PK';
  const dayName = (d, opts) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, opts);
  const dateLabel = data?.date ? dayName(data.date, { weekday: 'long', day: 'numeric', month: 'long' }) : t('dash.overview');
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'dash.morning' : hour < 17 ? 'dash.afternoon' : 'dash.evening');

  const salesPanel = () => ({ title: t('dash.todaySales'), href: '/sales-history', body: <Lines list={[
    [t('dash.net'), formatPKR(sales.net)], [t('dash.gross'), formatPKR(sales.gross)], [t('dash.returns'), formatPKR(sales.returns)],
    [t('dash.invoices'), formatNumber(sales.invoiceCount)], [t('dash.items'), formatNumber(sales.itemsSold)]]} /> });
  const dayPanel = (d) => ({ title: dayName(d.date, { weekday: 'long', day: 'numeric', month: 'short' }), href: '/sales-history', body: d.invoiceCount || d.returns
    ? <Lines list={[[t('dash.net'), formatPKR(d.net)], [t('dash.gross'), formatPKR(d.gross)], [t('dash.returns'), formatPKR(d.returns)], [t('dash.invoices'), formatNumber(d.invoiceCount)]]} />
    : <><EmptyRegister /><p className="mt-3 text-center text-body-sm text-muted">{t('dash.noSales')}</p></> });
  const stockPanel = (status = 'low') => ({ title: t(`dash.${status}`), href: '/inventory', body: <>
    {stock && <Lines list={[[t(stock.stockValueAtCost !== null ? 'dash.valueCost' : 'dash.valueRetail'), formatPKR(stock.stockValueAtCost ?? stock.stockValueAtRetail)], [t('dash.out'), formatNumber(stock.out)]]} />}
    <div className="mt-4 border-t border-line"><PanelList key={status} empty={t('dash.none')} load={() => productsApi.list({ stock: status, status: 'active', limit: 20 })}
      map={(d) => rows(d).map((p) => [p.name, `${p.currentStock} / ${p.minimumStock}`])} /></div></> });
  const receivePanel = () => ({ title: t('dash.receive'), href: '/customers', body: <>
    <Lines list={[[t('dash.total'), formatPKR(data.receivables.totalReceivable)], [t('dash.overLimit'), formatNumber(data.receivables.overLimitCount)]]} />
    <div className="mt-4 border-t border-line">{owing(customers.data).length ? <Lines list={owing(customers.data).map((c) => [c.name, formatPKR(Number(c.balance))])} /> : <p className="py-4 text-body-sm text-muted">{t('dash.none')}</p>}</div></> });
  const partyPanel = (p, kind) => ({ title: p.name, href: `/${kind}/${p.id}/ledger`, body: <>
    {kind === 'customers' && <CreditFuel customer={p} />}
    <Lines list={[[t('dash.balance'), formatPKR(Number(p.balance))], ...(p.phone ? [[t('dash.phone'), p.phone]] : [])]} /></> });

  const partyBars = (res, kind) => owing(res.data).slice(0, 5).map((p) => ({ key: p.id, label: p.name, value: Number(p.balance), customer: kind === 'customers' ? p : null, onClick: () => setPanel(partyPanel(p, kind)) }));
  const chart = {
    sales: { res: daily, items: (daily.data || []).map((d) => ({ key: d.date, label: dayName(d.date, { weekday: 'short' }), value: Number(d.net), onClick: () => setPanel(dayPanel(d)) })) },
    stock: { res: stockStats, items: stockStats.data ? [['safe', 'in', Math.max(stockStats.data.inStock - stockStats.data.low, 0), '#1F5EFF'], ['low', 'low', stockStats.data.low, '#F5A524'], ['out', 'out', stockStats.data.out, '#EF4444']]
      .map(([key, status, value, color]) => ({ key, label: t(`dash.${key}`), value, color, onClick: () => setPanel(key === 'safe' ? { title: t('dash.safe'), href: '/inventory', body: <Lines list={[[t('dash.safe'), formatNumber(value)]]} /> } : stockPanel(status)) })) : [] },
    customers: { res: customers, items: partyBars(customers, 'customers') },
    suppliers: { res: suppliers, items: partyBars(suppliers, 'suppliers') },
  }[tab];
  const noSales = tab === 'sales' && daily.data?.every((d) => !d.invoiceCount && !d.returns);

  return <>
    <Hero title={`${greeting}, ${user.fullName.split(' ').pop()}`} subtitle={`${t('dash.glance')} ${dateLabel}`} />

    {summary.error ? <div className="mb-5"><ErrorState error={summary.error} onRetry={summary.reload} /></div> : null}
    <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))]">
      {can('sale.view') && <Metric kind="sales" label={t('dash.todaySales')} value={sales ? formatPKR(sales.net) : '—'} onClick={sales && (() => setPanel(salesPanel()))} />}
      {can('customer_ledger.view') && <Metric kind="payments" label={t('dash.receive')} value={data?.receivables ? formatPKR(data.receivables.totalReceivable) : '—'} onClick={data?.receivables && (() => setPanel(receivePanel()))} />}
      {can('inventory.view') && <Metric kind="stock" label={t('dash.lowStock')} value={stock ? tf('dash.parts', { n: formatNumber(stock.low) }) : '—'} onClick={stock && (() => setPanel(stockPanel('low')))} />}
    </div>

    <div className={`dash-panels mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 ${tab ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
    {tab && <section className="card min-w-0 p-4 sm:p-5">
      <div ref={tabList} role="tablist" className="selection-track instrument-tabs mb-4 flex flex-wrap gap-1 border-b border-line pb-3">
        {tabs.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setPicked(k)}
          className={`h-9 rounded-lg px-2 text-label-md sm:px-3 sm:text-label-lg ${tab === k ? 'bg-primary-container text-white' : 'text-muted hover:bg-line-soft'}`}>{t(`dash.tab.${k}`)}</button>)}
      </div>
      <FlowPanel>
      <div key={tab} className="chart-swap">
        {tab === 'suppliers' && data?.payables && <p className="mb-2 text-body-md">{t('dash.send')}: <b className="tnum">{formatPKR(data.payables.totalPayable)}</b>{data.payables.totalAdvance ? ` · ${t('dash.advance')}: ${formatPKR(data.payables.totalAdvance)}` : ''}</p>}
        {chart.res.error ? <ErrorState error={chart.res.error} onRetry={chart.res.reload} />
          : chart.res.loading ? <LoadingState />
          : noSales ? <div className="py-6 text-center"><EmptyRegister /><p className="mt-3 text-body-sm text-muted">{t('dash.noSales')}</p></div>
          : !chart.items.length ? <p className="py-8 text-center text-body-sm text-muted">{t('dash.none')}</p>
          : tab === 'stock' ? <StockGauge items={chart.items} />
          : tab === 'sales' ? <BarChart items={chart.items} title={tr('Net sales · 7 days')} />
          : <BalanceTracks items={chart.items} />}
      </div>
      </FlowPanel>
    </section>}

    <section className="min-w-0">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <button type="button" aria-expanded={tasksOpen} onClick={() => setTasksOpen((o) => !o)} className="flex items-center gap-2 text-label-lg">
          <span className="material-symbols-outlined">{tasksOpen ? 'expand_less' : 'expand_more'}</span>
          {tasks.loading ? t('common.loading') : tf(pendingTasks.length === 1 ? 'dash.pendingOne' : 'dash.pending', { n: pendingTasks.length })}
        </button>
        {jump && <span onAnimationEnd={(e) => e.target === e.currentTarget && setJump(false)} className="task-jump"><Mascot className="h-10" /></span>}
        {tasksOpen && <button className="btn-primary !h-9 !px-3" onClick={openNew}><span className="material-symbols-outlined">add</span>{' '}{tr('Add task')}</button>}
      </div>
      <FlowPanel open={tasksOpen}>
      <div className="task-list pt-3">
      {tasks.error ? <ErrorState error={tasks.error} onRetry={tasks.reload} /> : tasks.loading ? <div className="card p-6 text-body-md text-muted">{tr('Loading tasks…')}</div> : (
        <div className="card divide-y divide-line">
          {pendingTasks.length === 0 && completedTasks.length === 0 ? <EmptyState icon="task_alt" title={tr('No tasks yet')} hint={tr('Add your first reminder or follow-up for today.')} action={<button className="btn-primary !h-9 !px-3" onClick={openNew}>{tr('Add a task')}</button>} /> : <>
            {pendingTasks.map(task => <div key={task.id} className="flex items-start gap-3 p-4">
              <button onClick={() => completeTask(task.id)} title={tr('Mark complete')} aria-label={tr('Complete {v0}', { v0: task.title })} className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-field text-transparent hover:border-success hover:text-success"><span className="material-symbols-outlined text-[16px]">check</span></button>
              <div className="min-w-0 flex-1">
                <p className="text-body-md font-semibold text-ink">{task.title}</p>
                {task.description && <p className="mt-1 text-body-sm text-muted">{task.description}</p>}
                {task.dueDate && <p className={`mt-1 text-body-sm ${task.dueDate < today() ? 'text-danger' : 'text-muted'}`}>{tr('Due: {v0}', { v0: task.dueDate })}</p>}
              </div>
              <button onClick={() => openEdit(task)} className="text-label-md text-primary-container hover:underline">{tr('Edit')}</button>
            </div>)}
            {completedTasks.length > 0 && <div className="bg-subtle px-4 py-3">
              <p className="mb-2 text-label-md text-muted">{tr('Completed ({v0})', { v0: completedTasks.length })}</p>
              {completedTasks.map(task => <div key={task.id} className="flex items-center gap-3 py-1.5">
                <span className="material-symbols-outlined text-[19px] text-success">check_circle</span>
                <span className="flex-1 truncate text-body-sm text-muted line-through">{task.title}</span>
                <button onClick={() => openEdit(task)} className="text-body-sm text-primary-container hover:underline">{tr('Edit')}</button>
              </div>)}
            </div>}
          </>}
        </div>
      )}
      </div>
      </FlowPanel>
      {taskError && !modalOpen && <p role="alert" className="mt-2 text-body-sm text-danger">{taskError}</p>}
    </section>
    </div>

    {panel && <SidePanel title={panel.title} closeLabel={t('dash.close')} onClose={() => setPanel(null)}>
      {panel.body}
      <Link to={panel.href} className="btn-primary mt-5 w-full">{t('dash.fullPage')}</Link>
    </SidePanel>}


    <Modal open={modalOpen} title={editing ? tr('Edit task') : tr('Add daily task')} onClose={() => !saving && setModalOpen(false)}
      footer={<><button className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>{tr('Cancel')}</button><button className="btn-primary" onClick={saveTask} disabled={saving}>{saving ? tr('Saving…') : tr('Save task')}</button></>}>
      <form onSubmit={saveTask} className="space-y-4">
        <FormField label={tr('Task title')} required><input className="input" value={title} onChange={e => setTitle(e.target.value)} maxLength={160} placeholder={tr('e.g. Follow up with customer')} autoFocus /></FormField>
        <FormField label={tr('Details')}><textarea className="input min-h-24" value={description} onChange={e => setDescription(e.target.value)} maxLength={500} placeholder={tr('Optional details')} /></FormField>
        <FormField label={tr('Due date')}><input className="input" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></FormField>
        {editing && <FormField label={tr('Status')}><select className="input" value={editing.status} onChange={e => setEditing({ ...editing, status: e.target.value })}><option value="pending">{tr('Pending')}</option><option value="completed">{tr('Completed')}</option></select></FormField>}
        {taskError && <p role="alert" className="text-body-sm text-danger">{taskError}</p>}
      </form>
    </Modal>
  </>;
}
