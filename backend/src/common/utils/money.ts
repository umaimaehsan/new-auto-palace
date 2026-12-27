// Money helpers. The database stores DECIMAL(.., 2); the server always rounds to 2 decimals
// before saving so a total never carries floating-point noise like 0.30000000000000004.
export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

// Price of one bill line: quantity (up to 3 decimals) x unit cost, rounded to paisa.
export const lineTotal = (quantity: number, unitCost: number): number => round2(quantity * unitCost);

// Today's date as YYYY-MM-DD in the shop's timezone (Pakistan), not the server's timezone.
export function todayInShop(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}
