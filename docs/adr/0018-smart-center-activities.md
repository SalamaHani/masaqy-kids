# ADR 0018: Smart Center, Smart Coloring and Creativity Studio

Status: accepted (Step 18, 2026-12-06)

## Context

The Smart Center (requirements §5) is the children's app area. It needs:

- a home page with categories, most-used, new, for-my-age and unfinished activities;
- a details page per activity;
- standalone players;
- saved progress;
- a parent log of what was used, with no ranking between children.

The first two players are Smart Coloring (§5.2) and the Creativity Studio (§5.9). Coloring needs these tools: palette, brush, a fill that stays inside one closed area, eraser, undo/redo, brush size, reset, save and "my work". Admins add drawings sorted by category and age, with free and members-only drawings. Parents can download saved works, and nothing is ever published automatically. File size and the number of saved works per child are capped.

## Decision

### The activities service (port 4004, schema `activities`)

- **What it owns.** Play sessions, the coloring library (categories and drawings) and the children's saved works. Images go in the `artwork` bucket, which is private and served only through the service.
- **Routes:**
  - `/play/*` takes child tokens only;
  - `/activity-log/*` serves a parent their own children only;
  - `/admin/activities/*` needs `activities.manage`.
- **Ownership checks.** The parent check asks identity (`/internal/children/lookup`) whether the child belongs to the caller. A work also stores the `parentId` copied from the child's token, and that link is checked again on every parent download.
- **Members-only drawings.** These need a place in a group (an ACTIVE or COMPLETED enrollment), which catalog-lms answers at `POST /internal/children/membership`. If catalog-lms is down, members-only drawings stay locked, and free ones still work.
- **Sessions.** A session starts at the child's first real action, not when a page opens. The browser reports visible time on save and when the page is hidden. The service never trusts more time than its own clock allows, plus 5 seconds, with a cap of 4 hours. The duration only grows, and once "completed" is set it stays set.

### The activity registry is code, in `@masaqy/contracts`

- **The registry.** `ACTIVITIES` lists every activity: slug, category, bilingual name, summary and how-to, ages, skills, difficulty, minutes, `live` and `addedOn`. The home page and the parent log both read it.
- **Players.** They live in `apps/web/src/components/activities/`, not in `packages/activities/<slug>` as `architecture.md` first planned. Only the web app renders them, and a package per player would add build steps for no gain. To add an app, add a registry row and a player, then set `live: true`.
- **Coming soon.** The Step 19 activities are already listed with `live: false`, so the center and details pages show them as "coming soon".

### Drawings are stored as shapes, never as SVG

- **Upload.** Admins upload an SVG of up to 400 KB. `importSvg` parses it with DOCTYPE and entities refused.
- **What survives.** Only `path`, `circle`, `ellipse`, `rect`, `polygon`, `polyline` and `line` are kept, as plain numbers and path data checked against a strict character set. Transforms are kept only when they are plain number lists.
- **Fill areas and lines.** Closed shapes with a fill become colourable **regions**. Shapes with `fill="none"`, lines and polylines become outline-only **lines**.
- **What is dropped.** Scripts, styles, images, text, links and event handlers are dropped and counted, so the admin sees what was ignored.
- **The fill cannot leak.** Each region is its own shape, so the fill colours exactly that area. No pixel flood fill means no leaks through small gaps and no anti-aliasing halos. Brush strokes are drawn above the colours, and the drawing's lines are always drawn on top.
- **Starter library.** The service seeds 8 categories and 13 starter drawings on first start.

### Saved works are a PNG plus a state

- **What is saved.** The board renders its SVG to a canvas PNG (longest side 1200 px, or 800 if the file would pass 2 MB). It sends the PNG together with a JSON state of at most 600 KB:
  - coloring saves `{fills by region, strokes}`;
  - the studio saves `{background, strokes, shapes, stickers}`.
- **Checks.** The service checks the PNG signature and size (up to 3000×3000) and validates the state with zod before storing either.
- **Reopening.** `?artwork=` restores the state exactly, so the child keeps working where they stopped. Saving again replaces the picture.
- **Limits.** A child can keep at most 60 works and must delete one to save more.
- **Privacy.** Works are private to the child and their parent. The parent can view or download them (as an attachment, with `nosniff`). Nothing is ever published from here.

## Consequences

- New players only need to be written in the web app. The service already stores their sessions and works, with `level` and `score` fields ready for Step 19 games.
- The coloring board handles touch and mouse through pointer events (`touch-action: none`). It has undo and redo, including Ctrl+Z and Ctrl+Y.
- Coloring the drawing itself still needs a pointer; there is no keyboard way to pick an area yet. The other controls work from the keyboard.
- Uploaded SVGs that build their areas from strokes alone, without closed filled shapes, are rejected ("no closed shapes to colour"). The content team must draw closed shapes.
