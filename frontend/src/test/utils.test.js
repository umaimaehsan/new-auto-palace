import { formatPKR, generatePassword, initials, PASSWORD_RULE, timeAgo } from '../utils/format';

describe('format utils', () => {
  it('formats PKR with thousands separators', () => {
    expect(formatPKR(26000)).toBe('Rs. 26,000');
    expect(formatPKR(0)).toBe('Rs. 0');
    expect(formatPKR('abc')).toBe('Rs. 0');
  });
  it('builds initials', () => {
    expect(initials('Malik Wajahat')).toBe('MW');
    expect(initials('')).toBe('?');
  });
  it('generated passwords satisfy the password rule', () => {
    for (let i = 0; i < 50; i++) expect(PASSWORD_RULE.test(generatePassword())).toBe(true);
  });
  it('password rule rejects weak values', () => {
    expect(PASSWORD_RULE.test('short1')).toBe(false);
    expect(PASSWORD_RULE.test('onlyletters')).toBe(false);
    expect(PASSWORD_RULE.test('12345678')).toBe(false);
    expect(PASSWORD_RULE.test('Good1234')).toBe(true);
  });
  it('timeAgo handles empty and recent values', () => {
    expect(timeAgo(null)).toBe('Never');
    expect(timeAgo(new Date())).toBe('Just now');
  });
});
