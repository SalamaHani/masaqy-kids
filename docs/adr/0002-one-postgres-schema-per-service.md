# ADR 0002 — One PostgreSQL instance, one schema per service

- Status: accepted (2026-11-29)

## Decision

All services use one PostgreSQL 16 instance. Each service gets its own schema (`identity`, `lms`, `activities`, `billing`, `notifications`) and its own Prisma client and migrations. A service's database role can only access its own schema.

## Why

It gives us data ownership without running five database servers. Backups and restores also stay simple (one `pg_dump`).

## Rules

- No foreign keys or joins across schemas. A cross-service reference is a plain UUID column.
- When a service needs another service's data, it calls that service's API or keeps a projection fed by events.
- We can later move any schema to its own instance without changing code.
