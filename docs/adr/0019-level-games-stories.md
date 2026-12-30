# ADR 0019: Level games, Science Lab and Smart Stories

Status: accepted (Step 19, 2026-12-06)

## Context

Step 19 adds the remaining six Smart Center apps (requirements §5.3 to §5.8):

- Colours & Shapes;
- Memory;
- Maze Coding;
- Science Lab;
- Virtual Robotics;
- Smart Stories.

They all need levels from simple to harder, encouraging feedback and a saved result for each child. Parents must see progress, with no ranking between children. Science Lab must give adult-supervision instructions for anything done off-screen. Stories need pictures, optional narration, choices and questions, and admins must be able to add new ones.

## Decision

### Game content is code; results are data

- **The players live in the web app** (`apps/web/src/components/activities/games/`), as in ADR 0018. Each game generates its own tasks or reads them from typed tables in its file, in Arabic and English. No game needs a database round trip to play.
- **The maze and robotics levels** use one pure engine (`code-engine.ts`: run, shortest, starsFor). A script checks that every level can be solved within its command limit, and that each failure is reported correctly (wall, box, off the path, stopped short, missed batteries).
- **`LEVEL_COUNTS` and `SCIENCE_EXPERIMENTS`** live in `@masaqy/contracts`. The service checks results against them.

### One results table (`ActivityResult`)

- **One row per child, activity and key:**
  - the key is the level number (`"1"`…`"n"`) for level games;
  - it is the experiment slug for the Science Lab;
  - it is the story id for stories.
- **A replay never lowers a result.** The service keeps the best stars (1–3) and the best score, and counts plays.
- **Levels open in order.** Level n is accepted only once level n−1 has a result (`LEVEL_LOCKED`). The browser shows the same rule, and the server enforces it.
- **No points table and no comparisons.** Results feed the parent log: `bestLevel` is the highest level finished, and `resultsDone` counts levels, experiments and stories finished.

### Smart Stories are data, edited as forms

- **A story** is stored as a row whose `content` field is versioned JSON (`v: 1`).
- **Each page** has bilingual text and a scene: one of 8 backdrops plus up to 6 characters from a fixed set, placed in percent coordinates. A page can also have choices that lead to page ids, or be marked as an ending page.
- **Questions** come after the story.
- **Pictures are vector drawings in the app.** That keeps stories small and safe, with no uploads to review, and every story uses the same visual style. The schema only accepts the known backdrop and character names.
- **The service checks content with zod.** It rejects duplicate page ids, choices that lead to a missing page, and answers outside the options. It also caps pages, questions and text length. Seeded stories go through the same check.
- **Staff with `activities.manage`** write stories at `/admin/stories` as drafts, preview the scenes as they edit, and publish them. Every change is audited (`story.created`, `story.updated`, `story.deleted`).
- **Members-only stories** follow the same membership rule as members-only drawings.

### Sound and narration stay in the browser

- **Tones** are made with Web Audio, so there are no sound files. The sound switch is remembered on the device.
- **"Listen"** uses the browser's own `speechSynthesis`. Nothing is sent to a server, and the button is hidden where the browser has no speech support.

## Consequences

- **New levels and experiments** need a web release and a matching `LEVEL_COUNTS` change. New stories do not.
- **Results for a deleted story** stay in the child's history.
- **Recorded narration and drawn pictures** could be added later as new fields under a content `v: 2`, without breaking existing stories.
