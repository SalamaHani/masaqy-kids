# ADR 0010 — Cohorts, schedules and registration windows

Status: accepted (Step 10, 2026-12-01)

## Context

A course (ADR 0009) is what families buy; a **cohort** is one scheduled run of it: dates, days, trainer, place and seats. The requirements ask for schedules, seats, and the ability to open and close enrollment, with a visible state on the course card ("available / upcoming / closed").

## Decision

- `Cohort` (with `courseId`, `ON DELETE RESTRICT`) and `CohortSession` (with `ON DELETE CASCADE`) in the `lms` schema. A course with cohorts cannot be deleted (`409`).
- **Schedules come from a weekly pattern**: first possible day, weekdays, start time, number of sessions, minutes. The service creates the sessions, and the admin can move one session or rebuild the whole schedule. `startsAt`/`endsAt` on the cohort are copied from the sessions in the same transaction, so lists can sort and filter without joins.
- **Saudi time only.** Riyadh has no daylight saving, so a fixed `+03:00` turns a typed local time into UTC exactly. Times are stored as `timestamptz` and always shown in `Asia/Riyadh`.
- **Availability is computed, never stored** (`availabilityOf` in `@masaqy/contracts`, one rule with unit tests). `closed` covers cancelled, closed by an admin, past the close date, already started, or no sessions. Then `upcoming` (before the opening date), then `full`, then `open`. A course shows the best state among its public cohorts.
- **Seats:** `capacity` (1–200) and `seatsTaken`, with `CHECK (seatsTaken <= capacity)`. Only enrollments (Step 16) change `seatsTaken`, with atomic `UPDATE … WHERE seatsTaken < capacity`. Lowering capacity or deleting a cohort uses a guarded `WHERE` too, so it stays safe while a family is paying.
- **Trainer:** `trainerId` is an identity user id (stored across services, so no foreign key). The web admin action looks the user up in identity, checks they are an active TRAINER, and stores their display name. The public sees the name only, never the id or contact details.
- The public sees cohorts that are published, active and not yet finished. Admin writes are written to the audit log.

## Consequences

- Step 14 (trainer dashboard) reads cohorts by `trainerId` and adds attendance per `CohortSession`. Once attendance exists, rebuilding a schedule must be refused.
- Step 16 adds enrollment and payment, which reserve seats atomically.
- If the academy ever runs outside Saudi Arabia, the offset rule becomes a time zone field on the cohort.
