# ADR 0017: Notifications, domain events and the transactional outbox

Status: accepted (Step 17, 2026-12-06)

## Context

Parents need to hear about things that happen in other services: a payment went through, a refund was issued, a child was enrolled by staff, a certificate was issued, a project was approved or declined, homework was reviewed, a child was absent (ADR 0014), and a session is coming up. The team needs an alert when someone sends the contact or partnership form (ADR 0008). The architecture (ADR 0001) gives this to a separate notifications service, fed by RabbitMQ.

Two failures must not happen. An email must not be sent for a change that was rolled back. A change must not be committed without its notification being sent eventually. Writing to the database and then publishing to RabbitMQ in a second step allows both.

## Decision

### Events and the outbox

- **Typed contracts.** Events are listed in `@masaqy/contracts` (`events.ts`): `billing.order.paid`, `billing.order.refunded`, `lms.enrollment.activated`, `lms.certificate.issued`, `lms.project.reviewed`, `lms.submission.reviewed`, `lms.attendance.absent` and `cms.form.submitted`.
- **Envelope.** Each event travels in an envelope `{ id, type, occurredAt, source, payload }`.
- **What payloads carry.** Ids and the few display texts a message needs: the child's name and the course name in both languages. They never carry contact details, tokens or card data.
- **Transactional outbox.** billing and catalog-lms each have an `OutboxEvent` table. The event row is written **in the same database transaction** as the change it describes (`outboxEvent(type, payload)` from nest-common), so an event exists if and only if the change does.
- **Each event is written once per real change.** Re-saving the same attendance mark, review decision or homework review does not write a second event.
- **Relay.** An `OutboxRelay` in each service polls its table every second and publishes the oldest events first. Publishing uses a confirm channel to the durable topic exchange `masaqy.events`, with the event type as the routing key. A row is stamped `publishedAt` only after the broker confirms it.
- **Relay failures.** A failure stops the pass, to keep the order, and is recorded in `attempts` and `lastError`. After 25 failures the row stays in the table for a person to look at.
- **Running without RabbitMQ.** Without `RABBITMQ_URL` (tests, or a laptop without the broker) nothing is published and events wait in the table. `/health/ready` reports `events` down while the broker is configured but unreachable.

### The notifications service (port 4005, schema `notifications`)

- **Consuming.** The service consumes the durable queue `notifications.events`, bound to every event type, with manual acknowledgement and a prefetch of 10.
- **Failed messages.** A message that fails is retried once. If it fails again it goes to `notifications.events.dead`, where a person can inspect it in the RabbitMQ UI instead of the message looping forever. A message that cannot be read goes there straight away.
- **Idempotent intake.** Delivery is at least once. The handler first inserts the event id into `ProcessedEvent` with `ON CONFLICT DO NOTHING`. If the id was already there, it does nothing.
- **What the handler writes.** It writes the inbox rows (`Notification`, both languages stored) and queued emails (`EmailDelivery`) in the same transaction.
- **No network calls in the handler.** A slow neighbour therefore cannot push an event into the dead-letter queue.
- **Email sender.** A loop runs every 5 seconds and leases due rows, so two instances never send the same email.
  - **Addressing.** It looks up the recipients' address, name and language from identity's new `POST /internal/users/lookup`. The lookup happens at sending time, so a changed email or language is respected and addresses are never copied into events.
  - **Rendering.** It renders the email in the recipient's language: right to left in Arabic, the same look as identity's emails, with every value HTML-escaped.
  - **Sending.** Emails go out through nodemailer over SMTP, which is Mailpit locally.
  - **Retries.** A failure of SMTP or identity reschedules the email with exponential backoff (1, 2, 4 … minutes, capped at 6 hours). The email is marked `FAILED` after 8 attempts.
  - **Skipped accounts.** Disabled or unknown accounts get `SKIPPED`: nothing is sent.
- **What goes where.**

  | Event                                                                                  | Inbox | Email                                                                                   |
  | -------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------- |
  | Payments, refunds, enrolment, certificate, project decision, absence, session reminder | yes   | yes                                                                                     |
  | Homework reviewed (frequent, not urgent)                                               | yes   | no                                                                                      |
  | Contact or partnership form                                                            | no    | yes, to `TEAM_ALERT_EMAILS` only, with only a link to the admin page (no form contents) |

- **Reminders.** Every 15 minutes the service asks catalog-lms (`GET /internal/sessions/upcoming`, a window of at most 48 hours) for sessions starting in the next `REMINDER_HOURS_BEFORE` hours (default 24). It queues one reminder per child and session, keyed `reminder:<session>:<enrollment>`, so each is sent once however often the job runs.
- **Retention.** An hourly job deletes read notifications after 180 days, sent or skipped emails after 30 days (they name children) and idempotency keys after 180 days.
- **The inbox API.** The gateway routes `/notifications`, required auth, adult tokens only. It offers the list (newest first, keyset pagination by `createdAt, id`), `unread-count`, `:id/read` and `read-all`. Every query is scoped to the token's user id; another user's id changes nothing.

### Identity's security emails stay in identity

The verify-email, reset-password, account-exists and staff-invite emails stay in identity and are sent directly over SMTP. Their one-time links are credentials: putting them in a queue message, an outbox row or the notifications database would spread secrets across more stores and logs. They are also synchronous to a user action, which shows "check your inbox" at once. This narrows the plan in ADR 0005, which had them moving to notifications.

### Web

- Parent, trainer and admin headers show a bell with the unread count. It is server-rendered inside `<Suspense>`, so a slow notifications service never delays the page, and if the service is down the bell just shows no count.
- `/[lang]/account/notifications` lists the inbox. Opening a notification marks it read and goes to its page. The link is checked against an allow-list of in-app paths, so it cannot become an open redirect.

## Consequences

- Every new cross-service side effect follows the same recipe: add the event to the contracts, write it with `outboxEvent` in the transaction, and handle it in notifications (or a future consumer).
- A notification arrives within a few seconds of the change, not instantly.
- Run one relay per publishing service. A second instance would publish duplicates, which consumers absorb by id, but it wastes work.
- The dead-letter queue and `OutboxEvent.lastError` need watching in production. Step 25 (observability) will add alerts.
- Not done yet: SMS or WhatsApp, user notification preferences, and real-time push for the bell (it refreshes on navigation).
