import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';

import { useEffect, useRef, useState } from 'react';
import { api, parseError } from '../api/client';

export default function SalesReturns() {
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [returns, setReturns] = useState([]);

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [returnableItems, setReturnableItems] = useState([]);

  const [quantities, setQuantities] = useState({});
  const [refundMethod, setRefundMethod] = useState('cash');
  const [refundReference, setRefundReference] = useState('');
  const [reason, setReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [selectedReturn, setSelectedReturn] = useState(null);

  const money = (value) =>
    Number(value || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  const formatDate = (value) => {
    if (!value) return '-';

    return new Date(value).toLocaleDateString('en-PK');
  };

  // ============================================================
  // LOAD SALES RETURN HISTORY
  // ============================================================

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const returnsResponse = await api.get('/sales-returns');

      setReturns(
        Array.isArray(returnsResponse.data)
          ? returnsResponse.data
          : returnsResponse.data.items || []
      );
    } catch (err) {
      setError(
        parseError(err).message ||
        tr('Unable to load sales return information.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ============================================================
  // SEARCH INVOICES THROUGH BACKEND
  // ============================================================

  useEffect(() => {
    const term = invoiceSearch.trim();

    if (term.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        setSearchLoading(true);
        setError('');

        const response = await api.get('/sales', {
          params: { q: term },
        });

        if (!cancelled) {
          setSearchResults(
            Array.isArray(response.data)
              ? response.data
              : response.data.items || []
          );
        }
      } catch (err) {
        if (!cancelled) {
          setSearchResults([]);
          setError(
            parseError(err).message ||
            tr('Unable to search invoices.')
          );
        }
      } finally {
        if (!cancelled) {
          setSearchLoading(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [invoiceSearch]);

  const filteredSales = searchResults;

  // ============================================================
  // LOAD RETURNABLE ITEMS FOR SELECTED INVOICE
  // ============================================================

  const selectInvoice = async (sale) => {
    try {
      setLoadingInvoice(true);
      setError('');
      setSuccess('');

      setSelectedSale(null);
      setReturnableItems([]);
      setQuantities({});
      setSelectedReturn(null);

      const response = await api.get(
        `/sales-returns/sale/${sale.id}/returnable-items`
      );

      setSelectedSale(response.data.sale);
      setReturnableItems(response.data.items || []);
      setInvoiceSearch(sale.invoiceNumber);
    } catch (err) {
      setError(
        parseError(err).message ||
        tr('Unable to load invoice returnable items.')
      );
    } finally {
      setLoadingInvoice(false);
    }
  };

  // ============================================================
  // RETURN QUANTITY
  // ============================================================

  const updateQuantity = (saleItemId, value, remaining) => {
    if (value === '') {
      setQuantities((current) => ({
        ...current,
        [saleItemId]: '',
      }));
      return;
    }

    const quantity = Number(value);

    if (!Number.isFinite(quantity) || quantity < 0) return;

    const clamped = Math.min(quantity, Number(remaining));
    const preciseQuantity = Math.round((clamped + Number.EPSILON) * 1000) / 1000;

    setQuantities((current) => ({
      ...current,
      [saleItemId]: preciseQuantity,
    }));
  };

  const selectedItems = returnableItems
    .filter((item) => Number(quantities[item.saleItemId] || 0) > 0)
    .map((item) => ({
      ...item,
      returnQuantity: Number(quantities[item.saleItemId]),
    }));

  // ============================================================
  // CALCULATE RETURN AMOUNT
  // ============================================================

  const originalGrossTotal = returnableItems.reduce(
    (sum, item) =>
      sum + Number(item.quantity) * Number(item.unitPrice),
    0
  );

  const netPriceFactor =
    originalGrossTotal > 0 && selectedSale
      ? Number(selectedSale.total) / originalGrossTotal
      : 1;

  // Match the backend: round each returned line to 2 decimals,
  // then add the rounded line totals.
  const estimatedReturnTotal = selectedItems.reduce((sum, item) => {
    const lineTotal =
      item.returnQuantity *
      Number(item.unitPrice) *
      netPriceFactor;

    const roundedLineTotal =
      Math.round((lineTotal + Number.EPSILON) * 100) / 100;

    return sum + roundedLineTotal;
  }, 0);

  const roundedReturnTotal =
    Math.round((estimatedReturnTotal + Number.EPSILON) * 100) / 100;

  const hasReturnItems = selectedItems.length > 0;

  const isWalkIn = Boolean(
    selectedSale?.customer?.isWalkIn ||
    selectedSale?.customer?.code === 'CUST-0000' ||
    selectedSale?.customer?.name === 'Walk-in Customer'
  );

  const canSubmit =
    !!selectedSale &&
    hasReturnItems &&
    roundedReturnTotal > 0 &&
    !submitting &&
    !(refundMethod === 'customer_credit' && isWalkIn);

  // ============================================================
  // CREATE SALES RETURN
  // ============================================================

  const submitReturn = async () => {
    if (!canSubmit || submitLock.current) return;

    const confirmed = window.confirm(
      `Create this return for Rs. ${money(roundedReturnTotal)}?`
    );

    if (!confirmed) return;

    try {
      submitLock.current = true;
      setSubmitting(true);
      setError('');
      setSuccess('');

      const payload = {
        saleId: selectedSale.id,

        items: selectedItems.map((item) => ({
          saleItemId: item.saleItemId,
          quantity: item.returnQuantity,
        })),

        refundMethod,

        refundReference: refundReference.trim() || undefined,
        reason: reason.trim() || undefined,
      };

      const response = await api.post('/sales-returns', payload);

      setSelectedReturn(response.data);

      setSuccess(
        tr('Return {v0} created successfully.', { v0: response.data.returnNumber })
      );

      setSelectedSale(null);
      setReturnableItems([]);
      setQuantities({});
      setInvoiceSearch('');
      setRefundReference('');
      setReason('');
      setRefundMethod('cash');

      await loadData();
    } catch (err) {
      setError(
        parseError(err).message ||
        tr('Unable to create sales return.')
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  // ============================================================
  // OPEN RETURN RECEIPT
  // ============================================================

  const openReturnReceipt = async (returnId) => {
    try {
      setError('');

      const response = await api.get(
        `/sales-returns/${returnId}`
      );

      setSelectedReturn(response.data);
    } catch (err) {
      setError(
        parseError(err).message ||
        tr('Unable to load return receipt.')
      );
    }
  };

  // ============================================================
  // PAGE
  // ============================================================

  return (
    <div className="space-y-6">

      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }

          #sales-return-print,
          #sales-return-print * {
            visibility: visible !important;
          }

          #sales-return-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 20px;
            background: white;
            color: black;
          }

          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline-lg-mobile text-ink md:text-headline-lg">
            {tr('Sales Returns')}
          </h1>

          <p className="mt-1 text-sm text-muted">
            {tr('Process customer returns, refunds and stock adjustments.')}
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="rounded-lg border border-field bg-panel px-4 py-2 text-sm font-medium text-ink-2 hover:bg-subtle disabled:opacity-50"
        >
          {tr('Refresh')}
        </button>
      </div>

      {/* ALERTS */}
      {error && (
        <div className="rounded-lg border border-bad-line bg-bad-bg p-3 text-sm text-bad-fg">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-ok-line bg-ok-bg p-3 text-sm text-ok-fg">
          {success}
        </div>
      )}

      <ShowInsights>
      {/* SUMMARY */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">
            {tr('Matching Invoices')}
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {searchResults.length}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">
            {tr('Recorded Returns')}
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {returns.length}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm text-muted">
            {tr('Return Amount Recorded')}
          </p>
          <p className="mt-2 text-2xl font-bold text-info-fg">
            Rs. {money(
              returns.reduce(
                (sum, item) => sum + Number(item.total || 0),
                0
              )
            )}
          </p>
        </div>
      </div>
      </ShowInsights>

      {/* INVOICE SEARCH */}
      <div className="rounded-xl border border-line bg-panel p-5">
        <h2 className="mb-3 text-lg font-bold text-ink">
          {tr('Find Original Invoice')}
        </h2>

        <input
          value={invoiceSearch}
          onChange={(e) => {
            setInvoiceSearch(e.target.value);
            setSelectedSale(null);
            setReturnableItems([]);
            setQuantities({});
          }}
          placeholder={tr('Search invoice number, customer name or phone...')}
          className="w-full rounded-lg border border-field px-4 py-3 outline-none focus:border-orange-500"
        />

        {invoiceSearch.trim().length > 0 &&
          invoiceSearch.trim().length < 2 && (
            <p className="mt-3 text-sm text-muted">
              {tr('Enter at least 2 characters to search invoices.')}
            </p>
          )}

        {searchLoading && (
          <p className="mt-3 text-sm text-muted">
            {tr('Searching invoices...')}
          </p>
        )}

        {invoiceSearch.trim() && filteredSales.length > 0 && (
          <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-line">
            {filteredSales.map((sale) => (
              <button
                key={sale.id}
                type="button"
                onClick={() => selectInvoice(sale)}
                className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-line p-4 text-start hover:bg-info-bg"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {sale.invoiceNumber}
                  </p>

                  <p className="text-sm text-muted">
                    {sale.customer?.name}
                    {sale.customer?.phone
                      ? ` · ${sale.customer.phone}`
                      : ''}
                  </p>
                </div>

                <div className="text-end">
                  <p className="font-semibold text-ink">
                    Rs. {money(sale.total)}
                  </p>

                  <p className="text-xs text-muted">
                    {formatDate(sale.saleDate)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {invoiceSearch.trim().length >= 2 &&
          !searchLoading &&
          filteredSales.length === 0 && (
            <p className="mt-3 text-sm text-muted">
              {tr('No matching invoices found.')}
            </p>
          )}

        {loadingInvoice && (
          <p className="mt-3 text-sm text-info-fg">
            {tr('Loading invoice items...')}
          </p>
        )}
      </div>

      {/* SELECTED INVOICE */}
      {selectedSale && (
        <div className="space-y-4 rounded-xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">
                {tr('Original Invoice: {v0}', { v0: selectedSale.invoiceNumber })}
              </h2>

              <p className="mt-1 text-sm text-muted">
                {tr('Date: {v0}', { v0: formatDate(selectedSale.saleDate) })}
              </p>
            </div>

            <span className="rounded-full bg-ok-bg px-3 py-1 text-xs font-semibold text-ok-fg">
              {tr('Posted Sale')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-subtle p-3">
              <p className="text-xs text-muted">
                {tr('Customer')}
              </p>

              <p className="mt-1 font-semibold text-ink">
                {selectedSale.customer?.name}
              </p>

              <p className="text-sm text-muted">
                {selectedSale.customer?.phone || tr('No phone')}
              </p>
            </div>

            <div className="rounded-lg bg-subtle p-3">
              <p className="text-xs text-muted">
                {tr('Original Invoice Total')}
              </p>

              <p className="mt-1 text-lg font-bold text-ink">
                Rs. {money(selectedSale.total)}
              </p>
            </div>
          </div>

          {/* RETURNABLE PRODUCTS */}
          <div>
            <h3 className="mb-3 font-semibold text-ink">
              {tr('Select Products to Return')}
            </h3>

            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[650px] text-sm">
                <thead className="bg-subtle text-start text-muted">
                  <tr>
                    <th className="p-3">{tr('Product')}</th>
                    <th className="p-3">{tr('Sold')}</th>
                    <th className="p-3">{tr('Returned')}</th>
                    <th className="p-3">{tr('Available')}</th>
                    <th className="p-3">{tr('Unit Price')}</th>
                    <th className="p-3">{tr('Return Qty')}</th>
                  </tr>
                </thead>

                <tbody>
                  {returnableItems.map((item) => (
                    <tr
                      key={item.saleItemId}
                      className="border-t border-line"
                    >
                      <td className="p-3">
                        <p className="font-medium text-ink">
                          {item.productName}
                        </p>

                        <p className="text-xs text-muted">
                          {item.productSku}
                        </p>
                      </td>

                      <td className="p-3">
                        {item.quantity}
                      </td>

                      <td className="p-3">
                        {item.returnedQuantity}
                      </td>

                      <td className="p-3 font-semibold text-ok-fg">
                        {item.remainingQuantity}
                      </td>

                      <td className="p-3">
                        Rs. {money(item.unitPrice)}
                      </td>

                      <td className="p-3">
                        <input
                          type="number"
                          min="0"
                          max={item.remainingQuantity}
                          step="0.001"
                          value={
                            quantities[item.saleItemId] ?? ''
                          }
                          disabled={
                            Number(item.remainingQuantity) <= 0
                          }
                          onChange={(e) =>
                            updateQuantity(
                              item.saleItemId,
                              e.target.value,
                              item.remainingQuantity
                            )
                          }
                          placeholder="0"
                          className="w-24 rounded-lg border border-field px-2 py-2 outline-none focus:border-orange-500 disabled:bg-line-soft"
                        />
                      </td>
                    </tr>
                  ))}

                  {returnableItems.length === 0 && (
                    <tr>
                      <td
                        colSpan="6"
                        className="p-6 text-center text-muted"
                      >
                        {tr('No returnable products found.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* REFUND DETAILS */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">

            <div className="space-y-3">
              <h3 className="font-semibold text-ink">
                {tr('Refund Method')}
              </h3>

              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value)}
                className="w-full rounded-lg border border-field px-3 py-3 outline-none focus:border-orange-500"
              >
                <option value="cash">{tr('Cash Refund')}</option>
                <option value="online">{tr('Online Refund')}</option>
                <option
                  value="customer_credit"
                  disabled={isWalkIn}
                >
                  {tr('Customer Credit')}
                </option>
              </select>

              {isWalkIn && (
                <p className="text-xs text-muted">
                  {tr('Customer credit is unavailable for Walk-in Customer.')}
                </p>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-ink-2">
                  {tr('Refund Reference (Optional)')}
                </label>

                <input
                  value={refundReference}
                  onChange={(e) =>
                    setRefundReference(e.target.value)
                  }
                  maxLength={100}
                  placeholder={tr('Transaction or payment reference')}
                  className="w-full rounded-lg border border-field px-3 py-3 outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-ink-2">
                  {tr('Return Reason (Optional)')}
                </label>

                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={300}
                  rows={3}
                  placeholder={tr('Enter reason for return...')}
                  className="w-full rounded-lg border border-field px-3 py-3 outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* RETURN SUMMARY */}
            <div className="h-fit rounded-xl bg-subtle p-5">
              <h3 className="mb-4 font-semibold text-ink">
                {tr('Return Summary')}
              </h3>

              <div className="flex justify-between text-sm">
                <span className="text-muted">
                  {tr('Selected Products')}
                </span>

                <span className="font-semibold">
                  {selectedItems.length}
                </span>
              </div>

              <div className="mt-3 flex justify-between text-sm">
                <span className="text-muted">
                  {tr('Total Return Quantity')}
                </span>

                <span className="font-semibold">
                  {selectedItems.reduce(
                    (sum, item) => sum + item.returnQuantity,
                    0
                  )}
                </span>
              </div>

              <div className="mt-4 border-t border-line pt-4">
                <div className="flex justify-between">
                  <span className="font-semibold text-ink-2">
                    {tr('Estimated Return Total')}
                  </span>

                  <span className="text-xl font-bold text-info-fg">
                    Rs. {money(roundedReturnTotal)}
                  </span>
                </div>

                <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
                  {refundMethod === 'customer_credit' ? (
                    <>
                      <div className="flex justify-between gap-3">
                        <span className="text-muted">{tr('Customer account credit')}</span>
                        <strong>Rs. {money(roundedReturnTotal)}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-muted">{tr('Cash / online refund')}</span>
                        <strong>{tr('Rs. 0')}</strong>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs leading-5 text-muted">
                      {tr('The backend will first offset any outstanding customer balance, then calculate the remaining cash/online refund using the customer\'s live account balance. The confirmed adjustment and payable refund will appear on the return receipt after processing.')}
                    </p>
                  )}
                </div>

                <p className="mt-2 text-xs text-muted">
                  {tr('Estimate includes the original invoice discount. Final amounts are calculated and confirmed by the backend.')}
                </p>
              </div>

              <button
                type="button"
                onClick={submitReturn}
                disabled={!canSubmit}
                className="mt-5 w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? tr('Processing Return...')
                  : tr('Process Sales Return')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETURN HISTORY */}
      <div className="rounded-xl border border-line bg-panel p-5">
        <h2 className="mb-4 text-lg font-bold text-ink">
          {tr('Sales Return History')}
        </h2>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted">
            {tr('Loading return history...')}
          </p>
        ) : returns.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            {tr('No sales returns recorded yet.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-subtle text-start text-muted">
                <tr>
                  <th className="p-3">{tr('Return No.')}</th>
                  <th className="p-3">{tr('Invoice')}</th>
                  <th className="p-3">{tr('Customer')}</th>
                  <th className="p-3">{tr('Date')}</th>
                  <th className="p-3">{tr('Return Total')}</th>
                  <th className="p-3">{tr('Refund Method')}</th>
                  <th className="p-3">{tr('Action')}</th>
                </tr>
              </thead>

              <tbody>
                {returns.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t border-line"
                  >
                    <td className="p-3 font-semibold text-ink">
                      {item.returnNumber}
                    </td>

                    <td className="p-3">
                      {item.invoiceNumber}
                    </td>

                    <td className="p-3">
                      {item.customer?.name}
                    </td>

                    <td className="p-3">
                      {formatDate(item.returnDate)}
                    </td>

                    <td className="p-3 font-semibold">
                      Rs. {money(item.total)}
                    </td>

                    <td className="p-3 capitalize">
                      {String(item.refundMethod || '')
                        .replace('_', ' ')}
                    </td>

                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => openReturnReceipt(item.id)}
                        className="font-medium text-info-fg hover:underline"
                      >
                        {tr('View Receipt')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RETURN RECEIPT MODAL */}
      {selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-xl rounded-xl bg-panel p-5 shadow-xl">

            <div className="no-print mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">
                {tr('Return Receipt')}
              </h2>

              <button
                type="button"
                onClick={() => setSelectedReturn(null)}
                className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-line-soft"
              >
                {tr('Close')}
              </button>
            </div>

            <div
              id="sales-return-print"
              className="border border-line bg-panel p-6 text-ink"
            >
              <div className="text-center">
                <h1 className="text-2xl font-bold">
                  NEW AUTO PALACE
                </h1>

                <p className="mt-1 text-sm">
                  {tr('Spare Parts Management')}
                </p>

                <div className="my-4 border-t border-dashed border-field" />

                <h2 className="text-lg font-bold">
                  {tr('SALES RETURN RECEIPT')}
                </h2>
              </div>

              <div className="mt-5 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span>{tr('Return Number')}</span>
                  <strong>{selectedReturn.returnNumber}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span>{tr('Original Invoice')}</span>
                  <strong>{selectedReturn.invoiceNumber}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span>{tr('Return Date')}</span>
                  <strong>{formatDate(selectedReturn.returnDate)}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span>{tr('Customer')}</span>
                  <strong>{selectedReturn.customer?.name}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span>{tr('Phone')}</span>
                  <strong>{selectedReturn.customer?.phone || '-'}</strong>
                </div>
              </div>

              <div className="my-4 border-t border-dashed border-field" />

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-field text-start">
                    <th className="py-2">{tr('Product')}</th>
                    <th className="py-2 text-end">{tr('Qty')}</th>
                    <th className="py-2 text-end">{tr('Amount')}</th>
                  </tr>
                </thead>

                <tbody>
                  {(selectedReturn.items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-2">
                        {item.productName}
                      </td>

                      <td className="py-2 text-end">
                        {item.quantity}
                      </td>

                      <td className="py-2 text-end">
                        Rs. {money(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="my-4 border-t border-dashed border-field" />

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>{tr('Return Total')}</span>
                  <strong>Rs. {money(selectedReturn.total)}</strong>
                </div>

                <div className="flex justify-between">
                  <span>{tr('Customer Balance Adjusted')}</span>
                  <strong>
                    Rs. {money(selectedReturn.balanceAdjusted)}
                  </strong>
                </div>

                <div className="flex justify-between">
                  <span>{tr('Refund Method')}</span>
                  <strong className="capitalize">
                    {String(selectedReturn.refundMethod || '')
                      .replace('_', ' ')}
                  </strong>
                </div>

                <div className="flex justify-between text-base">
                  <strong>{tr('Refund Amount')}</strong>
                  <strong>
                    Rs. {money(selectedReturn.refundAmount)}
                  </strong>
                </div>

                {selectedReturn.refundReference && (
                  <div className="flex justify-between gap-3">
                    <span>{tr('Refund Reference')}</span>
                    <strong>{selectedReturn.refundReference}</strong>
                  </div>
                )}

                {selectedReturn.reason && (
                  <div className="pt-2">
                    <strong>{tr('Reason:')}</strong>
                    <p>{selectedReturn.reason}</p>
                  </div>
                )}
              </div>

              <div className="my-4 border-t border-dashed border-field" />

              <p className="text-center text-sm">
                {tr('Thank you for visiting NEW AUTO PALACE.')}
              </p>
            </div>

            <div className="no-print mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedReturn(null)}
                className="rounded-lg border border-field px-4 py-2 text-sm font-medium text-ink-2"
              >
                {tr('Close')}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-orange-500 px-5 py-2 font-semibold text-white hover:bg-orange-600"
              >
                {tr('Print Receipt')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
