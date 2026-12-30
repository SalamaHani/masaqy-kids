import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES } from '@/lib/locale-shared';
import {
  ACCESS_COOKIE,
  accessCookieOptions,
  KIDS_ACCESS_COOKIE,
  KIDS_REFRESH_COOKIE,
  kidsRefreshCookieOptions,
  REFRESH_COOKIE,
  refreshCookieOptions,
  tokenExpiresSoon,
} from '@/lib/session-cookies';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

interface Area {
  /** pages that need this kind of session */
  protected: RegExp;
  /** sign-in pages a signed-in visitor of this area skips */
  guestOnly: RegExp;
  access: string;
  refresh: string;
  refreshOptions: () => ReturnType<typeof refreshCookieOptions>;
  loginPath: (lang: string) => string;
  homePath: (lang: string) => string;
}

/** Two separate areas with separate cookies: adults (parents, staff) and the kids space. */
const AREAS: Area[] = [
  {
    protected: /^\/(ar|en)\/(account|parent|admin|trainer)(\/|$)/,
    guestOnly: /^\/(ar|en)\/(login|register)(\/|$)/,
    access: ACCESS_COOKIE,
    refresh: REFRESH_COOKIE,
    refreshOptions: refreshCookieOptions,
    loginPath: (l) => `/${l}/login`,
    homePath: (l) => `/${l}/parent`,
  },
  {
    protected: /^\/(ar|en)\/kids(?!\/login)(\/|$)/,
    guestOnly: /^\/(ar|en)\/kids\/login(\/|$)/,
    access: KIDS_ACCESS_COOKIE,
    refresh: KIDS_REFRESH_COOKIE,
    refreshOptions: kidsRefreshCookieOptions,
    loginPath: (l) => `/${l}/kids/login`,
    homePath: (l) => `/${l}/kids`,
  },
];

function detectLocale(request: NextRequest): string {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (saved && (LOCALES as readonly string[]).includes(saved)) return saved;
  const preferred = (request.headers.get('accept-language') ?? '')
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase() ?? '')
    .find((tag) => tag.startsWith('ar') || tag.startsWith('en'));
  return preferred?.startsWith('en') ? 'en' : DEFAULT_LOCALE;
}

interface Refreshed {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function refresh(request: NextRequest, refreshToken: string): Promise<Refreshed | null> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const chain = request.headers.get('x-forwarded-for');
  if (chain) headers['x-forwarded-for'] = chain.split(',').pop()!.trim();
  try {
    const res = await fetch(`${GATEWAY_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    return res.ok ? ((await res.json()) as Refreshed) : null;
  } catch {
    return null;
  }
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasLocale = LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (!hasLocale) {
    const url = request.nextUrl.clone();
    url.pathname = `/${detectLocale(request)}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }
  const lang = pathname.split('/')[1]!;

  for (const area of AREAS) {
    const access = request.cookies.get(area.access)?.value;
    const refreshCookie = request.cookies.get(area.refresh)?.value;
    const signedIn = !tokenExpiresSoon(access);

    if (area.guestOnly.test(pathname) && (signedIn || refreshCookie)) {
      return NextResponse.redirect(new URL(area.homePath(lang), request.url));
    }
    if (!area.protected.test(pathname)) continue;
    if (signedIn) return NextResponse.next();

    const toLogin = () => {
      const url = new URL(area.loginPath(lang), request.url);
      url.searchParams.set('next', `${pathname}${search}`);
      const res = NextResponse.redirect(url);
      res.cookies.delete(area.access);
      res.cookies.delete(area.refresh);
      return res;
    };
    if (!refreshCookie) return toLogin();
    const tokens = await refresh(request, refreshCookie);
    if (!tokens) return toLogin();

    // the page rendering now must see the new token, and the browser must store it
    request.cookies.set(area.access, tokens.accessToken);
    request.cookies.set(area.refresh, tokens.refreshToken);
    const res = NextResponse.next({ request: { headers: request.headers } });
    res.cookies.set(area.access, tokens.accessToken, accessCookieOptions(tokens.expiresIn));
    res.cookies.set(area.refresh, tokens.refreshToken, area.refreshOptions());
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next|api|.*\\..*).*)'],
};
