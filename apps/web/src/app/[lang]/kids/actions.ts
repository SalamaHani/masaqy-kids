'use server';

import { redirect } from 'next/navigation';
import { PIN_LENGTH } from '@masaqy/contracts';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import {
  clearKidsSession,
  clearSession,
  kidsRefreshToken,
  refreshToken,
  storeKidsSession,
  type SessionTokens,
} from '@/lib/session';

export interface KidsLoginState {
  status: 'idle' | 'error';
  message?: string;
  username?: string;
}

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
};

function langOf(fd: FormData): Locale {
  const raw = str(fd, 'lang');
  return isLocale(raw) ? raw : 'ar';
}

export async function kidsLoginAction(_: KidsLoginState, fd: FormData): Promise<KidsLoginState> {
  const lang = langOf(fd);
  const t = (await getDictionary(lang)).kids.login.errors;
  const username = str(fd, 'username').toLowerCase();
  const pin = fd.getAll('pin').filter((v): v is string => typeof v === 'string');
  if (!/^[a-z]+-[a-z]+-[0-9]{2,4}$/.test(username) || pin.length !== PIN_LENGTH) {
    return { status: 'error', message: t.INVALID_CREDENTIALS, username };
  }

  const res = await callGateway<SessionTokens>('/auth/child-login', { body: { username, pin } });
  if (!res.ok) {
    const code = res.problem.code as keyof typeof t | undefined;
    return { status: 'error', message: (code && t[code]) || t.GENERIC, username };
  }
  // One mode per device: a child signing in ends any adult session here,
  // so the child cannot open the parent area from this browser.
  const adultRefresh = await refreshToken();
  if (adultRefresh) await callGateway('/auth/logout', { body: { refreshToken: adultRefresh } });
  await clearSession();
  await storeKidsSession(res.data);
  redirect(`/${lang}/kids`);
}

export async function kidsExitAction(fd: FormData): Promise<void> {
  const lang = langOf(fd);
  const token = await kidsRefreshToken();
  if (token) await callGateway('/auth/logout', { body: { refreshToken: token } });
  await clearKidsSession();
  redirect(`/${lang}/kids/login`);
}
