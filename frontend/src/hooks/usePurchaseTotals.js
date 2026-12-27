import { useMemo } from 'react';
import { calcPurchaseTotals } from '../utils/purchase';

/** Custom hook: live totals of the bill being typed. Recalculates only when an input changes. */
export function usePurchaseTotals(lines, discount, freight, paid) {
  return useMemo(() => calcPurchaseTotals(lines, discount, freight, paid), [lines, discount, freight, paid]);
}
