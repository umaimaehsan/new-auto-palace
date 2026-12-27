import { ltr } from '../utils/format';
import { tr } from '../i18n/tr';

import React from 'react';
import { ThumbsUp } from './ui/Scenes';

export default function SaleReceipt({ sale, onClose, celebrate = false }) {
  if (!sale) return null;

  const money = (value) =>
    Number(value || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const formatDate = (value) => {
    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return ltr(date.toLocaleString('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }));
  };

  const items = sale.items || [];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-6">
      <style>
        {`
          @media print {
            @page {
              size: 80mm auto;
              margin: 4mm;
            }

            body * {
              visibility: hidden !important;
            }

            #sale-receipt,
            #sale-receipt * {
              visibility: visible !important;
            }

            #sale-receipt {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 72mm !important;
              max-width: 72mm !important;
              margin: 0 !important;
              padding: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }

            .receipt-actions {
              display: none !important;
            }
          }
        `}
      </style>

      <div className="mx-auto max-w-xl">
        {celebrate && <div className="receipt-actions mb-3 flex justify-center rounded-xl bg-panel py-2"><ThumbsUp /></div>}
        <div
          id="sale-receipt"
          className="rounded-xl bg-panel p-6 text-ink shadow-xl"
        >
          <div className="text-center">
            <h1 className="text-2xl font-extrabold tracking-wide">
              NEW AUTO PALACE
            </h1>

            <p className="mt-1 text-sm text-muted">
              {tr('Spare Parts Management & POS')}
            </p>

            <div className="my-4 border-t border-dashed border-field" />

            <h2 className="text-lg font-bold">
              {tr('SALES INVOICE')}
            </h2>
          </div>

          <div className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">{tr('Invoice No.')}</span>
              <strong>{sale.invoiceNumber || '-'}</strong>
            </div>

            <div className="flex justify-between gap-3">
              <span className="text-muted">{tr('Date')}</span>
              <strong className="text-end">
                {formatDate(sale.saleDate || sale.createdAt)}
              </strong>
            </div>

            <div className="flex justify-between gap-3">
              <span className="text-muted">{tr('Customer')}</span>
              <strong className="text-end">
                {sale.customer?.name || tr('Walk-in Customer')}
              </strong>
            </div>

            {sale.customer?.phone && (
              <div className="flex justify-between gap-3">
                <span className="text-muted">{tr('Phone')}</span>
                <strong>{sale.customer.phone}</strong>
              </div>
            )}
          </div>

          <div className="my-4 border-t border-dashed border-field" />

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-field">
                  <th className="py-2 pe-1">{tr('Item')}</th>
                  <th className="px-1 text-center">{tr('Qty')}</th>
                  <th className="px-1 text-end">{tr('Price')}</th>
                  <th className="ps-1 text-end">{tr('Total')}</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr
                    key={item.id || `${item.productId}-${index}`}
                    className="border-b border-line"
                  >
                    <td className="py-2 pe-1">
                      <div className="font-semibold">
                        {item.productName}
                      </div>
                      {item.productSku && (
                        <div className="text-muted">
                          {item.productSku}
                        </div>
                      )}
                    </td>

                    <td className="px-1 text-center">
                      {item.quantity}
                    </td>

                    <td className="px-1 text-end">
                      {money(item.unitPrice)}
                    </td>

                    <td className="ps-1 text-end font-semibold">
                      {money(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="my-4 border-t border-dashed border-field" />

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>{tr('Subtotal')}</span>
              <span>Rs. {money(sale.subtotal)}</span>
            </div>

            <div className="flex justify-between">
              <span>{tr('Discount')}</span>
              <span>Rs. {money(sale.discount)}</span>
            </div>

            <div className="flex justify-between border-t border-field pt-2 text-base font-extrabold">
              <span>{tr('Grand Total')}</span>
              <span>Rs. {money(sale.total)}</span>
            </div>

            <div className="flex justify-between">
              <span>{tr('Paid Amount')}</span>
              <span>Rs. {money(sale.paidAmount)}</span>
            </div>

            <div className="flex justify-between font-bold">
              <span>{tr('Balance Due')}</span>
              <span>Rs. {money(sale.balanceDue)}</span>
            </div>

            <div className="flex justify-between">
              <span>{tr('Payment Method')}</span>
              <span className="capitalize">
                {sale.paymentMethod || tr('Credit')}
              </span>
            </div>
          </div>

          {sale.notes && (
            <div className="mt-4 text-sm">
              <strong>{tr('Notes:')}</strong> {sale.notes}
            </div>
          )}

          <div className="my-5 border-t border-dashed border-field" />

          <div className="text-center text-xs text-muted">
            <p className="font-semibold">
              {tr('Thank you for your business!')}
            </p>
            <p className="mt-1">
              NEW AUTO PALACE
            </p>
          </div>
        </div>

        <div className="receipt-actions mt-4 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600"
          >
            {tr('Print Receipt')}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-field bg-panel px-5 py-3 font-semibold text-ink-2 hover:bg-subtle"
          >
            {tr('Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
