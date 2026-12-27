import { ltr } from '../utils/format';
import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';
import Insights from '../components/ui/Charts';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyRegister } from '../components/ui/Scenes';
import SaleReceipt from '../components/SaleReceipt';

export default function SalesHistory() {
  const { can } = useAuth();
  const canViewSales = can('sale.view');

  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const requestSequence = useRef(0);

  const money = (value) =>
    Number(value || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const loadSales = useCallback(async (query = '') => {
    const requestId = ++requestSequence.current;

    try {
      setLoading(true);
      setError('');

      const params = query.trim() ? { q: query.trim() } : {};
      const response = await api.get('/sales', { params });
      const data = response.data;

      // Ignore an older search response if a newer request has started.
      if (requestId !== requestSequence.current) return;

      setSales(Array.isArray(data) ? data : data.items || []);
    } catch (err) {
      if (requestId === requestSequence.current) {
        setError(parseError(err).message);
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!canViewSales) return undefined;

    const timer = window.setTimeout(() => {
      loadSales(search);
    }, search.trim() ? 350 : 0);

    return () => window.clearTimeout(timer);
  }, [canViewSales, loadSales, search]);

  const openInvoice = async (saleId) => {
    try {
      setDetailLoading(true);
      setError('');

      const response = await api.get(`/sales/${saleId}`);
      setSelectedSale(response.data);
    } catch (err) {
      setError(parseError(err).message);
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredSales = sales;

  const totalSales = filteredSales.length;

  const totalAmount = filteredSales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0,
  );

  const totalPaid = filteredSales.reduce(
    (sum, sale) => sum + Number(sale.paidAmount || 0),
    0,
  );

  const totalBalance = filteredSales.reduce(
    (sum, sale) =>
      sum + Number(
        sale.balanceDue ??
        (Number(sale.total || 0) - Number(sale.paidAmount || 0))
      ),
    0,
  );

  const formatDate = (value) => {
    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return ltr(date.toLocaleString('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }));
  };

  if (!canViewSales) {
    return (
      <div className="rounded-xl border border-bad-line bg-bad-bg p-6">
        <h2 className="font-bold text-bad-fg">
          {tr('Access Denied')}
        </h2>
        <p className="mt-1 text-sm text-bad-fg">
          {tr('You do not have permission to view sales history.')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline-lg-mobile text-ink md:text-headline-lg">
            {tr('Sales History')}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {tr('View previous sales and open invoices.')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadSales(search)}
          disabled={loading}
          className="rounded-lg border border-field bg-panel px-4 py-2 font-medium text-ink-2 hover:bg-subtle disabled:opacity-50"
        >
          {loading ? tr('Refreshing...') : tr('Refresh')}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-bad-line bg-bad-bg p-3 text-sm text-bad-fg">
          {error}
        </div>
      )}
      <ShowInsights>
      <Insights show={['sales']} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">{tr('Total Invoices')}</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {totalSales}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">{tr('Total Sales')}</p>
          <p className="mt-2 text-xl font-bold text-ink">
            Rs. {money(totalAmount)}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">{tr('Amount Received')}</p>
          <p className="mt-2 text-xl font-bold text-ok-fg">
            Rs. {money(totalPaid)}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">{tr('Outstanding Balance')}</p>
          <p className="mt-2 text-xl font-bold text-info-fg">
            Rs. {money(totalBalance)}
          </p>
        </div>
      </div>
      </ShowInsights>

      <div className="rounded-xl border border-line bg-panel p-4">
        <label className="mb-2 block text-sm font-medium text-ink-2">
          {tr('Search Sales')}
        </label>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr('Search invoice number, customer name or phone...')}
          className="w-full rounded-lg border border-field px-4 py-3 outline-none focus:border-orange-500"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="border-b border-line p-4">
          <h2 className="font-bold text-ink">
            {tr('Invoice Records')}
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            {tr('Loading sales history...')}
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">
            <EmptyRegister />
            {tr('No sales records found.')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-start text-sm">
              <thead className="bg-subtle text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">{tr('Invoice')}</th>
                  <th className="px-4 py-3">{tr('Date')}</th>
                  <th className="px-4 py-3">{tr('Customer')}</th>
                  <th className="px-4 py-3 text-end">{tr('Total')}</th>
                  <th className="px-4 py-3 text-end">{tr('Paid')}</th>
                  <th className="px-4 py-3 text-end">{tr('Balance')}</th>
                  <th className="px-4 py-3 text-center">{tr('Action')}</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {filteredSales.map((sale) => {
                  const balance = Number(
                    sale.balanceDue ??
                    (Number(sale.total || 0) - Number(sale.paidAmount || 0))
                  );

                  return (
                    <tr key={sale.id} className="hover:bg-subtle">
                      <td className="px-4 py-3 font-semibold text-ink">
                        {sale.invoiceNumber}
                      </td>

                      <td className="px-4 py-3 text-muted">
                        {formatDate(sale.saleDate)}
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">
                          {sale.customer?.name || tr('Walk-in Customer')}
                        </p>
                        <p className="text-xs text-muted">
                          {sale.customer?.phone || ''}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-end font-medium">
                        Rs. {money(sale.total)}
                      </td>

                      <td className="px-4 py-3 text-end text-ok-fg">
                        Rs. {money(sale.paidAmount)}
                      </td>

                      <td className="px-4 py-3 text-end font-semibold text-info-fg">
                        Rs. {money(balance)}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => openInvoice(sale.id)}
                          disabled={detailLoading}
                          className="rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                        >
                          {tr('View Invoice')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailLoading && (
        <p className="text-center text-sm text-muted">
          {tr('Opening invoice...')}
        </p>
      )}

      {selectedSale && (
        <SaleReceipt
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
        />
      )}
    </div>
  );
}
