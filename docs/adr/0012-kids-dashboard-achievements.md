# ADR 0012: Kids dashboard and achievements

Status: accepted (Step 12, 2026-12-01)

## Context

Requirements §6.4 describe the child's space: welcome, courses, lessons, activities, projects, achievements and progress. Activities arrive with the Smart Learning Center (Step 18) and projects with the gallery (Step 15). Children are 4 to 16, so motivation must never turn into comparison or pressure.

## Decision

- **One call, real data only**: `GET /learn/dashboard` (child tokens only) returns courses, the lesson to continue, the next 3 class sessions of the child's groups, the last 7 days, totals and achievements. The dashboard shows no sections for activities or projects until those features exist, with no empty boxes and no "coming soon" buttons.
- **Achievements are computed, not stored**: `computeAchievements` in `@masaqy/contracts` is one pure function with unit tests. It runs over the child's finished lessons, each counted once at its first completion. Each badge is dated by the lesson that earned it. Because nothing is stored, badges can't drift out of sync with progress, and changing a rule later needs no data migration. Finishing a lesson again keeps its first completion time.
- **Badges** (7): first lesson, 5 lessons, 20 lessons, 60 minutes of learning, first finished course (every published lesson done), 3 days in a row, 2 different fields. Every badge is about the child alone. **No leaderboards, no ranks, no comparing children.**
- **Days are Saudi days** (fixed +03:00). A streak stays alive until the end of the day after the child last learned.
- **Video resume**: the player saves the position on pause, when the tab is hidden, and every 15 seconds while playing. It goes through a same-origin route to `PUT /learn/lessons/:id/position`, which accepts video lessons only. It resumes unless the child was within 5 seconds of the end. A failed save is ignored silently.
- **Kids menu**: "My space" and "My achievements". Every link stays inside `/kids`; the browser test checks every link on the page.

## Consequences

- Steps 15 and 18 add projects and activities to the same dashboard call, and can add matching badges in the same function.
- The dashboard does a few queries per course. That's fine for the expected number of courses per child (under 10). If it grows, cache the summary per child.
