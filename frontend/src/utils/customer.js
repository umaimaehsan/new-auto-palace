// Small helpers for the customer screens (kept here so they are easy to test).

export const CUSTOMER_TYPES = [
  ['retail', 'Retail'],
  ['workshop', 'Workshop / Mechanic'],
  ['wholesale', 'Wholesale'],
];
export const TYPE_LABEL = Object.fromEntries(CUSTOMER_TYPES);
export const TYPE_BADGE = { retail: 'badge-neutral', workshop: 'badge-info', wholesale: 'badge-warning' };

// Same rule as the server: "0300-1234567", "0300 1234567" and "+92 300 1234567" are the same number.
export function normalizePhone(value) {
  let digits = String(value || '').replace(/[\s\-()]/g, '');
  if (digits.startsWith('+92')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('0092')) digits = `0${digits.slice(4)}`;
  else if (/^92\d{10}$/.test(digits)) digits = `0${digits.slice(2)}`;
  return digits;
}
export const isValidPhone = (value) => /^0\d{9,10}$/.test(normalizePhone(value));

// "03001234567" -> "0300-1234567" for display
export function formatPhone(phone) {
  if (!phone) return '—';
  return /^0\d{10}$/.test(phone) ? `${phone.slice(0, 4)}-${phone.slice(4)}` : phone;
}

// How much of the credit limit is used, and which colour to show.
// limit 0 = the customer has no credit at all.
export function creditUsage(balance, limit) {
  if (!(limit > 0)) return { percent: 0, tone: 'none', label: 'No credit' };
  const percent = Math.max(0, Math.round((balance / limit) * 1000) / 10);
  if (balance > limit) return { percent, tone: 'danger', label: 'Over limit' };
  if (percent >= 70) return { percent, tone: 'warning', label: 'Near limit' };
  return { percent, tone: 'ok', label: 'Within limit' };
}
export const TONE_BAR = { ok: 'bg-primary-container', warning: 'bg-warning', danger: 'bg-danger', none: 'bg-line' };
export const TONE_BADGE = { ok: 'badge-success', warning: 'badge-warning', danger: 'badge-danger', none: 'badge-neutral' };
