# ADR 0015: Certificates, the projects gallery, and live consent

Status: accepted (Step 15, 2026-12-03)

## Context

Requirements §7.6 ask for an electronic certificate when a child completes a course. It must carry the child's name "according to the parent's settings", the course, the completion date, the academy logo and a verification code. Requirements §4.8 ask for a projects gallery (robotics, AI, coding, engineering, science, inventions, creative projects). Nothing identifying a child (photos, name, voice, work) may be published without separate, explicit parental consent, and withdrawing consent must remove what was published.

Consent lives in identity (`ConsentRecord`, append-only, Step 6). Certificates and projects belong in catalog-lms, next to courses and enrollments.

## Decision

### Service-to-service lookup

- Identity exposes `POST /internal/children/lookup` (up to 200 ids). It returns each child's display name, certificate name, parent id and **current** consents (the newest record per type).
- It is protected twice. First, the gateway's route table does not contain `/internal`, so the endpoint is unreachable from outside (a gateway test asserts the 404). Second, it requires a shared `INTERNAL_API_KEY` (32+ characters, compared in constant time, kept in each service's git-ignored `.env`).
- catalog-lms calls it through an injectable `IdentityClient` with a 3-second timeout. **It never stores consent.** It asks every time it matters, so a parent's change takes effect at once and no copy can drift. Tests inject a fake client.

### Certificates

- **Who issues and when.** The group's trainer (or an admin with `catalog.manage`) issues a certificate from the group report once a child has completed every published lesson. The report shows an "eligible" flag per child and an "issue for all" button. Issuing marks the enrollment COMPLETED.
- **The name** is the parent's **certificate name** (a new optional field on the child profile, editable by the parent; empty means the display name), read from identity at the moment of issue.
- **Snapshot.** The row stores everything printed (name, course and program names, hours, completion date), so later renames never change an issued certificate. The completion date is the last lesson completion; hours are the group's scheduled minutes.
- **The PDF** is rendered on demand from that snapshot with pdfkit: A4 landscape, Arabic first with an English line, the brand frame, the logo, the code and the verify URL.
  - Fonts: Cairo and Tajawal, OFL, in `services/catalog-lms/assets/fonts` with their licences.
  - pdfkit drops spaces between Arabic words, so lines are laid out word by word from right to left. Latin runs and numbers stay together, left to right (`bidiRuns`, unit-tested). The output was checked visually.
- **Who can download** the PDF: the parent (`/family/...`), the child (`/learn/...`) and the group's staff (`/teach/...`). An admin can revoke a certificate with a reason; a revoked certificate's PDF answers 410 and verification shows "revoked".
- **Codes and public verification.**
  - Codes look like `MK-XXXX-XXXX`: 8 random characters from 31 unambiguous ones (no 0/O, 1/I/L), unique in the database.
  - Verification is public: `GET /catalog/certificates/:code`, the website's `/verify` page.
  - It shows validity, course, program, date and hours, but only a **masked** name (`ن••• س•• ا•••••`).
  - A verifier who holds the paper certificate can type the name and get "matches / does not match". The comparison uses the same Arabic-aware normaliser as quiz short answers. The child's name is never shown to strangers.

### Projects gallery

- **Submitting.** A child submits a project from the kids space: title, field, a description, 1–4 photos, and the wish to show their first name. The child may have at most 5 projects waiting for review.
- **Photos.**
  - Accepted as PNG, JPEG or WebP, up to 5 MB.
  - The type is checked by its first bytes, and **metadata is stripped before storage**: EXIF (including GPS location), XMP, IPTC and text comments. The image itself is not re-encoded. A malformed file is refused.
  - Photos are stored in a new private `projects` bucket.
- **Review.** Staff with `gallery.moderate` approve or reject, and mark whether a photo shows the child.
  - Approval re-checks consent live: `PUBLISH_WORK` is required, plus `PUBLISH_IMAGE` if the child appears. If identity cannot answer, nothing is approved.
  - An approved project can be unpublished (rejected with a note).
- **Public visibility** = APPROVED **and** the consents allow it **right now**, read live on every gallery request. The child's first name is shown only with `showName` and `PUBLISH_NAME`.
  - The public pages and photos are not cached (`no-store`), and projects are `noindex`.
  - If identity is down, the public gallery answers 503 (**fail closed**) rather than risk showing something a parent withdrew.
- **Withdrawal.**
  - Withdrawing a consent hides the project immediately; the parent's page explains why it is hidden.
  - A parent can also delete a project for good: it is marked WITHDRAWN and its photos are deleted from storage.

## Consequences

- Consent is enforced at read time in one function (`visibility()`), which is easy to test and hard to bypass. The price is one internal call per gallery request (batched). That is fine at this scale. A short-lived cache, or events from identity in Step 17, could reduce it later without changing the rule.
- `INTERNAL_API_KEY` must be set in production for both services (and rotated together).
- Sample gallery content is not seeded: a project needs a real child and real consents.
