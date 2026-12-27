import { round2 } from '../common/utils/money';

/**
 * Weighted-average cost (Step-3 design, default costing method).
 *   new_avg = (old_qty * old_cost + new_qty * new_cost) / (old_qty + new_qty)
 * Example: 10 pcs at Rs. 100 + 10 pcs bought at Rs. 120  ->  (1000 + 1200) / 20 = Rs. 110.
 *
 * - old_qty = 0: nothing on the shelf, so the new cost simply becomes the cost.
 * - old_cost = 0 with stock on the shelf: the cost was never entered (stock staff cannot see or set cost),
 *   so averaging with 0 would make the cost wrongly low. The new cost is used instead.
 */
export function weightedAverageCost(oldQty: number, oldCost: number, newQty: number, newCost: number): number {
  if (oldQty <= 0 || oldCost <= 0) return round2(newCost);
  return round2((oldQty * oldCost + newQty * newCost) / (oldQty + newQty));
}

/**
 * The reverse of the formula above. Used when a purchase is cancelled: take the cancelled goods out of the
 * stock value and spread what is left over the remaining quantity. If nothing remains, the cost is kept.
 */
export function removeFromAverageCost(currentQty: number, currentCost: number, removedQty: number, removedCost: number): number {
  const remaining = currentQty - removedQty;
  if (remaining <= 0) return currentCost;
  const value = (currentQty * currentCost - removedQty * removedCost) / remaining;
  return value < 0 ? currentCost : round2(value);
}
