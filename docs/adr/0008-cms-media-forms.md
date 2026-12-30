# ADR 0008 — Website content (CMS), media library and public forms

- Status: accepted (2026-12-01)

## Decision

**Service:** the content system lives in `services/catalog-lms` (schema `lms`, port 4002). Programs, courses and lessons join it in Steps 9–11.

**Shared auth:** the access-token guard moved to `@masaqy/nest-common` (`accessGuardProviders`, `@Public`, `@RequirePermissions`, `@RequireRole`, `@ChildOnly`, `@Auth`). Every service except identity uses it. It verifies tokens with identity's public JWKS and denies by default.

**Pages and sections**

- The set of pages is fixed because they map to site routes: home, about, schools, smart-center, contact, privacy, terms.
- Each page is an ordered list of sections of 4 types: `HERO`, `TEXT`, `CARDS`, `CTA`. Every text exists in Arabic and English; English falls back to Arabic when it is empty.
- Section content is JSON, validated per type with strict zod schemas: unknown keys are rejected, lengths are capped and Arabic is required. Links must be internal paths (`/programs`) or `https://`. `javascript:`, `http:` and protocol-relative `//host` links are refused.
- Body text is plain text (paragraphs and "- " lists) rendered as React text nodes. No HTML is ever stored or rendered from the CMS.
- Privacy and terms are seeded as **unpublished drafts** listing what the final text must cover. Their content must come from the academy after a PDPL review.

**Media**

- Images go into the private `cms-media` bucket and are served through `GET /media/:id`, then by the web route `/api/media/:id`. Responses use immutable caching and `nosniff`.
- Only PNG, JPEG and WebP up to 5 MB are accepted, recognized from the **file bytes**, not the name or declared type. SVG is refused because it can carry scripts.
- Width and height are read from the image header, so pages do not shift while images load.
- An image used by a section cannot be deleted (409).

**Forms**

- Partnership request (fields from requirements §4.7) and contact message (§4.10).
- Gateway limits: 3 partnership requests and 5 contact messages per hour per IP.
- A hidden honeypot field: when it is filled, the answer is still 202 but nothing is stored.
- Phones are stored in international format. The sender's IP is stored but never returned by the admin API.
- Partnership requests need `partnerships.manage`; contact messages need `support.manage`.

**Audit:** every staff change is written to an append-only `AuditLog` in the `lms` schema. Form contents and internal notes are never copied into it.

**Prisma:** each service generates its own client into `services/<name>/generated/prisma`. A shared `@prisma/client` was being overwritten by whichever service generated last, which broke identity at runtime.

## Consequences

- Public pages are cached for 60 seconds with the tag `cms`, and admin saves expire it immediately (`updateTag`).
- Email alerts to the team for new requests come with the notifications service (Step 17).
- A CAPTCHA can be added later if the honeypot and rate limits are not enough.
