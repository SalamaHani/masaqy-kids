# ADR 0004 — Child accounts are owned by parents; publishing needs consent + approval

- Status: accepted (2026-11-29)

## Decision

- Only a parent can create a child account. A child has no email or phone number.
- A child signs in with a username + picture PIN, or through "switch to child" from the parent's session.
- A child token has the `child` scope. It can only reach kids/learn endpoints and its own data.
- Child data we keep: display name, birth year or age group, interests, level. Nothing more.
- `Consent` rows exist per type (`PUBLISH_NAME`, `PUBLISH_IMAGE`, `PUBLISH_VOICE`, `PUBLISH_WORK`). Nothing is published by default.
- Public gallery items need a granted consent **and** admin approval. When a parent revokes consent, the item is unpublished in the same transaction (see the event `consent.revoked`).
- Trainers only see children in cohorts assigned to them, and they never see payment or parent-contact data. Ownership is checked inside each service, not only in the gateway.
- The `/kids` and `/learn` areas have no external links, no chat and no ads, and use a strict CSP.

## Compliance

Before launch, the client's legal team reviews the platform against Saudi PDPL. We provide the technical controls: retention settings, a deletion-request flow and audit logs.
