# MASAQY Kids — Architecture (Phase 1 report)

## Context

The user wants to build all of **MASAQY Kids – Future Innovators Academy** (public site + LMS + Smart Learning Center for kids aged 4–16), working **step by step in 20 steps**. They want to approve each step before the next one starts.
The source of truth is `MasaqyKides/MASAQY_Kids_Platform_Analysis_AR.docx.pdf` (24 pages, read in full).
Decisions made: **5 NestJS services + an API gateway** and **Moyasar** for payments.

## 1. Repository analysis (current state)

- `C:\Users\xtrem\Desktop\MasaqyKides` holds **no code**. It has: the requirements PDF, `Masaqy_Kids_Profile_Complet_38.pdf` (brand profile, 9 MB), and the logo (`.png` + `.ai`).
- ⚠️ The git root is **`C:\Users\xtrem\Desktop`** (the whole Desktop is one repo, on branch `dev`). Step 1 must run `git init` inside `MasaqyKides`, so it gets its own repo. Nothing should be committed to the Desktop repo.
- Brand colors from the logo: purple `#7E2A86`, blue `#2384C6`, light blue `#9AD2F2`. The logo has an Arabic wordmark "مساقي كيدز".
- Patterns we can reuse from earlier projects (INVEX `server/`, UNQURO, Zyvora): NestJS microservices + gateway + Next.js, Docker Compose, GHCR CI. We copy the ideas, not the code.

## 2. Architecture

```
Next.js 16 web (App Router, /[lang] ar|en, RTL-first)
   ├─ (public) site   ├─ /parent   ├─ /kids   ├─ /trainer   ├─ /admin   └─ /learn (Smart Center)
          │ HTTPS (httpOnly cookie, JWT)
     api-gateway (NestJS: auth guard, RBAC, rate limit, Swagger aggregate)
          │ HTTP (internal)                    RabbitMQ (domain events)
 ┌────────┼──────────┬────────────┬──────────────┐
identity  catalog-lms  activities  billing      notifications
 └─ PostgreSQL 16 (one DB, one schema per service, separate Prisma clients) · Redis · S3-compatible storage (MinIO locally)
```

- **identity**: users, roles/permissions, parent & child profiles, consents, sessions, email verification, password reset, audit logs.
- **catalog-lms**: CMS pages/FAQ/settings, programs, courses, cohorts, modules, lessons, enrollments, progress, attendance, assignments, submissions, quizzes, certificates, projects gallery, partnership requests, contact, support tickets.
- **activities**: the activity registry (manifest-based plugin), activity sessions/results, coloring templates, saved artwork.
- **billing**: orders, payments (Moyasar hosted checkout + webhook verification + idempotency), invoices, refunds. It never stores card data.
- **notifications**: consumes events → email (SMTP/Resend) + in-app inbox. Uses an outbox pattern and retries.
- **Why this shape:** each service owns real data and a real boundary. Cross-service reads go through the gateway or event-fed projections. No cross-schema joins.
- **Child login:** the parent creates the child account. The child signs in with `username + picture-PIN`, or through "switch to child" from the parent's session. The child gets a separate, limited JWT scope (`child`).

## 3. ERD (key relations; per-service ownership)

- identity: `User(1)─(0..1)ParentProfile(1)─(*)ChildProfile`; `User─(*)UserRole─Role─(*)RolePermission─Permission`; `Consent(child, type[PUBLISH_IMAGE|NAME|VOICE|WORK], granted, revokedAt)`; `Session`; `AuditLog`
- catalog-lms: `Program(1)─(*)Course(1)─(*)Cohort(*)─Trainer(userId)`; `Course─(*)Module─(*)Lesson(type VIDEO|TEXT|FILE|ACTIVITY|QUIZ|LIVE)`; `Enrollment(child, cohort, status) unique(child,cohort)`; `LessonProgress(enrollment, lesson)`; `CohortSession─(*)Attendance(child)`; `Assignment(cohort)─(*)Submission(child)`; `Quiz─Question─Answer`; `Certificate(enrollment, verifyCode unique)`; `Project(child, published needs consent+admin approval)`; `Page/Section/Faq/PartnershipRequest/ContactMessage/SupportTicket`
- activities: `Activity(slug, ageGroups[], skills[], difficulty, manifest)`; `ActivitySession(child, activity, level, score, durationSec)`; `ColoringCategory─ColoringTemplate(svg, ageGroup, isFree)`; `SavedArtwork(child, template?, fileKey, state json)` with a per-child count and size limit.
- billing: `Order(parentId, childId, cohortId, amount, status)`; `Payment(order, provider, providerId unique, status PENDING|PAID|FAILED|CANCELLED|REFUNDED)`; `Invoice`; `WebhookEvent(providerEventId unique)`
- Cross-service IDs are plain UUID columns (no foreign keys across schemas). Indexes go on every foreign key and status/date filter.

## 4. Security & child privacy

- RBAC is enforced in the gateway **and** each service checks ownership (parent ↔ child, trainer ↔ cohort). This prevents IDOR.
- Trainer endpoints never return payment data or parent contact details.
- Argon2 password hashes, httpOnly cookies, short access tokens + rotating refresh tokens, CSRF protection on mutations, rate limits (Redis), Zod/class-validator on every DTO.
- We collect only the data we need about a child (display name, birth year/age group, interests).
- Publishing anything about a child needs explicit per-type consent **and** admin approval. If a parent withdraws consent, the content is unpublished automatically.
- The kids UI has no external links, no chat and no ads. The CSP blocks third-party scripts on `/kids` and `/learn`.
- Data retention + deletion request flow; audit log on every admin write; review against PDPL before launch.

## 5. Frontend structure

`apps/web` (Next.js 16, Tailwind 4, shadcn/ui, Framer Motion, next-intl-style `/[lang]` dictionaries, Cairo + Poppins fonts) using route groups `(site)`, `parent`, `kids`, `trainer`, `admin`, `learn/[activity]`. Activities are listed in a code registry in `@masaqy/contracts` (`ACTIVITIES`), and their players live in `apps/web/src/components/activities/`. Adding a new app means adding a registry row and a player (ADR 0018 replaced the planned `packages/activities/<slug>`). Shared code: `packages/ui` (design tokens), `packages/contracts` (shared DTO/event types).

Monorepo: pnpm workspaces + Turborepo — `apps/web`, `services/{gateway,identity,catalog-lms,activities,billing,notifications}`, `packages/{ui,contracts,config,activities}`, `infra/{docker,k8s}`, `docs/`.

## 6. The 20 steps (we stop after each step: run tests, report, wait for approval)

| #   | Step                                                                                                                                                                                                                   | Complexity |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Own git repo, monorepo scaffold, lint/format/tsconfig, `docs/` with this report + ADRs                                                                                                                                 | S          |
| 2   | Docker Compose: Postgres, Redis, RabbitMQ, MinIO, Mailpit; `.env.example`; shared Nest libs (logger, error filter, health, config)                                                                                     | M          |
| 3   | Design system: tokens from the logo, typography, RTL/LTR, `packages/ui` components; `docs/design-system.md` + screen specs (no Figma access → we document the design in the repo)                                      | M          |
| 4   | identity service: users, roles/permissions, register/login/refresh/logout, email verification, password reset, audit log + tests                                                                                       | L          |
| 5   | api-gateway: auth guard, RBAC decorators, rate limit, Swagger, routing; web auth pages (login/register/verify/reset)                                                                                                   | M          |
| 6   | Parent & child profiles + consents API; parent dashboard shell; child login (PIN)                                                                                                                                      | M          |
| 7   | CMS in catalog-lms: pages/sections, FAQ, settings, partnership + contact forms; admin CRUD                                                                                                                             | M          |
| 8   | Public site: Home (all 10 sections), About, FAQ, Contact, Schools & Nurseries, Privacy, Terms (ar/en)                                                                                                                  | L          |
| 9   | Programs & Courses: models, filters/search/sort, program + course details pages                                                                                                                                        | M          |
| 10  | Cohorts, schedules, seats, open/close enrollment; admin management                                                                                                                                                     | M          |
| 11  | Modules & lessons (video/text/file/activity/quiz/live), uploads to S3, lesson page + progress                                                                                                                          | L          |
| 12  | Kids dashboard: welcome, courses, lessons, activities, projects, achievements, progress                                                                                                                                | M          |
| 13  | Assignments, submissions, quizzes (MCQ, matching, ordering, image, short answer)                                                                                                                                       | L          |
| 14  | Trainer dashboard: cohorts, students, schedule, attendance, reviews/feedback, group report                                                                                                                             | M          |
| 15  | Certificates (PDF + public verify code) + projects gallery with consent + approval workflow                                                                                                                            | M          |
| 16  | billing + Moyasar: checkout, webhook verification, idempotency, states, invoices, refunds; full enrollment journey (11 steps from the requirements doc)                                                                | L          |
| 17  | notifications service: RabbitMQ consumers, email templates (ar/en), in-app inbox, session reminders (cron)                                                                                                             | M          |
| 18  | Smart Center core + Smart Coloring (categories, canvas, brush/fill/eraser, undo/redo, size, save/reopen, parent download, admin templates) + Creativity Studio                                                         | L          |
| 19  | Remaining apps: Colors & Shapes, Memory, Maze Coding, Science Lab, Virtual Robotics, Smart Stories; parent activity log                                                                                                | XL         |
| 20  | Admin reports/analytics + support tickets; security review, e2e (Playwright) on critical journeys, RTL/responsive QA, backup/restore test, CI/CD (GitHub Actions → GHCR), K8s manifests, deployment + maintenance docs | L          |

## 7. Risks / missing info (to settle along the way)

- Real content: texts, program list, prices, trainer bios, coloring SVGs, stories, hero video. Until we have them, we seed clearly labelled sample data. No fake features.
- Moyasar account + API keys (sandbox is enough until launch); SMTP provider; WhatsApp/SMS provider (optional, later).
- Hosting target (VPS like INVEX vs cloud) — needs approval before any paid resources.
- Subscription model for paid coloring templates? (The `isFree` flag goes in now, pricing comes later.)
- PDPL legal review is the client's job; we provide the technical controls.
- Figma is not connected, so the design spec lives in `docs/`.

## 8. First milestone

**Steps 1–2**: own repo + monorepo + Docker Compose infra + shared backend libs. `docker compose up` brings everything up healthy.

## Verification (every step)

- `pnpm lint && pnpm typecheck && pnpm test` (Jest unit tests per service, Supertest integration tests against Compose Postgres)
- `docker compose up` health checks are green; Swagger at gateway `/docs`
- From Step 8 on: run the web app, take screenshots in ar + en at mobile and desktop widths, and run Playwright e2e for the finished journeys
- Report the results, then wait for approval before the next step.
