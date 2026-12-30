# MASAQY Kids – Future Innovators Academy

An educational platform for children aged 4–16, with three connected parts:

1. **Public website**: the academy, its programs, courses, partnerships and contact pages.
2. **LMS**: programs → courses → cohorts, lessons, assignments, quizzes, attendance, progress and certificates.
3. **Smart Learning Center**: interactive apps that run inside the platform (coloring, memory, maze coding, science lab, virtual robotics, stories, creativity studio).

Each role gets its own experience: **parent**, **child**, **trainer** and **admin**. Arabic (RTL) comes first, with English (LTR) as the second language.

## Repository layout

```
apps/web                 Next.js 16 (public site + all dashboards + Smart Center)
services/gateway         NestJS API gateway (auth guard, RBAC, rate limit, Swagger)
services/identity        users, roles, parents, children, consents, sessions, audit
services/catalog-lms     CMS, programs, courses, cohorts, lessons, assignments, certificates
services/activities      activity registry, sessions, coloring templates, artwork
services/billing         orders, Moyasar payments, invoices, refunds
services/notifications   email + in-app notifications (RabbitMQ consumers)
packages/config          shared TypeScript presets
packages/ui              design tokens + shared React components
packages/contracts       shared DTO and event types
packages/activities      Smart Center apps (one module per app)
infra/                   docker / k8s
docs/                    architecture, ADRs, roadmap, design system, requirements
```

The folders fill in over the 20-step roadmap. See [docs/roadmap.md](docs/roadmap.md).

## Requirements

- Node 22+, pnpm 9, Docker Desktop

## Commands

```bash
pnpm install
pnpm lint          # eslint + per-package lint
pnpm typecheck
pnpm test
pnpm format:check
```

## Docs

- [Architecture (Phase 1 report)](docs/architecture.md)
- [Roadmap: 20 steps](docs/roadmap.md)
- [Architecture decision records](docs/adr/)
- [Requirements (Arabic PDF)](docs/requirements/MASAQY_Kids_Platform_Analysis_AR.docx.pdf)
