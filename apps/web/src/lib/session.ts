import 'server-only';
import { cookies } from 'next/headers';
import { callGateway } from './gateway';
import {
  ACCESS_COOKIE,
  accessCookieOptions,
  KIDS_ACCESS_COOKIE,
  KIDS_REFRESH_COOKIE,
  kidsRefreshCookieOptions,
  REFRESH_COOKIE,
  refreshCookieOptions,
} from './session-cookies';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface Me {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  locale: 'ar' | 'en';
  roles: string[];
  emailVerified: boolean;
}

export async function storeSession(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, tokens.accessToken, accessCookieOptions(tokens.expiresIn));
  jar.set(REFRESH_COOKIE, tokens.refreshToken, refreshCookieOptions());
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

export async function accessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export async function refreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}

/** The signed-in user, or null. Tokens are kept fresh by the proxy before the page renders. */
export async function currentUser(): Promise<Me | null> {
  const token = await accessToken();
  if (!token) return null;
  const res = await callGateway<Me>('/me', { token });
  return res.ok ? res.data : null;
}

// ---------- kids space ----------

export interface ChildSelf {
  id: string;
  displayName: string;
  avatar: string;
  ageGroup: string | null;
  interests: string[];
}

export async function storeKidsSession(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  jar.set(KIDS_ACCESS_COOKIE, tokens.accessToken, accessCookieOptions(tokens.expiresIn));
  jar.set(KIDS_REFRESH_COOKIE, tokens.refreshToken, kidsRefreshCookieOptions());
}

export async function clearKidsSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(KIDS_ACCESS_COOKIE);
  jar.delete(KIDS_REFRESH_COOKIE);
}

export async function kidsRefreshToken(): Promise<string | undefined> {
  return (await cookies()).get(KIDS_REFRESH_COOKIE)?.value;
}

/** The signed-in child, or null. */
export async function currentChild(): Promise<ChildSelf | null> {
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  if (!token) return null;
  const res = await callGateway<ChildSelf>('/child/me', { token });
  return res.ok ? res.data : null;
}

/** Calls the gateway as the signed-in parent. */
export async function asParent<T>(path: string, init: { method?: string; body?: unknown } = {}) {
  return callGateway<T>(path, { ...init, token: await accessToken() });
}

/** Same as asParent, named for staff code. The services check permissions on every call. */
export const asStaff = asParent;

/**
 * The permissions inside the current access token, for showing or hiding admin menu items only.
 * Not a security check: every service verifies the token and its permissions on each call.
 */
export async function myPermissions(): Promise<string[]> {
  const token = await accessToken();
  if (!token) return [];
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as {
      perms?: unknown;
    };
    return Array.isArray(payload.perms)
      ? payload.perms.filter((p): p is string => typeof p === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Calls the gateway as the signed-in child (kids cookie). Child tokens only reach child routes. */
export async function asChild<T>(path: string, init: { method?: string; body?: unknown } = {}) {
  return callGateway<T>(path, { ...init, token: (await cookies()).get(KIDS_ACCESS_COOKIE)?.value });
}
