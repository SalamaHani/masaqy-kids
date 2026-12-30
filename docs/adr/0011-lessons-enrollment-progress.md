# ADR 0011: Modules, lessons, enrollments and progress

Status: accepted (Step 11, 2026-12-01)

## Context

Requirements §5 ask for course content (modules → lessons of type video, text, file, activity, quiz, live), uploads, a lesson page and progress tracking. Only enrolled children may open lessons. Online checkout comes in Step 16, but the academy also takes cash, scholarships and school groups. Quizzes come in Step 13 and Smart Center activities in Step 18.

## Decision

- **Content** (`lms` schema): `CourseModule` (ordered, per course) → `Lesson` (ordered, per module). Lesson types are `VIDEO | TEXT | FILE | LIVE | QUIZ | ACTIVITY`. Only the first four can be created now. `QUIZ` and `ACTIVITY` are rejected with a clear message until their steps, so they are never half-working. Database `CHECK`s enforce what each type needs: a file for video and file lessons, Arabic text for text lessons, an https link for live lessons.
- **Files**: `LessonFile` rows point to the private `lms-media` bucket. Uploads are checked by their first bytes (PDF, PNG, JPEG, WebP, MP4, WebM, MP3; up to 200 MB). The file name is kept only for display. Files are **streamed through our own origin** (gateway → web route), with `nosniff` and single byte ranges so videos can seek. There are no public or signed S3 links, so a link copied from a child's browser stops working without the child's session.
- **Uploads bypass server actions**: 200 MB is too much for a server action. The admin form posts multipart to a same-origin route handler (Origin checked, adult cookie), which streams the body to the gateway. The gateway allows large bodies on `/admin/catalog/lesson-files` only.
- **Live lessons** link out, which is the one exception to "no links out of the kids space". The host must be on an allow list (Zoom, Google Meet, Microsoft Teams, https only, no user:pass), checked in the API and in `@masaqy/contracts`.
- **Enrollment** (`Enrollment`: child, parent, cohort, status `ACTIVE | COMPLETED | CANCELLED`, source `MANUAL | PAYMENT`, unique per child and cohort). Staff with `enrollments.manage` add children by hand. The web action re-reads the child from identity (`GET /admin/users/:id/children`, audited there) and never trusts a name from the form. Seats are taken and returned with one guarded `UPDATE`, so groups can't be overbooked. Cancelling keeps progress, so re-enrolling restores it. A group with enrollment rows can't be deleted.
- **Learning API** (`/learn/*`, child tokens only at the gateway and in the service): every query is scoped to the token's `sub`. "Not enrolled" and "does not exist" both answer 404. Children see only published lessons. Opening a lesson starts it, "I finished" completes it, and status only moves forward.
- **Progress** (`LessonProgress`, unique per enrollment and lesson) counts published lessons only, so unpublishing a lesson doesn't leave a course stuck below 100%.
- **Deleting safely**: a lesson someone has started can't be deleted (unpublish it instead), a module with lessons can't be deleted, and a file in use can't be deleted.

## Consequences

- Step 12 builds the full kids dashboard on `/learn/courses` and can add resuming videos (the `positionSec` column exists for that).
- Step 13 enables `QUIZ` lessons, Step 18 enables `ACTIVITY` lessons, and Step 16 adds `PAYMENT` enrollments using the same seat rule.
- Large videos go through the web server and gateway. If that becomes a bottleneck, the fix is a CDN with signed, short-lived URLs, decided then.
