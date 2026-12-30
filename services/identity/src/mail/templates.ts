/**
 * Transactional emails for the identity flows, in Arabic (default) and English.
 * They stay here, sent directly over SMTP (ADR 0017): their one-time links must never sit in a
 * queue message or an outbox row. Everything else goes through the notifications service.
 */

export type MailLocale = 'ar' | 'en';

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(
  locale: MailLocale,
  heading: string,
  paragraphs: string[],
  button?: { label: string; url: string },
) {
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join('');
  const cta = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="background:#7E2A86;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(button.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;color:#6E6680;word-break:break-all" dir="ltr">${escapeHtml(button.url)}</p>`
    : '';
  return `<!doctype html><html lang="${locale}" dir="${dir}"><body style="margin:0;background:#FBFAFE;font-family:Tahoma,Arial,sans-serif;color:#241A33">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;text-align:${dir === 'rtl' ? 'right' : 'left'}">
<p style="color:#7E2A86;font-weight:700;font-size:18px;margin:0 0 24px">${locale === 'ar' ? 'مساقي كيدز' : 'MASAQY Kids'}</p>
<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(heading)}</h1>${body}${cta}
</div></body></html>`;
}

function text(heading: string, paragraphs: string[], url?: string) {
  return [heading, '', ...paragraphs, ...(url ? ['', url] : [])].join('\n');
}

export function verifyEmailMail(locale: MailLocale, name: string, url: string): RenderedMail {
  const t =
    locale === 'ar'
      ? {
          subject: 'فعّل حسابك في مساقي كيدز',
          heading: `أهلًا ${name}`,
          p: [
            'شكرًا لتسجيلك. اضغط الزر لتفعيل حسابك. الرابط صالح لمدة 24 ساعة.',
            'إذا لم تنشئ هذا الحساب، تجاهل هذه الرسالة.',
          ],
          button: 'فعّل الحساب',
        }
      : {
          subject: 'Activate your MASAQY Kids account',
          heading: `Hi ${name}`,
          p: [
            'Thanks for signing up. Use the button to activate your account. The link works for 24 hours.',
            "If you didn't create this account, ignore this email.",
          ],
          button: 'Activate account',
        };
  return {
    subject: t.subject,
    html: layout(locale, t.heading, t.p, { label: t.button, url }),
    text: text(t.heading, t.p, url),
  };
}

export function accountExistsMail(
  locale: MailLocale,
  name: string,
  loginUrl: string,
  resetUrl: string,
): RenderedMail {
  const t =
    locale === 'ar'
      ? {
          subject: 'لديك حساب في مساقي كيدز بالفعل',
          heading: `أهلًا ${name}`,
          p: [
            'حاول أحدهم إنشاء حساب جديد بهذا البريد، لكن لديك حساب بالفعل.',
            `يمكنك تسجيل الدخول من هنا: ${loginUrl}`,
            `نسيت كلمة المرور؟ أعد تعيينها من هنا: ${resetUrl}`,
          ],
        }
      : {
          subject: 'You already have a MASAQY Kids account',
          heading: `Hi ${name}`,
          p: [
            'Someone tried to sign up with this email, but you already have an account.',
            `Sign in here: ${loginUrl}`,
            `Forgot your password? Reset it here: ${resetUrl}`,
          ],
        };
  return { subject: t.subject, html: layout(locale, t.heading, t.p), text: text(t.heading, t.p) };
}

export function resetPasswordMail(locale: MailLocale, name: string, url: string): RenderedMail {
  const t =
    locale === 'ar'
      ? {
          subject: 'إعادة تعيين كلمة المرور',
          heading: `أهلًا ${name}`,
          p: [
            'طلبت إعادة تعيين كلمة المرور. الرابط صالح لمدة 30 دقيقة ويعمل مرة واحدة.',
            'إذا لم تطلب ذلك، تجاهل هذه الرسالة وكلمة مرورك لن تتغير.',
          ],
          button: 'اختر كلمة مرور جديدة',
        }
      : {
          subject: 'Reset your password',
          heading: `Hi ${name}`,
          p: [
            'You asked to reset your password. The link works once, for 30 minutes.',
            "If you didn't ask for this, ignore this email. Your password stays the same.",
          ],
          button: 'Choose a new password',
        };
  return {
    subject: t.subject,
    html: layout(locale, t.heading, t.p, { label: t.button, url }),
    text: text(t.heading, t.p, url),
  };
}

export function staffInviteMail(
  locale: MailLocale,
  name: string,
  roleLabel: string,
  url: string,
): RenderedMail {
  const t =
    locale === 'ar'
      ? {
          subject: 'دعوة للانضمام إلى فريق مساقي كيدز',
          heading: `أهلًا ${name}`,
          p: [
            `تمت دعوتك للانضمام إلى منصة مساقي كيدز بصفة: ${roleLabel}.`,
            'اختر كلمة مرور لتفعيل حسابك. الرابط صالح لمدة 72 ساعة.',
          ],
          button: 'فعّل حسابك',
        }
      : {
          subject: "You're invited to the MASAQY Kids team",
          heading: `Hi ${name}`,
          p: [
            `You've been invited to MASAQY Kids as: ${roleLabel}.`,
            'Choose a password to activate your account. The link works for 72 hours.',
          ],
          button: 'Activate your account',
        };
  return {
    subject: t.subject,
    html: layout(locale, t.heading, t.p, { label: t.button, url }),
    text: text(t.heading, t.p, url),
  };
}

export const ROLE_LABELS: Record<MailLocale, Record<string, string>> = {
  ar: { ADMIN: 'مدير', TRAINER: 'مدرب' },
  en: { ADMIN: 'Administrator', TRAINER: 'Trainer' },
};
