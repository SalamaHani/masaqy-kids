# ADR 0006 — API gateway, and web sessions kept on the server

- Status: accepted (2026-11-30)

## Decision

**Gateway (`services/gateway`, :4000)**

- It is the only public API entry, under `/api/v1`. A route table (`src/routes.ts`) lists exactly which path prefixes reach which service. Everything else gets a 404, including each service's `/health`, `/docs` and `/.well-known`.
- Paths containing `..`, encoded dots or slashes, backslashes or `//` are rejected (400) before any routing.
- Access tokens are verified with identity's public JWKS on routes that require sign-in, so bad tokens never reach a service. Services still verify again and check permissions and ownership (defense in depth).
- Rate limits use a fixed window in Redis, keyed by client IP and shared by all gateway instances:

  | Scope                                          | Limit             |
  | ---------------------------------------------- | ----------------- |
  | Everything                                     | 300 per minute    |
  | Login                                          | 10 per minute     |
  | Register, forgot password, resend verification | 5 per 10 minutes  |
  | Reset password                                 | 10 per 10 minutes |
  | Verify email                                   | 20 per 10 minutes |
  | Refresh                                        | 60 per minute     |

  A blocked request gets `429` with `Retry-After`, standard `RateLimit-*` headers and `code: RATE_LIMITED`. If Redis is down the gateway fails open and logs an error. The gateway connects to Redis before it accepts traffic.

- The client IP is taken from `X-Forwarded-For` only when the caller is a trusted proxy (`TRUSTED_PROXIES`: loopback and private networks by default). The gateway then **replaces** the header with that one IP before calling a service, so a forged chain never travels further.
- Cookies, hop-by-hop headers and `Forwarded`/`X-Real-IP` are stripped on the way in. `Set-Cookie` and `X-Powered-By` are stripped on the way out.
- Request bodies stream through without being parsed. The limit is 1 MiB (413 above it), and chunked bodies without a length get 411. File uploads will go straight to storage via signed URLs.
- Upstream errors become `502`/`504` problem+json responses that never include internal addresses.
- `/docs` serves one Swagger UI built from every service's OpenAPI document, filtered to the routed paths. Set `DOCS_ENABLED=false` in production.

**Web sessions (Next.js as the server-side layer between browser and API)**

- The browser only talks to Next.js. Server actions call the gateway server-to-server with `Authorization: Bearer`.
- Tokens are stored in **httpOnly** cookies (`mk_at` = access, `mk_rt` = refresh), with `SameSite=Lax` and `Secure` in production. Page JavaScript can never read them.
- `src/proxy.ts` renews an expired access token from the refresh cookie before a protected page renders, and redirects to `/login?next=…` when that fails. It also keeps signed-in users away from login and register.
- `next` after login must be a path on this site (`safeNext`). Anything else falls back to `/account`, which blocks open redirects.
- Next.js forwards the **right-most** `X-Forwarded-For` entry, which is the one appended by our own edge, so a client cannot choose its rate-limit bucket in production.
- Email-verification links open a page with a button. A GET never activates the account, so email scanners that open links cannot confirm accounts.

## Consequences

- Browser-side JavaScript cannot call the API directly. Any future mobile app would talk to the gateway with bearer tokens (CORS is off today).
- Proxied requests are logged by the gateway's own pino-http middleware, which runs in front of Nest's router.
- Two tabs refreshing at once can still trip refresh-reuse detection (ADR 0005). It is rare in practice because each tab refreshes only when its token has actually expired.
