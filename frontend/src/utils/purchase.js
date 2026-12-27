// Bill maths for the purchase entry screen. The SERVER repeats every calculation and is the authority;
// this only gives the cashier a live preview while typing.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v) => Number(v) || 0;

export function calcPurchaseTotals(lines, discount = 0, freight = 0, paid = 0) {
  const lineTotals = lines.map((l) => round2(num(l.quantity) * num(l.unitCost)));
  const subtotal = round2(lineTotals.reduce((sum, n) => sum + n, 0));
  const d = round2(num(discount));
  const f = round2(num(freight));
  const p = round2(num(paid));
  const total = round2(subtotal - d + f);
  return { lineTotals, subtotal, discount: d, freight: f, total, paid: p, balance: round2(total - p), discountTooHigh: d > subtotal, paidTooHigh: p > total };
}

export const PAYMENT_METHODS = [['CASH', 'Cash'], ['BANK', 'Bank transfer'], ['JAZZCASH', 'JazzCash'], ['EASYPAISA', 'Easypaisa']];
export const methodLabel = (m) => PAYMENT_METHODS.find(([v]) => v === m)?.[1] || m;
