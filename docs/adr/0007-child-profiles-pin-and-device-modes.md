# ADR 0007 — Child profiles, picture PIN and one mode per device

- Status: accepted (2026-11-30). Builds on ADR 0004.

## Decision

**Data kept about a child (identity schema `ChildProfile`)**

- Display name (letters only, no digits), birth **year** (never the full date), optional school grade, interests from a fixed list, and a **preset avatar** (never a photo).
- A generated kid-friendly username such as `green-lion-49`. It is not personal data.
- The database rejects bad usernames, birth years and interest lists through CHECK constraints.
- A family can have at most 10 children.
- Every parent route checks ownership. Another parent's child answers **404**, never 403, so ids cannot be probed.

**Consents (`ConsentRecord`)**

- History is append-only: each real change is a new row with the actor and the policy version. The current state of a type is its latest row.
- Everything starts **off**. A database trigger blocks UPDATE on history rows.
- Deleting the child deletes the history too (right to erasure).
- Step 15 wires `consent.revoked` to unpublish gallery items.

**Child sign-in**

1. **Username + picture PIN:** 4 pictures from 9, stored as an argon2 hash. 5 misses lock the child for 15 minutes. The gateway also limits `child-login` to 10 per minute per IP. 4-from-9 is weak on its own, so these limits and the lock are essential.
2. **"Open kids space"** from the parent dashboard. This works even when no PIN is set.

- A child session is a `Session` row with `childId` set. `userId` is the owning parent, so disabling the parent, resetting their password or deleting the child ends it.
- A child session lasts 7 days at most. Changing or removing the PIN ends all of the child's sessions.
- Child access tokens: `scope: "child"`, `roles: ["CHILD"]`, `perms: []`, `pid` = the parent's id.

**Scopes are enforced twice**

- Identity's guard refuses child tokens on every route unless the route is marked `@ChildOnly()`. Today that is only `GET /child/me`.
- The gateway does the same check from its route table (`scope: 'child'`).
- `/child/me` returns only display name, avatar, age group and interests. No parent data, no username.

**One mode per device (web)**

- Adults and kids use separate httpOnly cookie pairs (`mk_at`/`mk_rt` and `mk_kat`/`mk_krt`).
- Opening the kids space, or a child signing in, **ends the adult session on that device** (it is revoked on the server, not just the cookie deleted). A parent signing in ends any kids session there.
- So a child can never walk from `/kids` into `/parent`, payments or settings.
- The kids layout has no links at all (the logo is not a link), no ads and no chat.

## Consequences

- A parent who opens the kids space on their own phone must sign in again afterwards. This is intended, and the dashboard says so.
- Learning data in other services (enrollments, artwork) references `childId` only. Erasing it across services is part of the Step 20 deletion flow.
