# Local development

## First run

```bash
cp .env.example .env      # then replace every change-me value with a random string
pnpm install
pnpm infra:up             # starts all containers and waits until they are healthy
```

## What runs

| Service    | Purpose                                       | Host address                        |
| ---------- | --------------------------------------------- | ----------------------------------- |
| PostgreSQL | main database (one schema + role per service) | `localhost:45432`                   |
| Redis      | cache, rate limits, sessions                  | `localhost:46379`                   |
| RabbitMQ   | domain events between services                | `localhost:45672`, UI `:45673`      |
| SeaweedFS  | S3-compatible file storage (private buckets)  | `http://localhost:49000`            |
| Mailpit    | catches every email sent locally              | SMTP `localhost:41025`, UI `:48025` |

Host ports are below 49152 on purpose: Windows/Hyper-V reserves random ranges above it.

## Database layout (ADR 0002)

The init script `infra/docker/postgres/init/01-service-schemas.sh` runs on the **first start of an empty volume**. It creates these roles and schemas:

| Role                | Schema          |
| ------------------- | --------------- |
| `identity_svc`      | `identity`      |
| `lms_svc`           | `lms`           |
| `activities_svc`    | `activities`    |
| `billing_svc`       | `billing`       |
| `notifications_svc` | `notifications` |

A role can only use its own schema. `public` is locked. If you change the script, reset the volume: `docker compose down -v` (**this deletes all local data**).

## Buckets

`lms-media`, `submissions`, `artwork`, `certificates`, `cms-media` and `projects` are created by the one-shot `s3-init` job. All of them are private (anonymous access returns 403). Files are served only through signed URLs.

> We use SeaweedFS because MinIO stopped publishing public Docker images. The services use the plain S3 API, so any S3 provider works in production.

## Useful commands

```bash
pnpm infra:ps                         # container status
docker compose logs -f postgres       # follow logs
pnpm infra:down                       # stop (data is kept)
```

## Shared backend library: `@masaqy/nest-common`

Every NestJS service uses it:

- `loadConfig(schema)`: validates env vars with zod at startup. Errors name the key, never the value.
- `createLoggerModule({ service })`: JSON logs with pino, request ids (`x-request-id`) and redaction of passwords, PINs, tokens and cookies.
- `ProblemDetailsFilter`: every error is RFC 9457 `application/problem+json`. 5xx errors never leak internal details.
- `HealthModule.register({ checks })`: `GET /health/live` and `GET /health/ready` (returns 503 when a dependency is down).
- `bootstrapService(AppModule, { port })` / `configureApp(app)`: helmet, strict validation (unknown fields rejected), error filter, graceful shutdown.

## Identity service (`services/identity`, port 4001)

```bash
cd services/identity
cp .env.example .env                  # DB password = IDENTITY_DB_PASSWORD from the root .env
pnpm keys:generate >> .env            # Ed25519 signing keys
pnpm db:migrate                       # apply migrations (dev database)
pnpm db:seed                          # roles, permissions, first admin (SEED_ADMIN_*)
pnpm dev                              # http://localhost:4001, Swagger at /docs
pnpm test                             # unit + e2e (needs Docker infra; uses masaqy_kids_test only)
```

Creating a new migration after editing `prisma/schema.prisma`: `pnpm db:migrate:dev --name <what-changed>`
(uses the `masaqy_kids_shadow` database).

Main endpoints:

| Method     | Path                                                                                | Who                             |
| ---------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| POST       | `/auth/register`, `/auth/verify-email`, `/auth/resend-verification`                 | public                          |
| POST       | `/auth/login`, `/auth/refresh`, `/auth/logout`                                      | public                          |
| POST       | `/auth/forgot-password`, `/auth/reset-password`                                     | public                          |
| GET        | `/.well-known/jwks.json`                                                            | public (other services)         |
| GET/PATCH  | `/me`; POST `/me/change-password`; GET/DELETE `/me/sessions`                        | signed in                       |
| GET/POST   | `/admin/users`; PATCH `/admin/users/:id/status`; PUT `/admin/users/:id/roles`       | `users.*` / `roles.manage`      |
| GET        | `/admin/audit-logs`                                                                 | `audit.read`                    |
| GET/POST   | `/children`; GET/PATCH/DELETE `/children/:id`                                       | parent (own children only)      |
| PUT/DELETE | `/children/:id/pin`; GET/PUT `/children/:id/consents`; POST `/children/:id/session` | parent                          |
| POST       | `/auth/child-login`                                                                 | public (username + picture PIN) |
| GET        | `/child/me`                                                                         | child token only                |

Every email lands in Mailpit locally: http://localhost:48025

## Gateway (`services/gateway`, port 4000)

```bash
cd services/gateway
cp .env.example .env          # REDIS_URL password = REDIS_PASSWORD from the root .env
pnpm build && pnpm start:local   # or: pnpm dev
pnpm test                        # fake upstream + real Redis
```

Public API: `http://localhost:4000/api/v1/...` · merged Swagger: `http://localhost:4000/docs`

## Web app (`apps/web`, port 3100)

```bash
cd apps/web
cp .env.example .env.local    # GATEWAY_URL=http://localhost:4000
pnpm dev
```

Parent dashboard: `/ar/parent` (children, picture PIN, privacy and consent). Kids space: `/ar/kids/login`, `/ar/kids`.

Auth pages: `/ar/login`, `/ar/register`, `/ar/check-email`, `/ar/verify-email`, `/ar/forgot-password`, `/ar/reset-password`, and `/ar/account` (signed in). The same pages exist under `/en`.

### Browser end-to-end tests

```bash
pnpm infra:up
pnpm --filter @masaqy/identity build && pnpm --filter @masaqy/catalog-lms build && pnpm --filter @masaqy/gateway build
pnpm --filter @masaqy/web build   # always rebuild: the tests run `next start`, i.e. the last build
cd apps/web && pnpm test:e2e      # starts identity, catalog-lms, gateway and web if they are not running
```

The tests use your installed Google Chrome (no browser download). They create users with `@test.local` emails in the **dev** database.

## Catalog & LMS service (`services/catalog-lms`, port 4002)

```bash
cd services/catalog-lms
cp .env.example .env          # LMS_DB_PASSWORD and S3 keys from the root .env
pnpm db:migrate && pnpm db:seed   # starting website content from the requirements (never overwrites edits)
pnpm build && pnpm start:local    # Swagger at http://localhost:4002/docs
pnpm test                         # test database + real file storage
```

Admin area: `/ar/admin` (sign in as the seeded admin). Public pages using the CMS: `/ar/contact`, `/ar/schools`.

| Method                    | Path                                                         | Who                             |
| ------------------------- | ------------------------------------------------------------ | ------------------------------- |
| GET                       | `/cms/pages/:key`, `/cms/faq`, `/cms/settings`, `/media/:id` | public                          |
| POST                      | `/forms/partnership`, `/forms/contact`                       | public (rate limited, honeypot) |
| GET/PATCH/POST/PUT/DELETE | `/admin/cms/...` (pages, sections, FAQ, settings, media)     | `cms.manage`                    |
| GET/PATCH                 | `/admin/forms/partnerships...`                               | `partnerships.manage`           |
| GET/PATCH                 | `/admin/forms/messages...`                                   | `support.manage`                |
| GET                       | `/catalog/programs[/:slug]`, `/catalog/courses[/:slug]`      | public (published only)         |
| GET/POST/PUT/DELETE       | `/admin/catalog/programs...`, `/admin/catalog/courses...`    | `catalog.manage`                |
| GET/POST/PUT/PATCH/DELETE | `/admin/catalog/cohorts...` (schedule, sessions, enrollment) | `catalog.manage`                |

Each service has its own generated Prisma client in `generated/prisma` (run `pnpm exec prisma generate` in that service). Stop the service first on Windows: a running service locks the engine file.

## Public website (Step 8)

Pages: `/ar` (home), `/ar/about`, `/ar/smart-center`, `/ar/schools`, `/ar/faq`, `/ar/contact`, and `/ar/privacy` and `/ar/terms` (404 until published in the admin). Each also exists under `/en`.

- All text comes from the admin (CMS). The first section of a page always carries the page's single `<h1>`.
- SEO: canonical and `hreflang` per page, `/sitemap.xml` (published pages only), `/robots.txt` (accounts, dashboards and the kids space are excluded), JSON-LD for the organization and the FAQ.
- Unknown URLs under `/ar` and `/en` show the bilingual 404 page.
- Set `SITE_URL` in `apps/web/.env.local` to the public origin in production.

## Programs & courses (Step 9)

Pages: `/ar/programs` (filters: field, age band, level, search, sort), `/ar/programs/<slug>`, `/ar/courses` (field, age, format, search, sort), `/ar/courses/<slug>`. Featured programs also show on the home page after the age groups. Admin: `/ar/admin/programs`, `/ar/admin/courses` (permission `catalog.manage`).

- `pnpm db:seed` in catalog-lms adds the 17 schools from the client brochure as published programs (ages 6–16, four stages each). It never overwrites a program that already exists. **No courses are seeded**: prices and dates must come from the academy.
- Filters are a plain GET form, so every result has its own link and works without JavaScript.
- Prices are stored as whole halalas (`45050` = 450.50 SAR) to avoid rounding errors.
- Dates, seats and the trainer come from cohorts (Step 10); the "Register" button comes with payments (Step 16). Until then the course page says so and links to the contact form.
- Catalog pages are cached for 60 seconds; admin saves clear the cache at once. After a server restart the first visit may show the old page once while a fresh one is built.

## Groups / cohorts (Step 10)

Admin: `/ar/admin/cohorts`, or "Groups of this course" on a course. Creating a group asks for a weekly pattern (first day, weekdays, time, number of sessions), and the sessions are created automatically. Sessions can be moved one by one, or the whole schedule rebuilt. "Close registration" / "Open registration now" is the manual switch.

- All times are Saudi time (`+03:00`, no daylight saving) and are shown in `Asia/Riyadh`.
- Registration state is computed: open, upcoming (before the opening date), full, or closed (closed by an admin, past the close date, already started, or cancelled). See ADR 0010.
- The course page lists published, active groups that have not finished, with days, time, trainer, place and seats left. `/ar/courses?availability=open` filters courses by registration state.
- Trainers come from identity users with the TRAINER role (invite them under Users). Seats are only taken by enrollments in Step 16.

## Lessons, enrollment and learning (Step 11)

- Admin: on a course, open "Modules and lessons" (`/ar/admin/courses/<id>/lessons`) to add modules, then lessons of type video, text, file or live, and reorder them with the arrows. Files are uploaded in the lesson form (PDF, image, MP4/WebM, MP3, up to 200 MB) to the private `lms-media` bucket.
- Enrollment: on a group page, "Children in this group". Search the parent by email, pick a child, enroll. Seats are counted, and cancelling gives the seat back.
- Kids: `/ar/kids` lists the child's courses with progress. `/ar/kids/learn/<course>` shows the lessons, and the lesson page has an "I finished this lesson" button that moves on to the next one. Files stream through `/api/learn/files/<lessonId>`; the browser never gets a storage link.
- API: `/admin/catalog/courses/:id/outline`, `/admin/catalog/modules/...`, `/admin/catalog/lessons/...`, `/admin/catalog/lesson-files` (`lessons.manage`); `/admin/catalog/cohorts/:id/enrollments`, `/admin/catalog/enrollments/:id/cancel` (`enrollments.read` / `enrollments.manage`); `/learn/...` (child tokens only). Identity: `GET /admin/users/:id/children` (`enrollments.manage`, audited).
- SeaweedFS runs with `-volume.max=100 -master.volumeSizeLimitMB=64`. With the defaults (8 volumes) a second bucket's first upload hangs. After changing `infra/docker/s3/start.sh`, run `docker compose up -d --force-recreate s3`.

## Kids dashboard (Step 12)

- `/ar/kids` shows the continue button, my courses, next classes, this week, my numbers and the latest achievements. `/ar/kids/achievements` lists all 7. Data comes from `GET /learn/dashboard` (ADR 0012).
- Lesson videos resume where the child stopped (`/api/learn/position/<lessonId>` → `PUT /learn/lessons/:id/position`).

## Quizzes and assignments (Step 13)

- A quiz is a lesson of type "اختبار". Open the lesson in the admin: the "أسئلة الاختبار" panel edits the questions (5 kinds, optional picture from the lesson files). Save the questions before publishing the lesson. Passing completes the lesson for the child (ADR 0013).
- Assignments live on the group page (`/ar/admin/cohorts/<id>#assignments`). Children see them on `/ar/kids` and hand in text plus up to 3 files (PNG, JPEG, WebP, PDF, 10 MB) into the private `submissions` bucket (`S3_SUBMISSION_BUCKET`). The group's trainer or an admin scores them on `/ar/admin/assignments/<id>`.
- Browser test: `apps/web/e2e/assessments.spec.ts` (quiz fail → pass, hand in, review, child sees feedback).

## Trainer space (Step 14)

- Invite a trainer at `/ar/admin/team`. The invitation email (see Mailpit on :48025) has a link to choose a password. Then choose the trainer on a group's settings.
- A trainer signs in and lands on `/ar/trainer`: today's sessions, their groups, `/ar/trainer/schedule` (Saudi weeks), `/ar/trainer/groups/<id>` (report, sessions, assignments) and `/ar/trainer/sessions/<id>` (attendance, open from 30 minutes before the start).
- API: `/api/v1/teach/*` (`cohorts.teach`, own groups only; admins may open any). Once attendance exists, a group's whole schedule cannot be rebuilt; move single sessions instead (ADR 0014).
- Browser test: `apps/web/e2e/trainer.spec.ts`.

## Certificates and the projects gallery (Step 15)

- Both services need the same `INTERNAL_API_KEY` in their `.env` (identity serves `/internal/children/lookup`; catalog-lms calls it for children's names and current consents). Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. The gateway never routes `/internal`.
- After pulling this step, run `docker compose run --rm s3-init` once to create the `projects` bucket.
- Certificates: a child who completed every published lesson shows "eligible" in the group report (`/ar/trainer/groups/<id>`); "أصدر الشهادة" issues it. Parents set "الاسم على الشهادات" on the child's details page and download PDFs from the child's "الشهادات والمشاريع" tab; children see them on `/ar/kids`. Anyone can check a code at `/ar/verify`. Admins list and revoke at `/ar/admin/certificates`. `PUBLIC_WEB_URL` (catalog-lms) is the address printed on the PDF.
- Gallery: children send projects from `/ar/kids/projects`; staff review at `/ar/admin/gallery`; the public sees `/ar/projects` only while the parent's consents allow it (ADR 0015).
- Tests: `services/catalog-lms/test/showcase.e2e-spec.ts` (fake identity), `services/identity/test/internal.e2e-spec.ts`, `apps/web/e2e/showcase.spec.ts`. `CERT_PDF_OUT=/path/cert.pdf pnpm exec jest src/certificates` saves a sample certificate to look at.

## Notifications (Step 17, ADR 0017)

`services/notifications`, port 4005, schema `notifications` (role `notifications_svc`, password `NOTIFICATIONS_DB_PASSWORD` from the root `.env`).

```bash
cd services/notifications
cp .env.example .env              # same INTERNAL_API_KEY as the other services; RabbitMQ user/password from the root .env
pnpm db:migrate
pnpm build && pnpm start:local    # Swagger at http://localhost:4005/docs
```

- **RabbitMQ settings.** billing and catalog-lms need `RABBITMQ_URL` in their `.env` (the same `amqp://…@localhost:45672`) to publish. Without it their events wait in the `OutboxEvent` table and go out once it is set.
- **The gateway** needs `NOTIFICATIONS_URL=http://localhost:4005`.
- **Where to look.**
  - **Emails** land in Mailpit, at http://localhost:48025.
  - **Queues** are visible in the RabbitMQ UI (http://localhost:45673): `notifications.events`, plus `notifications.events.dead` for messages that failed twice.
  - **The inbox** is at `/ar/account/notifications`, and the bell in the parent, trainer and admin headers shows the unread count.
- **Try it.**
  - **Absence:** mark a child absent in the trainer space, and the parent gets an inbox entry and an email.
  - **Contact form:** send the contact form, and `TEAM_ALERT_EMAILS` gets an alert.
  - **Reminders:** reminders for sessions in the next `REMINDER_HOURS_BEFORE` hours (default 24) are queued every 15 minutes, and the first run is 30 seconds after start.
- **Undelivered events and emails.**
  - `SELECT type, attempts, "lastError" FROM billing."OutboxEvent" WHERE "publishedAt" IS NULL;` shows what billing has not published yet (likewise for `lms`).
  - In `notifications."EmailDelivery"`, `status` and `lastError` show emails still waiting or given up.
- **Tests.**
  - `services/notifications/test/notifications.e2e-spec.ts` uses a fake mail server and fake neighbours.
  - `packages/nest-common/src/events/outbox.spec.ts` covers the relay.
  - The billing, catalog-lms and identity suites check the outbox rows and the internal endpoints.

## Smart Center, coloring and studio (Step 18, ADR 0018)

`services/activities`, port 4004, schema `activities` (role `activities_svc`, password `ACTIVITIES_DB_PASSWORD` from the root `.env`). Saved works go to the `artwork` bucket.

```bash
cd services/activities
cp .env.example .env              # same INTERNAL_API_KEY; S3 keys as in catalog-lms
pnpm db:migrate
pnpm build && pnpm start:local    # Swagger at http://localhost:4004/docs
```

- **On first start** the service seeds 8 coloring categories and 13 drawings.
- **The gateway** needs `ACTIVITIES_URL=http://localhost:4004`. catalog-lms answers which children are members (`/internal/children/membership`).
- **Children** use `/ar/kids/center`:
  - the coloring screens are at `/center/coloring`;
  - the studio is at `/center/studio`;
  - saved works are at `/center/my-work`.
- **Parents** see the log and downloads on the child's "Activities & works" tab.
- **Staff** with `activities.manage` upload SVG drawings at `/ar/admin/coloring`. Drawings arrive as drafts until published.
- **Tests:**
  - `services/activities/src/svg.spec.ts` covers the importer, including script and entity attacks;
  - `test/activities.e2e-spec.ts` covers sessions, members-only drawings, admin uploads, saving and reopening works, the 60-work limit and the parent view.

## Level games, Science Lab and stories (Step 19, ADR 0019)

- **Migration.** Run `pnpm db:migrate` in `services/activities` to add the `ActivityResult` and `Story` tables. On first start the service seeds 4 stories, one of them members only.
- **Children:**
  - the games are at `/ar/kids/center/games/<slug>`, for `colors-shapes`, `memory-match`, `maze-coding`, `virtual-robotics` and `science-lab`;
  - the stories are at `/ar/kids/center/stories`;
  - levels open one after another, and the best stars are kept.
- **Parents** see the best level and how many levels, experiments and stories were finished on the "Activities & works" tab.
- **Staff** with `activities.manage` write and publish stories at `/ar/admin/stories`.
- **Tests:** `services/activities/test/games.e2e-spec.ts` covers the level order, keeping the best result, experiment and story keys, members-only stories, story CRUD and validation, and the parent log.

## Coloring book maker

A child writes an idea (or taps one of the «أفكار تساعدك» ideas), picks a drawing style and gets a **7-page coloring book** drawn by AI: full-page black-and-white line art, one style, the same main character on every page. Each page can be rewritten and redrawn, coloured on screen (fill and brush), and the book downloads as a printable A4 PDF with a cover.

- **Where:** children use `/ar/kids/center/books` (also on the Smart Center home as «صانع كتاب التلوين»). Parents add the child's photo on the child's «الأنشطة والأعمال» tab, at `/ar/parent/children/<id>/activities`.
- **The same face:** with the parent's photo, the child can tick «ضع صورتي في القصة». Page 1 is drawn first, and pages 2–7 are drawn from page 1 (and the photo) as reference pictures, which keeps the character and the style the same.
- **Drawing service:** OpenAI's image API (`gpt-image-1`, portrait 1024×1536) in `services/activities/src/books/image-ai.ts`. Set `OPENAI_API_KEY` in `services/activities/.env`. Without a key, the page says AI drawing is not switched on.
- **Without a key, for free:** run `pnpm image-ai:stub` (port 4098) and set `OPENAI_API_KEY=local-stub` and `OPENAI_BASE_URL=http://localhost:4098/v1`. The stub answers with simple line-art test pages.
- **Limits per child:**
  - 3 new books per 24 hours, 15 page redraws per 24 hours, 20 books kept (`packages/contracts/src/coloring-books.ts`);
  - a parent's photo up to 5 MB (JPEG, PNG, WebP);
  - a coloured page up to 3 MB.
- **Privacy:** the photo is uploaded only by the parent, kept in the private `artwork` bucket and sent to the drawing service only for books where the child chose to use it. The parent can delete it at any time. Uploads and deletions are audited.
- **The queue:** pages are drawn in the activities service, `BOOK_DRAW_CONCURRENCY` at a time (default 2). Pages cut off by a restart are drawn again on start. A page the service refuses is marked failed with a short reason, and the child can rewrite and redraw it.
- **Migration:** run `pnpm db:migrate` in `services/activities` for the `FacePhoto`, `ColoringBook` and `ColoringBookPage` tables.
- **Tests:**
  - `services/activities/test/books.e2e-spec.ts` uses a fake drawing service;
  - `apps/web/e2e/books.spec.ts` covers the whole journey in the browser. It needs activities running against the stub (the Playwright config starts the stub, not activities' settings).
