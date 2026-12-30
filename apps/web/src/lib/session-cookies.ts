// Shared by the proxy (edge of the app) and server code. No secrets here, just names and options.

export const ACCESS_COOKIE = 'mk_at';
export const REFRESH_COOKIE = 'mk_rt';
export const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

const secure = process.env.NODE_ENV === 'production';

/** httpOnly: JavaScript in the page can never read the tokens (XSS cannot steal them). */
export function accessCookieOptions(expiresIn: number) {
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: expiresIn };
}

export function refreshCookieOptions() {
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: REFRESH_MAX_AGE };
}

/** Reads `exp` from a JWT without verifying it (the gateway verifies). Used only to decide when to refresh. */
export function tokenExpiresSoon(token: string | undefined, marginSeconds = 30): boolean {
  if (!token) return true;
  try {
    const payload = JSON.parse(
      atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')),
    ) as {
      exp?: number;
    };
    return !payload.exp || payload.exp * 1000 - marginSeconds * 1000 < Date.now();
  } catch {
    return true;
  }
}

/** Where to go after signing in: only paths inside this site, never another origin. */
export function safeNext(next: string | null | undefined, lang: string): string {
  const fallback = `/${lang}/account`;
  if (!next) return fallback;
  return /^\/(ar|en)(\/[A-Za-z0-9\-_/]*)?(\?[A-Za-z0-9=&\-_%]*)?$/.test(next) &&
    !next.includes('//')
    ? next
    : fallback;
}

// The kids space uses its own cookie pair. A device is either in parent mode or in kids mode:
// opening the kids space signs the parent out on that device.
export const KIDS_ACCESS_COOKIE = 'mk_kat';
export const KIDS_REFRESH_COOKIE = 'mk_krt';
export const KIDS_REFRESH_MAX_AGE = 7 * 24 * 60 * 60;

export function kidsRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: KIDS_REFRESH_MAX_AGE,
  };
}
