# ADR 0014: Trainer dashboard, attendance and the group report

Status: accepted (Step 14, 2026-12-03)

## Context

Requirements §6 give trainers their own space: their groups, students, schedule, attendance, reviewing work, and a group report. Trainers must never see payment data or parent contact details, and must only reach their own groups.

## Decision

- **A separate `/trainer` area** in the web app (staff surface, like `/admin`), behind the `cohorts.teach` permission. A trainer signs in and lands there; `/admin` stays closed to them. Admins hold every permission, so they can open any group's report too (the admin group page links to it).
- **A `/teach/*` API in catalog-lms** (`TeachController`, `@RequirePermissions('cohorts.teach')`). "Mine" means `cohort.trainerId = token sub`. Every call checks ownership in the service (an admin with `catalog.manage` passes as well), so another trainer gets 403.
  - `GET /teach/cohorts`: my groups with children count, sessions done, next session and work to review.
  - `GET /teach/schedule?from&to`: my sessions in a range (at most 62 days). The web shows Saudi weeks, Sunday to Saturday.
  - `GET|PUT /teach/sessions/:id/attendance`: the sheet and the marks.
  - `GET /teach/cohorts/:id/report`: the group report.
- **Attendance** is a new table (`Attendance`: session × enrollment, unique; status PRESENT, LATE, ABSENT or EXCUSED; a short note for staff only; who marked it). Marks are upserts in one transaction, so changing your mind updates the same row. Marking opens 30 minutes before a session starts and is closed for cancelled groups. Every child in the request must be in that group (ACTIVE or COMPLETED enrollment). Each save is audited.
- **Sessions with attendance are kept.** The FK from attendance to session is `RESTRICT`, and rebuilding a whole schedule is refused (409) once any attendance exists. Single sessions can still be moved (a holiday, a make-up class).
- **The group report** is computed on request, not stored. For each child it shows:
  - lessons completed / published lessons;
  - attendance counts and rate (present + late out of marked sessions);
  - the average of their best score per quiz, and quizzes passed;
  - assignments handed in, and the average reviewed score as a percent.

  It also gives group averages, completion per lesson, and the session list. It prints cleanly (menus hidden).

- **Reviews reuse Step 13.** Trainers create assignments and score submissions on the same screens as admins (`AssignmentDetail` with `area="trainer"`); the assignment service already lets the group's trainer through.
- **Children are shown by display name only.** No parent ids, emails, phones or payments appear in any `/teach` response (asserted in tests).
- **The Team page** (`/admin/team`) lets an admin invite a trainer or administrator; identity emails a link to choose a password. Admins can also disable and re-enable accounts. This existed only as an API before; a trainer can now be added without a database.

## Consequences

- Step 15 certificates can use the same report figures (attendance rate, progress, scores) as completion criteria.
- Step 17 notifications can send session reminders from the same schedule data and "absent" notices to parents from attendance.
- A trainer's notes about a child stay staff-only; showing feedback to parents is a later, explicit decision.
