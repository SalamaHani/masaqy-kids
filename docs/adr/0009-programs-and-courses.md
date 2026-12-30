# ADR 0009 — Programs and courses

Status: accepted (Step 9, 2026-12-01)

## Context

The requirements (§4.3–4.6) ask for programs and courses with filters by age, field and level, search, sort, and detail pages. The client brochure describes 17 "schools", each a path for ages 6–16 in four stages, with projects and tools. It gives no prices, dates or session counts.

## Decision

- **Program** = a school / learning path (field, age range, level, a staged `pathway`, projects, units, tools). **Course** = a concrete sellable unit inside one program (sessions, minutes, weeks, format, price, objectives, skills, cancellation policy). Cohorts (dates, seats, trainer) are a separate model in Step 10, so one course can run many times.
- Both live in the `lms` schema of catalog-lms. A course must belong to a program (`ON DELETE RESTRICT`); deleting a program with courses answers `409`.
- **Ages are stored as a range** (`ageMin`/`ageMax`, 3–18). Filters by an age band match any overlap. This works with both the requirements' bands (4–6, 7–9, 10–12, 13–16) and the brochure's stages (6–8, 9–11, 12–14, 15–16), so the client's open choice does not block the data model.
- **Money in integer halalas** with a database `CHECK` (0 to 1,000,000 SAR). The admin types SAR, and the form converts it to halalas.
- Database `CHECK`s for the slug format, the age range, hours and session limits, so bad data cannot get in even if the API is bypassed. The API validates with zod (`.strict()`), and admin edits are written to the audit log.
- Public endpoints return **published only**. A course shows only if its program is published too. Unknown or bad filter values are ignored, not errors, because the links are shared publicly.
- Web: GET-form filters (shareable links, no JavaScript needed), cached for 60 s with the tag `catalog`, which admin saves expire.
- Seed: the 17 brochure schools as published programs, with **no courses** (no invented prices).

## Consequences

- Step 10 adds `Cohort` with a reference to `Course`. The course page then gains dates, seats, the trainer and the availability state ("available / upcoming / closed").
- Step 16 adds the "Register" button and payment. Until then the course page links to the contact form and says why.
