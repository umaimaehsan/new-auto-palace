import { removeFromAverageCost, weightedAverageCost } from './costing';
import { lineTotal, round2 } from '../common/utils/money';

describe('weightedAverageCost', () => {
  it('averages old and new stock (10 @ 100 + 10 @ 120 = 110)', () => {
    expect(weightedAverageCost(10, 100, 10, 120)).toBe(110);
  });
  it('weights by quantity (30 @ 100 + 10 @ 140 = 110)', () => {
    expect(weightedAverageCost(30, 100, 10, 140)).toBe(110);
  });
  it('uses the new cost when the shelf was empty', () => {
    expect(weightedAverageCost(0, 999, 5, 250)).toBe(250);
  });
  it('uses the new cost when the old cost was never entered', () => {
    expect(weightedAverageCost(8, 0, 2, 500)).toBe(500);
  });
  it('rounds to 2 decimals', () => {
    expect(weightedAverageCost(3, 100, 4, 101)).toBe(100.57);
  });
});

describe('removeFromAverageCost', () => {
  it('undoes the average after a cancelled purchase (20 @ 110, remove 10 @ 120 -> 100)', () => {
    expect(removeFromAverageCost(20, 110, 10, 120)).toBe(100);
  });
  it('keeps the cost when nothing remains', () => {
    expect(removeFromAverageCost(10, 120, 10, 120)).toBe(120);
  });
});

describe('money helpers', () => {
  it('rounds without floating-point noise', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(lineTotal(3, 19.99)).toBe(59.97);
    expect(lineTotal(2.5, 10.01)).toBe(25.03);
  });
});
