import QuantityInput from '../components/ui/QuantityInput';
import JazzCashAccount from "../components/customers/JazzCashAccount";
import { CreditFuel } from '../components/ui/FuelGauge';
import { tr } from '../i18n/tr';
import PageHeader from '../components/ui/PageHeader';
import { Mascot } from '../components/ui/Fun';
import { Binoculars, Trolley } from '../components/ui/Scenes';

import { useEffect, useState } from 'react';
import { api, parseError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import SaleReceipt from '../components/SaleReceipt';

export default function POS() {
  const { can } = useAuth();

  const canApplyDiscount = can('discount.apply');
  const canSellOnCredit = can('credit.sell');
  const canReceivePayment = can('payment.receive');

  // Product and cart
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);

  // Customer
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState('');

  // Loading and errors
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittingSale, setSubmittingSale] = useState(false);

  // Completed sale receipt
  const [completedSale, setCompletedSale] = useState(null);

  // Discount
  const [discountType, setDiscountType] = useState('amount');
  const [discount, setDiscount] = useState('0');
  const [approvalRequestId, setApprovalRequestId] = useState('');

  // Payment
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountReceived, setAmountReceived] = useState('');
  const [jazzCashReference, setJazzCashReference] = useState('');
  const [jazzCashVerified, setJazzCashVerified] = useState(false);


  const money = (value) =>
    Number(value || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  // ============================================================
  // LOAD AND SEARCH CUSTOMERS
  // ============================================================

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        setCustomerLoading(true);
        setCustomerError('');

        const response = await api.get('/customers', {
          params: {
            q: customerSearch.trim() || undefined,
            status: 'active',
            page: 1,
            limit: 20,
          },
        });

        if (cancelled) return;

        const items = response.data.items || [];
        setCustomers(items);

        if (!customerSearch.trim()) {
          const walkIn = items.find(
            (customer) => customer.isWalkIn
          );

          if (walkIn) {
            setSelectedCustomer((current) => current || walkIn);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCustomerError(parseError(err).message);
        }
      } finally {
        if (!cancelled) setCustomerLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [customerSearch]);

  // ============================================================
  // SEARCH PRODUCTS
  // ============================================================

  useEffect(() => {
    const term = search.trim();

    if (!term) {
      setProducts([]);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError('');

        const response = await api.get('/products', {
          params: {
            q: term,
            page: 1,
            limit: 20,
          },
        });

        if (!cancelled) {
          setProducts(response.data.items || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(parseError(err).message);
          setProducts([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // ============================================================
  // ADD PRODUCT TO CART
  // ============================================================

  const addToCart = (product) => {
    if (Number(product.currentStock) < 1) return;

    setCart((current) => {
      const existing = current.find(
        (item) => item.id === product.id
      );

      if (existing) {
        if (
          Number(existing.quantity) + 1 > Number(product.currentStock)
        ) {
          return current;
        }

        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: Number(item.quantity) + 1 }
            : item
        );
      }

      return [
        ...current,
        {
          id: product.id,
          name: product.name,
          sku: product.sku,
          price: Number(product.salePrice),
          stock: Number(product.currentStock),
          quantity: 1,
        },
      ];
    });
  };

  // ============================================================
  // CHANGE PRODUCT QUANTITY
  // ============================================================

  const changeQuantity = (id, quantity) => {
    const value = Number(quantity);

    setCart((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              quantity: quantity === '' ? '' : Math.min(value, Math.floor(item.stock)),
            }
          : item
      )
    );
  };

  // ============================================================
  // REMOVE PRODUCT
  // ============================================================

  const removeFromCart = (id) => {
    setCart((current) =>
      current.filter((item) => item.id !== id)
    );
  };

  // ============================================================
  // BILLING CALCULATIONS
  // ============================================================

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  // Discount
  const discountValue = Number(discount);

  const validDiscountInput =
    Number.isFinite(discountValue) &&
    discountValue >= 0;

  const safeDiscountValue = validDiscountInput
    ? discountValue
    : 0;

  const hasDiscountAuthority = canApplyDiscount || !!approvalRequestId.trim();
  const discountAmount = hasDiscountAuthority
    ? discountType === 'percentage'
      ? (subtotal * safeDiscountValue) / 100
      : safeDiscountValue
    : 0;

  const validDiscount =
    validDiscountInput &&
    discountAmount <= subtotal &&
    (
      discountType !== 'percentage' ||
      safeDiscountValue <= 100
    );

  const finalTotal = validDiscount
    ? Math.max(0, subtotal - discountAmount)
    : subtotal;

  // Payment
  const paidAmount =
    amountReceived.trim() === ''
      ? finalTotal
      : Number(amountReceived);

  const validPaidAmount =
    Number.isFinite(paidAmount) &&
    paidAmount >= 0 &&
    paidAmount <= finalTotal;

  const balanceDue = validPaidAmount
    ? Math.max(0, finalTotal - paidAmount)
    : 0;

  // Customer credit
  const availableCredit = Number(
    selectedCustomer?.availableCredit || 0
  );

  const isCreditSale = balanceDue > 0;

  const creditAllowed =
    !isCreditSale ||
    (
      canSellOnCredit &&
      !!selectedCustomer &&
      !selectedCustomer.isWalkIn &&
      balanceDue <= availableCredit
    );

  const jazzCashPaymentValid = paymentMethod !== 'jazzcash_manual' || (
    canReceivePayment &&
    paidAmount > 0 &&
    jazzCashReference.trim().length >= 5 &&
    jazzCashReference.trim().length <= 100 &&
    jazzCashVerified
  );

  const paymentValid =
    validDiscount &&
    validPaidAmount &&
    creditAllowed &&
    jazzCashPaymentValid;

  const saleReady =
    cart.length > 0 && cart.every(item => Number.isSafeInteger(item.quantity) && item.quantity > 0) &&
    !!selectedCustomer &&
    paymentValid;

  // ============================================================
  // COMPLETE SALE - BACKEND API
  // ============================================================

  const completeSale = async () => {
    if (!saleReady || submittingSale) return;

    if (paymentMethod === 'jazzcash_manual' && !canReceivePayment) {
      setError(tr('You do not have permission to receive or verify JazzCash payments.'));
      return;
    }

    try {
      setSubmittingSale(true);
      setError('');

      const payload = {
        customerId: selectedCustomer.id,

        items: cart.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
        })),

        discountType,
        discount: hasDiscountAuthority
          ? safeDiscountValue
          : 0,
        approvalRequestId: !canApplyDiscount && approvalRequestId.trim() ? approvalRequestId.trim() : undefined,

        paidAmount,

        paymentMethod:
          paidAmount > 0
            ? paymentMethod
            : undefined,
        paymentReference: paymentMethod === 'jazzcash_manual' && paidAmount > 0
          ? jazzCashReference.trim()
          : undefined,
        paymentVerified: paymentMethod === 'jazzcash_manual' && paidAmount > 0
          ? jazzCashVerified
          : undefined,
      };

      const response = await api.post('/sales', payload);

      setCompletedSale(response.data);

      // Reset billing after successful sale
      setCart([]);
      setSearch('');
      setProducts([]);
      setDiscount('0');
      setDiscountType('amount');
      setAmountReceived('');
      setPaymentMethod('cash');
      setJazzCashReference('');
      setJazzCashVerified(false);

      // Refresh selected customer's account information
      if (selectedCustomer && !selectedCustomer.isWalkIn) {
        try {
          const customerResponse = await api.get(
            `/customers/${selectedCustomer.id}`
          );

          setSelectedCustomer(customerResponse.data);
        } catch {
          // Receipt remains available even if refresh fails.
        }
      }
    } catch (err) {
      setError(
        parseError(err).message ||
        tr('Unable to complete sale. Please try again.')
      );
    } finally {
      setSubmittingSale(false);
    }
  };

  // ============================================================
  // PAGE
  // ============================================================

  return (
    <div className="space-y-6">

      {/* PAGE HEADER */}
      <PageHeader title={tr('Point of Sale')} subtitle={tr('Search spare parts and prepare customer billing.')} />

      {/* CUSTOMER SELECTION */}
      <div className="pos-section rounded-xl border border-line bg-panel p-4">
        <h2 className="mb-3 text-lg font-bold text-ink">
          {tr('Customer Details')}
        </h2>

        <label className="mb-2 block text-sm font-medium text-ink-2">
          {tr('Search Customer')}
        </label>

        <input
          value={customerSearch}
          onChange={(e) => setCustomerSearch(e.target.value)}
          placeholder={tr('Search by customer name, phone or code...')}
          className="w-full rounded-lg border border-field px-4 py-3 outline-none focus:border-orange-500"
        />

        {customerLoading && customerSearch.trim() && (
          <div className="mt-2 text-center">
            <Binoculars />
            <p className="text-sm text-muted">{tr('Loading customers...')}</p>
          </div>
        )}

        {customerError && (
          <p className="mt-2 text-sm text-bad-fg">
            {customerError}
          </p>
        )}

        {customerSearch.trim() && customers.length > 0 && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-line">
            {customers.map((customer) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => {
                  setSelectedCustomer(customer);
                  setCustomerSearch('');
                  setAmountReceived('');
                }}
                className="flex w-full items-center justify-between border-b border-line p-3 text-start hover:bg-info-bg"
              >
                <span>
                  <span className="block font-medium text-ink">
                    {customer.name}
                  </span>

                  <span className="text-xs text-muted">
                    {customer.code} · {customer.phone || tr('No phone')}
                  </span>
                </span>

                <span className="text-xs capitalize text-muted">
                  {customer.isWalkIn
                    ? tr('Walk-in')
                    : customer.customerType}
                </span>
              </button>
            ))}
          </div>
        )}

        {customerSearch.trim() &&
          !customerLoading &&
          customers.length === 0 &&
          !customerError && (
            <p className="mt-2 text-sm text-muted">
              {tr('No customers found.')}
            </p>
          )}

        {/* SELECTED CUSTOMER */}
        {selectedCustomer && (
          <div className="mt-4 rounded-lg border border-info-line bg-info-bg p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase text-muted">
                  {tr('Selected Customer')}
                </p>

                <h3 className="mt-1 font-bold text-ink">
                  {selectedCustomer.name}
                </h3>

                <p className="text-sm text-muted">
                  {selectedCustomer.code}
                  {selectedCustomer.phone
                    ? ` · ${selectedCustomer.phone}`
                    : ''}
                </p>

                <p className="mt-1 text-sm capitalize text-muted">
                  {tr('Type:')}{' '}
                  {selectedCustomer.isWalkIn
                    ? tr('Walk-in')
                    : selectedCustomer.customerType}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(null);
                  setAmountReceived('');
                }}
                className="text-sm font-medium text-info-fg hover:underline"
              >
                {tr('Change Customer')}
              </button>
            </div>

            {!selectedCustomer.isWalkIn && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-panel p-3">
                  <p className="text-xs text-muted">
                    {tr('Outstanding Balance')}
                  </p>

                  <p className="mt-1 font-bold text-ink">
                    Rs. {money(selectedCustomer.balance)}
                  </p>
                </div>

                <div className="rounded-lg bg-panel p-3">
                  <p className="text-xs text-muted">
                    {tr('Available Credit')}
                  </p>

                  <p className="mt-1 font-bold text-ink">
                    Rs. {money(selectedCustomer.availableCredit)}
                  </p>
                  <div className="mt-2"><CreditFuel customer={selectedCustomer} compact /></div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PRODUCT SEARCH AND CART */}
      <div className="pos-section grid grid-cols-1 gap-6 lg:grid-cols-3">

        {/* PRODUCT SEARCH */}
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-line bg-panel p-4">
            <label className="mb-2 block text-sm font-medium text-ink-2">
              {tr('Search Product')}
            </label>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('Product name, SKU, barcode or part number...')}
              className="w-full rounded-lg border border-field px-4 py-3 outline-none focus:border-orange-500"
            />

            {loading && (
              <p className="mt-3 text-sm text-muted">
                {tr('Searching products...')}
              </p>
            )}

            {error && (
              <p className="mt-3 text-sm text-bad-fg">
                {error}
              </p>
            )}
          </div>

          {/* PRODUCT RESULTS */}
          <div className="space-y-3">
            {products.map((product) => (
              <div
                key={product.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-panel p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <h3 className="font-semibold text-ink">
                    {product.name}
                  </h3>

                  <p className="mt-1 text-sm text-muted">
                    {tr('SKU: {v0}', { v0: product.sku })}
                  </p>

                  <p className="text-sm text-muted">
                    {tr('Stock: {v0}', { v0: product.currentStock })}{' '}
                    {product.unit?.name || ''}
                  </p>

                  <p className="mt-1 font-semibold text-info-fg">
                    Rs. {money(product.salePrice)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => addToCart(product)}
                  disabled={Number(product.currentStock) < 1}
                  className="rounded-lg bg-orange-500 px-4 py-2 font-medium text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {Number(product.currentStock) < 1
                    ? tr('Out of Stock')
                    : tr('Add to Cart')}
                </button>
              </div>
            ))}
          </div>

          {!search.trim() && (
            <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-line bg-panel p-6 text-center">
              <Mascot />

              <h2 className="mt-3 font-semibold text-ink-2">
                {tr('Search products to start a sale')}
              </h2>

              <p className="mt-1 text-sm text-muted">
                {tr('Search by name, SKU, barcode or part number.')}
              </p>
            </div>
          )}

          {!loading &&
            search.trim() &&
            products.length === 0 &&
            !error && (
              <p className="rounded-xl bg-panel p-5 text-center text-sm text-muted">
                {tr('No products found.')}
              </p>
            )}
        </div>

        {/* CART AND BILLING */}
        <div className="h-fit rounded-xl border border-line bg-panel p-4">
          <h2 className="mb-4 text-lg font-bold text-ink">
            {tr('Current Sale')}
          </h2>

          {/* CART ITEMS */}
          <div className="mb-4 space-y-3">
            {cart.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted">
                <Trolley />
                <p className="mt-2">{tr('Cart is empty')}</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="border-b border-line pb-3"
                >
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">
                        {item.name}
                      </p>

                      <p className="text-xs text-muted">
                        {item.sku}
                      </p>

                      <p className="text-sm text-muted">
                        {tr('Rs. {v0} each', { v0: money(item.price) })}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      className="text-sm text-bad-fg"
                    >
                      {tr('Remove')}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <QuantityInput
                      aria-label={tr('Quantity of {v0}', { v0: item.name })}
                      value={item.quantity}
                      onChange={(e) =>
                        changeQuantity(item.id, e.target.value)
                      }
                      className="w-20 rounded-lg border border-field px-2 py-1"
                    />

                    <span className="font-semibold">
                      Rs. {money(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* DISCOUNT */}
          <div className="border-t border-line pt-4">
            <h3 className="mb-3 font-semibold text-ink">
              {tr('Discount')}
            </h3>

            {canApplyDiscount ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-sm text-muted">
                    {tr('Discount Type')}
                  </label>

                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value)}
                    className="w-full rounded-lg border border-field px-3 py-2 outline-none focus:border-orange-500"
                  >
                    <option value="amount">
                      {tr('Fixed Amount (Rs.)')}
                    </option>

                    <option value="percentage">
                      {tr('Percentage (%)')}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm text-muted">
                    {tr('Discount Value')}
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    disabled={cart.length === 0}
                    placeholder={tr('Enter discount')}
                    className="w-full rounded-lg border border-field px-3 py-2 outline-none focus:border-orange-500 disabled:bg-line-soft"
                  />
                </div>

                {!validDiscount && (
                  <p className="text-sm text-bad-fg">
                    {!validDiscountInput
                      ? tr('Enter a valid discount amount.')
                      : discountType === 'percentage' &&
                          safeDiscountValue > 100
                        ? tr('Percentage discount cannot exceed 100%.')
                        : tr('Discount cannot be greater than subtotal.')}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-line bg-subtle p-3">
                <p className="text-sm text-muted">{tr('A manager must approve the discount first. Request approval from Business Insights, then enter the approved values and request ID here.')}</p>
                <div>
                  <label className="mb-1 block text-sm text-muted">{tr('Approved discount type')}</label>
                  <select value={discountType} onChange={e=>setDiscountType(e.target.value)} className="w-full rounded-lg border border-field bg-panel px-3 py-2"><option value="amount">{tr('Fixed Amount (Rs.)')}</option><option value="percentage">{tr('Percentage (%)')}</option></select>
                </div>
                <div>
                  <label className="mb-1 block text-sm text-muted">{tr('Approved discount value')}</label>
                  <input type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)} className="w-full rounded-lg border border-field bg-panel px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-sm text-muted">{tr('Manager approval request ID')}</label>
                  <input value={approvalRequestId} onChange={e=>setApprovalRequestId(e.target.value)} placeholder={tr('Paste approved request ID')} className="w-full rounded-lg border border-field bg-panel px-3 py-2" />
                </div>
              </div>
            )}
          </div>

          {/* PAYMENT */}
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="mb-3 font-semibold text-ink">
              {tr('Payment Details')}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm text-muted">
                  {tr('Payment Method')}
                </label>

                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-field px-3 py-2 outline-none focus:border-orange-500"
                >
                  <option value="cash">{tr('Cash')}</option>
                  {canReceivePayment && (
                    <option value="jazzcash_manual">
                      {tr('JazzCash (Personal Account — Manual Verification)')}
                    </option>
                  )}
                </select>
                {!canReceivePayment && (
                  <p className="mt-2 text-xs text-muted">
                    {tr('You do not have permission to receive or verify JazzCash payments.')}
                  </p>
                )}
              </div>

              {paymentMethod === 'jazzcash_manual' && (
                <div className="space-y-3 rounded-lg border border-warn-line bg-warn-bg p-3">
                  <div>
                    <p className="font-semibold text-ink">{tr('Personal JazzCash Transfer')}</p>
                    <p className="mt-1 text-xs text-muted">{tr('Ask the customer to transfer the amount, then verify the incoming transaction in your own JazzCash app before completing this sale.')}</p>
                  </div>
                  <JazzCashAccount />
                  <div>
                    <label className="mb-1 block text-sm text-ink-2">{tr('Transaction ID / Reference')}</label>
                    <input value={jazzCashReference} onChange={(e) => { setJazzCashReference(e.target.value); setJazzCashVerified(false); }} maxLength={100} placeholder={tr('Enter reference shown in your JazzCash transaction history')} className="w-full rounded-lg border border-field px-3 py-2 outline-none focus:border-orange-500" />
                  </div>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" checked={jazzCashVerified} onChange={(e) => setJazzCashVerified(e.target.checked)} className="mt-1" />
                    <span>{tr('I personally checked my JazzCash account transaction history and confirmed that the money has been received. Customer screenshot/SMS alone is not proof.')}</span>
                  </label>
                  {!jazzCashVerified && <p className="text-xs font-medium text-bad-fg">{tr('You must verify the incoming credit in the JazzCash app before completing this sale.')}</p>}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm text-muted">
                  {tr('Amount Received (Rs.)')}
                </label>

                <input
                  type="number"
                  min="0"
                  max={finalTotal}
                  step="0.01"
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(e.target.value)}
                  placeholder={money(finalTotal)}
                  className="w-full rounded-lg border border-field px-3 py-2 outline-none focus:border-orange-500"
                />

                <p className="mt-1 text-xs text-muted">
                  {tr('Leave blank to record full payment.')}
                </p>
              </div>

              <div className="rounded-lg bg-subtle p-3">
                <div className="flex justify-between text-sm">
                  <span>{tr('Amount Received')}</span>

                  <span className="font-semibold">
                    Rs. {money(validPaidAmount ? paidAmount : 0)}
                  </span>
                </div>

                <div className="mt-2 flex justify-between text-sm">
                  <span>{tr('Unpaid amount')}</span>

                  <span className="font-semibold text-info-fg">
                    Rs. {money(balanceDue)}
                  </span>
                </div>

                {isCreditSale && canSellOnCredit && selectedCustomer && !selectedCustomer.isWalkIn && (
                  <div className="mt-3 border-t border-line pt-3">
                    <CreditFuel customer={selectedCustomer} change={balanceDue} title={tr('Credit after sale')} />
                  </div>
                )}
                {isCreditSale && !canSellOnCredit && (
                  <p className="mt-2 text-sm text-bad-fg">
                    {tr('You do not have permission to sell on credit.')}
                  </p>
                )}

                {isCreditSale &&
                  canSellOnCredit &&
                  !selectedCustomer && (
                    <p className="mt-2 text-sm text-bad-fg">
                      {tr('Please select a customer for credit sale.')}
                    </p>
                  )}

                {isCreditSale &&
                  selectedCustomer?.isWalkIn && (
                    <p className="mt-2 text-sm text-bad-fg">
                      {tr('Credit sale is not allowed for a walk-in customer.')}
                    </p>
                  )}

                {isCreditSale &&
                  selectedCustomer &&
                  !selectedCustomer.isWalkIn &&
                  balanceDue > availableCredit && (
                    <p className="mt-2 text-sm text-bad-fg">
                      {tr('The customer does not have enough available credit.')}
                    </p>
                  )}

                {!validPaidAmount && (
                  <p className="mt-2 text-sm text-bad-fg">
                    {tr('The received amount must be valid and cannot be more than the total.')}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* FINAL TOTALS */}
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            <div className="flex justify-between font-semibold">
              <span>{tr('Subtotal')}</span>
              <span>Rs. {money(subtotal)}</span>
            </div>

            <div className="flex justify-between text-sm text-muted">
              <span>{tr('Discount')}</span>

              <span className="text-bad-fg">
                {tr('- Rs. {v0}', { v0: money(discountAmount) })}
              </span>
            </div>

            <div className="flex justify-between text-lg font-bold">
              <span>{tr('Final Total')}</span>

              <span className="text-info-fg">
                Rs. {money(finalTotal)}
              </span>
            </div>
          </div>

          {/* COMPLETE SALE */}
          <button
            type="button"
            onClick={completeSale}
            disabled={!saleReady || submittingSale}
            className="mt-5 w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submittingSale
              ? tr('Processing Sale...')
              : tr('Complete Sale')}
          </button>

          {!selectedCustomer && (
            <p className="mt-2 text-center text-xs text-muted">
              {tr('Select a customer to continue.')}
            </p>
          )}

          {error && (
            <p className="mt-3 rounded-lg bg-bad-bg p-3 text-sm text-bad-fg">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* SALE RECEIPT */}
      {completedSale && (
        <SaleReceipt
          sale={completedSale}
          celebrate
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
}
