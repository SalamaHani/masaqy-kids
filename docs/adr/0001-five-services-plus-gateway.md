# ADR 0001 — Five NestJS services + an API gateway

- Status: accepted (2026-11-29)

## Context

The brief asks for NestJS microservices "with clear boundaries" but also says "no unnecessary microservices". The domain has about 25 entities.

## Decision

Use `gateway` + `identity`, `catalog-lms`, `activities`, `billing` and `notifications`.
The services talk to each other in two ways: synchronous HTTP through the gateway for reads, and RabbitMQ domain events for side effects.

## Consequences

- Each service owns its data and has one reason to change (people, learning content, play, money, messaging).
- Attendance, certificates, CMS and the gallery stay inside `catalog-lms`. Splitting them out would only add network hops.
- A modular monolith would be cheaper to run. We accept the extra operational cost because the client asked for microservices and the team already runs this pattern (INVEX, UNQURO).
