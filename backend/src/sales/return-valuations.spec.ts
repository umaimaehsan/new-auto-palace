import { allocateNetLineTotals, refundLineValue } from './return-valuations';

describe('return valuation', () => {
  it('allocates the whole discounted invoice exactly once, regardless of input order', () => {
    const items = [{ id: 'b', lineTotal: 0.01 }, { id: 'a', lineTotal: 0.01 }, { id: 'c', lineTotal: 0.01 }];
    const allocated = allocateNetLineTotals(0.02, items);
    expect([...allocated]).toEqual([...allocateNetLineTotals(0.02, [...items].reverse())]);
    expect(Math.round([...allocated.values()].reduce((a,b)=>a+b,0)*100)).toBe(2);
  });
  it('does not over-refund an invoice split across several small returns', () => {
    let paid = 0;
    const values = [0, 1, 2].map(returned => {
      const amount = refundLineValue(0.02, 3, returned, paid, 1);
      paid += amount;
      return amount;
    });
    expect(values).toEqual([0.01, 0, 0.01]);
    expect(paid).toBe(0.02);
  });
  it('does not pay more for a fully discounted or previously over-refunded line', () => {
    expect(refundLineValue(0, 3, 0, 0, 1)).toBe(0);
    expect(refundLineValue(0.02, 3, 2, 0.03, 1)).toBe(0);
  });
});
