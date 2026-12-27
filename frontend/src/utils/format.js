const pkr = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** 12500 -> "Rs. 12,500" (PKR, SRS 3.3). */
export const formatPKR = (n) => `Rs. ${pkr.format(Number(n) || 0)}`;
export const formatNumber = (n) => pkr.format(Number(n) || 0);

/** Keeps an English date in the right order inside right-to-left (Urdu) text. */
export const ltr = (text) => (typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? `\u2066${text}\u2069` : text);

export function formatDateTime(value) {
  if (!value) return '—';
  return ltr(new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }));
}

export function timeAgo(value) {
  if (!value) return 'Never';
  const s = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return 'Just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d} day${d > 1 ? 's' : ''} ago` : formatDateTime(value);
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';

/** Client-side counterpart of the backend password rule (backend remains the authority). */
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
export const PASSWORD_HINT = 'At least 8 characters with a letter and a number.';

export function generatePassword(length = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  let out = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  if (!/\d/.test(out)) out = out.slice(0, -1) + '7';
  if (!/[A-Za-z]/.test(out)) out = 'k' + out.slice(1);
  return out;
}
