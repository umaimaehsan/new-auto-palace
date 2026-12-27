/**
 * Removes secrets from anything that is about to be stored in the audit log
 * (Requirements section 5: "Do not save passwords, access tokens or other secrets").
 */
const SENSITIVE_FRAGMENTS = ['password', 'passwd', 'secret', 'token', 'hash', 'authorization', 'cookie', 'jwt', 'apikey', 'api_key'];
const SENSITIVE_EXACT = ['pin', 'otp', 'cvv'];

export const REDACTED = '[REDACTED]';

function isSensitiveKey(key: string): boolean {
  const k = key.toLowerCase();
  return SENSITIVE_EXACT.includes(k) || SENSITIVE_FRAGMENTS.some((f) => k.includes(f));
}

export function sanitizeForAudit<T = any>(value: T, depth = 0): T {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]' as any;
  if (value instanceof Date) return value.toISOString() as any;
  if (Array.isArray(value)) return value.map((v) => sanitizeForAudit(v, depth + 1)) as any;
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      out[k] = isSensitiveKey(k) ? REDACTED : sanitizeForAudit(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

/** Returns { field: { from, to } } for changed fields only - used for UPDATE entries. */
export function diffForAudit(before: Record<string, any>, after: Record<string, any>) {
  const changes: Record<string, { from: any; to: any }> = {};
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changes[key] = { from: before[key] ?? null, to: after[key] ?? null };
    }
  }
  return sanitizeForAudit(changes);
}
