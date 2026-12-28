import { round2 } from '../common/utils/money';

/** Allocate the discounted invoice total in cents, exactly once in stable order. */
export function allocateNetLineTotals(total: number, items: { id: string; lineTotal: number }[]): Map<string, number> {
  const ordered = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const gross = ordered.reduce((sum, item) => sum + Math.round(Number(item.lineTotal) * 100), 0);
  const net = Math.round(total * 100);
  let cumulativeGross = 0;
  let allocated = 0;
  const values = new Map<string, number>();
  for (const item of ordered) {
    cumulativeGross += Math.round(Number(item.lineTotal) * 100);
    const cumulativeNet = gross > 0 ? Math.round(net * cumulativeGross / gross) : 0;
    values.set(item.id, (cumulativeNet - allocated) / 100);
    allocated = cumulativeNet;
  }
  return values;
}

/** Use cumulative refunded value, not independent rounding on each small return. */
export function refundLineValue(netLineTotal: number, soldQuantity: number, returnedQuantity: number, returnedAmount: number, newQuantity: number): number {
  const target = round2(netLineTotal * Math.min(1, (returnedQuantity + newQuantity) / soldQuantity));
  return round2(Math.max(0, target - returnedAmount));
}
