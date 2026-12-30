# Roadmap: 20 steps

Rule: after every step we run lint/typecheck/tests, report the results, and **wait for approval** before the next step.

| #   | Step                                                                                                      | Size | Status  |
| --- | --------------------------------------------------------------------------------------------------------- | ---- | ------- |
| 1   | Own git repo, monorepo scaffold, lint/format/tsconfig, docs + ADRs                                        | S    | ✅ done |
| 2   | Docker Compose infra (Postgres, Redis, RabbitMQ, SeaweedFS S3, Mailpit), `.env.example`, shared Nest libs | M    | ✅ done |
| 3   | Design system (logo tokens, typography, RTL/LTR, `packages/ui`), `docs/design-system.md`                  | M    | ✅ done |
| 4   | identity service: users, RBAC, auth flows, email verification, password reset, audit log                  | L    | ✅ done |
| 5   | api-gateway (guards, RBAC, rate limit, Swagger) + web auth pages                                          | M    | ✅ done |
| 6   | Parent & child profiles, consents, parent dashboard shell, child PIN login                                | M    | ✅ done |
| 7   | CMS: pages/sections, FAQ, settings, partnership + contact forms, admin CRUD                               | M    | ✅ done |
| 8   | Public site pages (ar/en)                                                                                 | L    | ✅ done |
| 9   | Programs & courses: filters/search/sort, details pages                                                    | M    | ✅ done |
| 10  | Cohorts, schedules, seats, open/close enrollment                                                          | M    | ✅ done |
| 11  | Modules & lessons, uploads, lesson page + progress                                                        | L    | ✅ done |
| 12  | Kids dashboard                                                                                            | M    | ✅ done |
| 13  | Assignments, submissions, quizzes                                                                         | L    | ✅ done |
| 14  | Trainer dashboard + attendance + group report                                                             | M    | ✅ done |
| 15  | Certificates (PDF + verify) + projects gallery with consent/approval                                      | M    | ✅ done |
| 16  | Billing + Moyasar + full enrollment journey                                                               | L    | ⏳ next |
| 17  | Notifications service (email + in-app + reminders)                                                        | M    | ✅ done |
| 18  | Smart Center core + Smart Coloring + Creativity Studio                                                    | L    | ✅ done |
| 19  | Colors & Shapes, Memory, Maze Coding, Science Lab, Virtual Robotics, Smart Stories                        | XL   | ✅ done |
| 20  | Reports, support tickets, security review, e2e, backup/restore, CI/CD, K8s, deployment docs               | L    |         |
