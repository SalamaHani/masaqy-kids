import { escapeHtml, verifyEmailMail } from '../mail/templates';
import { checkPasswordPolicy } from './password.service';
import { parseRefreshToken } from './session.service';

describe('checkPasswordPolicy', () => {
  it('accepts a long password with letters and numbers (Arabic letters too)', () => {
    expect(checkPasswordPolicy('Strong-pass-2026')).toEqual([]);
    expect(checkPasswordPolicy('كلمةمرورقوية2026')).toEqual([]);
  });

  it('lists every broken rule', () => {
    expect(checkPasswordPolicy('abc')).toEqual(
      expect.arrayContaining(['at least 10 characters', 'at least one number']),
    );
    expect(checkPasswordPolicy('1234567890')).toEqual(
      expect.arrayContaining(['at least one letter', 'not a common password']),
    );
  });

  it('rejects passwords containing the email name', () => {
    expect(checkPasswordPolicy('saraahmed2026', { email: 'saraahmed@example.com' })).toContain(
      'must not contain your email',
    );
  });
});

describe('parseRefreshToken', () => {
  const id = '3f2b8c1e-1d2a-4b3c-9d4e-5f6a7b8c9d0e';
  const secret = 'a'.repeat(43);

  it('splits a well-formed token', () => {
    expect(parseRefreshToken(`${id}.${secret}`)).toEqual({ sessionId: id, secret });
  });

  it.each(['', 'abc', `${id}`, `${id}.short`, `not-uuid.${secret}`, `${id}.${secret}.extra`])(
    'rejects %p',
    (t) => expect(parseRefreshToken(t)).toBeNull(),
  );
});

describe('email templates', () => {
  it('escape user-provided names (no HTML injection in emails)', () => {
    const mail = verifyEmailMail(
      'ar',
      '<img src=x onerror=alert(1)>',
      'https://x.test/ar/verify-email?token=t',
    );
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('&lt;img');
    expect(mail.html).toContain('dir="rtl"');
  });

  it('escapeHtml covers quotes', () => {
    expect(escapeHtml(`"'&<>`)).toBe('&quot;&#39;&amp;&lt;&gt;');
  });
});
