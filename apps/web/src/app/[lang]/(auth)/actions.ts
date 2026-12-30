'use server';

import { redirect } from 'next/navigation';
import { callGateway, type Problem } from '@/lib/gateway';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { toE164 } from '@/lib/phone';
import {
  clearKidsSession,
  clearSession,
  kidsRefreshToken,
  refreshToken,
  storeSession,
  type SessionTokens,
} from '@/lib/session';
import { safeNext } from '@/lib/session-cookies';

export interface FormState {
  status: 'idle' | 'error' | 'success';
  message?: string;
  /** machine code, e.g. EMAIL_NOT_VERIFIED (lets the form offer "resend") */
  code?: string;
  fieldErrors?: Record<string, string>;
  /** typed values to put back after an error (never passwords) */
  values?: Record<string, string>;
}

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
};

async function context(fd: FormData): Promise<{ lang: Locale; t: Dictionary['auth'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).auth };
}

function errorFor(t: Dictionary['auth'], problem: Problem): FormState {
  const code = problem.code && problem.code in t.errors ? problem.code : undefined;
  return {
    status: 'error',
    code,
    message: code ? t.errors[code as keyof Dictionary['auth']['errors']] : t.errors.GENERIC,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- sign in / out ----------

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const { lang, t } = await context(fd);
  const email = str(fd, 'email').toLowerCase();
  const password = typeof fd.get('password') === 'string' ? (fd.get('password') as string) : '';
  if (!EMAIL.test(email) || !password) {
    return { status: 'error', message: t.errors.INVALID_CREDENTIALS, values: { email } };
  }

  const res = await callGateway<SessionTokens & { user: { roles: string[] } }>('/auth/login', {
    body: { email, password },
  });
  if (!res.ok) return { ...errorFor(t, res.problem), values: { email } };

  // a parent taking the device back closes any kids session on it
  const kidsRefresh = await kidsRefreshToken();
  if (kidsRefresh) await callGateway('/auth/logout', { body: { refreshToken: kidsRefresh } });
  await clearKidsSession();
  await storeSession(res.data);
  const next = str(fd, 'next');
  const roles = res.data.user.roles;
  const home = roles.includes('ADMIN')
    ? `/${lang}/admin`
    : roles.includes('TRAINER')
      ? `/${lang}/trainer`
      : roles.includes('PARENT')
        ? `/${lang}/parent`
        : `/${lang}/account`;
  redirect(next ? safeNext(next, lang) : home);
}

export async function logoutAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const token = await refreshToken();
  if (token) await callGateway('/auth/logout', { body: { refreshToken: token } });
  await clearSession();
  redirect(`/${lang}/login`);
}

// ---------- sign up ----------

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const { lang, t } = await context(fd);
  const name = str(fd, 'name');
  const email = str(fd, 'email').toLowerCase();
  const phoneRaw = str(fd, 'phone');
  const password = (fd.get('password') as string | null) ?? '';
  const confirm = (fd.get('confirmPassword') as string | null) ?? '';
  const values = { name, email, phone: phoneRaw };

  const fieldErrors: Record<string, string> = {};
  if (name.length < 2) fieldErrors.name = t.errors.nameRequired;
  if (!EMAIL.test(email)) fieldErrors.email = t.errors.emailInvalid;
  const phone = toE164(phoneRaw);
  if (!phone) fieldErrors.phone = t.errors.phoneInvalid;
  if (password.length < 10 || !/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
    fieldErrors.password = t.errors.WEAK_PASSWORD;
  }
  if (password !== confirm) fieldErrors.confirmPassword = t.errors.passwordMismatch;
  if (fd.get('acceptTerms') !== 'on' || fd.get('acceptPrivacy') !== 'on') {
    fieldErrors.consent = t.errors.termsRequired;
  }
  if (Object.keys(fieldErrors).length) return { status: 'error', fieldErrors, values };

  const res = await callGateway('/auth/register', {
    body: { name, email, phone, password, acceptTerms: true, acceptPrivacy: true, locale: lang },
  });
  if (!res.ok) {
    if (res.problem.code === 'WEAK_PASSWORD') {
      return { status: 'error', fieldErrors: { password: t.errors.WEAK_PASSWORD }, values };
    }
    return { ...errorFor(t, res.problem), values };
  }
  redirect(`/${lang}/check-email`);
}

export async function resendVerificationAction(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await context(fd);
  const email = str(fd, 'email').toLowerCase();
  if (!EMAIL.test(email)) return { status: 'error', fieldErrors: { email: t.errors.emailInvalid } };
  const res = await callGateway('/auth/resend-verification', { body: { email } });
  if (!res.ok) return errorFor(t, res.problem);
  return { status: 'success', message: t.checkEmail.resent };
}

export async function verifyEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await context(fd);
  const token = str(fd, 'token');
  if (!token) return { status: 'error', message: t.verify.missing };
  const res = await callGateway('/auth/verify-email', { body: { token } });
  if (!res.ok) return errorFor(t, res.problem);
  return { status: 'success', message: t.verify.done };
}

// ---------- passwords ----------

export async function forgotPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await context(fd);
  const email = str(fd, 'email').toLowerCase();
  if (!EMAIL.test(email))
    return { status: 'error', fieldErrors: { email: t.errors.emailInvalid }, values: { email } };
  const res = await callGateway('/auth/forgot-password', { body: { email } });
  if (!res.ok) return { ...errorFor(t, res.problem), values: { email } };
  return { status: 'success', message: t.forgot.sent };
}

export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await context(fd);
  const token = str(fd, 'token');
  const password = (fd.get('password') as string | null) ?? '';
  const confirm = (fd.get('confirmPassword') as string | null) ?? '';
  if (!token) return { status: 'error', message: t.verify.missing };
  if (password !== confirm)
    return { status: 'error', fieldErrors: { confirmPassword: t.errors.passwordMismatch } };

  const res = await callGateway('/auth/reset-password', { body: { token, password } });
  if (!res.ok) {
    if (res.problem.code === 'WEAK_PASSWORD') {
      return { status: 'error', fieldErrors: { password: t.errors.WEAK_PASSWORD } };
    }
    return errorFor(t, res.problem);
  }
  return { status: 'success', message: t.reset.done };
}
