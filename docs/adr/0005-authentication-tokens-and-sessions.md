# ADR 0005 — Authentication: Ed25519 access tokens + rotating refresh sessions

- Status: accepted (2026-11-30)

## Decision

- **Access token:** a JWT signed with **Ed25519** (`EdDSA`). It lives 15 minutes and carries `sub`, `roles`, `perms`, `sid` and `scope`. Only the identity service has the private key. Every other service verifies tokens with the public key from `GET /.well-known/jwks.json`, so a leak in another service cannot be used to mint tokens.
- **Refresh token:** `<session id>.<256-bit secret>`. Only the SHA-256 of the current secret is stored. Every refresh replaces the secret using a compare-and-swap. If an older secret shows up again, that is a stolen token being replayed: the whole session is revoked and the event is written to the audit log (`auth.refresh_reuse`).
- **Passwords:** argon2id (m=19 MiB, t=2, p=1). Rules: at least 10 characters, a letter and a number, not a common password, and not containing the email name. Accounts lock for 15 minutes after 5 failures. Unknown emails take the same time and get the same answer as wrong passwords.
- **No account enumeration:** register, resend verification and forgot password always answer `202`. If the email already exists, the owner receives a "you already have an account" email instead of a second account being created.
- **Email links** (verify 24 h, reset 30 min, staff invite 72 h) are single-use, and only their hash is stored. A password rejected by the rules does not use up the link.
- **Sign-up:** parents register themselves. Staff (trainer, admin) are invited by an admin and pick their own password from the link. The first admin comes from `pnpm db:seed`. At least one active admin must always remain, and nobody can disable or demote themselves.
- **Audit log** is append-only, enforced by a database trigger that blocks UPDATE, DELETE and TRUNCATE.

## Consequences

- When a user is disabled, a password is reset or a role is removed, all their sessions end right away. An access token that was already issued stays valid until it expires (at most 15 minutes). That is the price of stateless verification. If a feature ever needs instant cut-off, it can check `sid` against the session table.
- Two browser tabs refreshing at the same moment can trip the reuse detection. The web app (Step 5) will run one refresh at a time.
- Rate limiting per IP and per account is added at the gateway in Step 5.
- Emails go out from this service via SMTP for now. In Step 17 they move to the notifications service, driven by events.
