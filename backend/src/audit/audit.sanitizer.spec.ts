import { REDACTED, diffForAudit, sanitizeForAudit } from './audit.sanitizer';

describe('audit sanitizer', () => {
  it('redacts passwords, tokens, hashes and PINs at any depth', () => {
    const out = sanitizeForAudit({
      username: 'bilal', password: 'x', newPassword: 'y', accessToken: 'jwt', passwordHash: '$2a$..',
      nested: { pin: '1234', Authorization: 'Bearer abc', list: [{ apiKey: 'k', ok: 1 }] },
    });
    expect(out.password).toBe(REDACTED);
    expect(out.newPassword).toBe(REDACTED);
    expect(out.accessToken).toBe(REDACTED);
    expect(out.passwordHash).toBe(REDACTED);
    expect(out.nested.pin).toBe(REDACTED);
    expect(out.nested.Authorization).toBe(REDACTED);
    expect(out.nested.list[0].apiKey).toBe(REDACTED);
    expect(out.nested.list[0].ok).toBe(1);
    expect(out.username).toBe('bilal');
  });

  it('does not redact innocent fields that merely contain "pin"', () => {
    expect(sanitizeForAudit({ shipping: 'TCS', mapping: 'a' })).toEqual({ shipping: 'TCS', mapping: 'a' });
  });

  it('diff returns only changed fields', () => {
    expect(diffForAudit({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual({ b: { from: 2, to: 3 } });
  });
});
