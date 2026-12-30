# Design system

Source of truth: `packages/ui` (tokens in `src/styles/tokens.css`, components in `src/components`).
Live reference: `/ar/styleguide` and `/en/styleguide` (not indexed by search engines).

> Figma is not connected, so this file and the style guide page serve as the design spec. When Figma access is available, the same tokens can be exported there.

## 1. Direction

The logo has a bold plum "7" holding a blue capsule set at an angle. That **capsule** is our one memorable element: pill-shaped buttons and tags, plus a tilted capsule shape (`<Capsule/>`) used **once per view** as decoration. Everything else stays calm and readable. The audience is Saudi parents (trust, clarity) and children aged 4–16 (play, big targets).

What we avoid on purpose:

- a cream background
- the same card + shadow on everything
- all-caps labels
- gradients as decoration (the only gradient is inside the capsule, as in the logo)
- letter-spacing on Arabic

## 2. Color

| Token                                      | Hex                   | Use                                             |
| ------------------------------------------ | --------------------- | ----------------------------------------------- |
| `plum-600`                                 | `#7E2A86`             | Main action, headings, brand bands              |
| `plum-700`                                 | `#66206D`             | Hover, heading text on light backgrounds        |
| `plum-50/100/200`                          | tints                 | Soft buttons, tags, focus borders               |
| `blue-500`                                 | `#2384C6`             | Learning and play actions, links, kids progress |
| `sky-300` / `sky-200`                      | `#9AD2F2` / `#C9E8F9` | Kids backgrounds, play cards                    |
| `sun-400`                                  | `#FFC845`             | Achievements and badges **only**                |
| `ink`                                      | `#241A33`             | Body text (plum-tinted, not pure black)         |
| `ink-soft` / `ink-muted`                   | `#4D4360` / `#6E6680` | Secondary text / hints                          |
| `line` / `line-strong`                     | `#E4E0EC` / `#CBC4D8` | Borders                                         |
| `paper`                                    | `#FBFAFE`             | Page background                                 |
| `success` / `warning` / `danger` (+ `-bg`) |                       | Payment states, form errors                     |

Contrast: `ink`, `ink-soft` and `ink-muted` on `paper`/white pass WCAG AA for body text. White text is used only on `plum-600`, `blue-500` and `danger`. Never put white text on `sky` or `sun`.

## 3. Type

| Family                                         | Role                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Readex Pro** (Arabic + Latin, variable)      | Everything: UI, body, headings. Its squared geometric forms match the logo's wordmark. |
| **Baloo Bhaijaan 2** (Arabic + Latin, rounded) | Kids space headings only (`font-play`). Never for body text.                           |

Scale (rem): 0.875 small · 1 body · 1.25 lead · 1.5 h3 · 1.875 h2 · 2.5–3 h1 · 3.5 display.
Line height: 1.7 for Arabic, 1.6 for English, tight (1.15) for display.
Line length: at most about 65 characters (`max-w-[60ch]`).
Kids surface body text starts at 1.25rem.
Arabic rules: no italics, no letter-spacing, no all-caps equivalents. Numbers stay Western (0–9) unless the client asks otherwise.

## 4. Surfaces

Set `data-surface` on a layout root. The same components then change size and density automatically.

| Surface  | Used by                            | Body text | Control height | Control radius | Card radius |
| -------- | ---------------------------------- | --------- | -------------- | -------------- | ----------- |
| `site`   | public website                     | 16px      | 44px           | capsule        | 20px        |
| `parent` | parent dashboard                   | 16px      | 44px           | capsule        | 16px        |
| `kids`   | kids space + Smart Learning Center | 20px      | 60px           | capsule        | 32px        |
| `staff`  | trainer + admin                    | 15px      | 40px           | 10px           | 12px        |

## 5. RTL / LTR

- `<html lang dir>` is set from the URL (`/ar` → rtl, `/en` → ltr). Arabic is the default.
- Use **logical** utilities only: `ms-/me-`, `ps-/pe-`, `start-/end-`, `border-s/e`, `text-start/end`. Never use `left/right` or `ml/mr`.
- Directional icons (arrows, chevrons, "next/back") get the class `flip-rtl` so they mirror in Arabic. Media icons (play) and brand icons never mirror.
- Emails, phone numbers, URLs and code inside Arabic text get `dir="ltr"`.
- Progress bars fill from the reading start (right in Arabic).

## 6. Components (`@masaqy/ui`)

| Component                                 | Notes                                                                                                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button` / `buttonVariants`               | intents: `primary` (plum), `action` (blue, for learning and play), `soft`, `outline`, `ghost`, `danger`; sizes: `sm`, `md`, `lg`, `icon`. Defaults to `type="button"`. Use `buttonVariants()` to style links. |
| `Card`                                    | tones: `plain` (outline, no shadow), `tinted`, `brand`, `play` (kids).                                                                                                                                        |
| `Badge`                                   | Capsule tag: plum, blue, sky, sun, neutral, success, warning, danger.                                                                                                                                         |
| `Field` + `Input` / `Textarea` / `Select` | `Field` connects label, hint and error with `aria-describedby` and `aria-invalid`; errors use `role="alert"`.                                                                                                 |
| `Progress`                                | `aria` progressbar; `play` variant for kids. Shows a child's **own** progress only, never a ranking.                                                                                                          |
| `Capsule`                                 | Brand motif, decorative (`aria-hidden`). Once per view.                                                                                                                                                       |

Accessibility floor: visible focus ring (3px blue) everywhere, `prefers-reduced-motion` respected globally, touch targets ≥ 44px (≥ 56px in kids).

## 7. Screen specs (layout skeletons)

### Public site: Home (Step 8)

```
[logo]  الرئيسية · من نحن · البرامج · الدورات · التعلم الذكي · المدارس · تواصل   [دخول] [سجّل]
┌──────────────────────────────────────────────────────────────┐
│ H1 + short description            │  hero photo/video        │
│ [سجّل طفلك] (primary) [اكتشف برامجنا] (outline)  │  + capsule  │
└──────────────────────────────────────────────────────────────┘
About strip (3 short points, no cards)
Fields: 8 icon tiles (AI, robotics, coding, engineering, science, games, entrepreneurship, future tech)
Age groups: 4 large capsules 4–6 · 7–9 · 10–12 · 13–16 → filter programs
Featured programs: card grid (image, name, field badge, age badge, summary, details link)
Smart Learning Center teaser: kids-surface band (sky bg), 6 app tiles, [ادخل المركز]
Children's projects: only items with consent + approval
Schools & nurseries band (brand plum) + [اطلب شراكة]
Footer: links, socials, contact, privacy, terms, copyright
```

### Parent dashboard (Step 6+)

```
side nav (start side): الرئيسية · أبنائي · الدورات · الجدول · المدفوعات · الشهادات · الإشعارات · الخصوصية · الدعم
main: child switcher capsules → per-child: progress, next session, assignments due, recent activity
```

### Kids space (Step 12)

```
top: avatar + "أهلًا يا {name}" (font-play) + [exit to parent] (PIN-protected)
big tiles 2×N: دوراتي · الدرس التالي · الألعاب الذكية · مشاريعي · إنجازاتي
no external links, no prices, no parent contact data
```

### Trainer / Admin (Steps 14, 20)

```
staff surface, dense tables, filters bar, side nav; trainer sees only assigned cohorts
```

### Smart Learning Center player (Steps 18–19)

```
full-screen kids surface: [back] title · difficulty · timer(optional)
canvas/game area (touch + mouse) · bottom toolbar of 56px+ buttons
```

## 8. Brochure redesign of the public site (2026-12-01)

The client's brochure ("المطوية", Masaqy Kids profile appendix) is the visual reference for the public website, the sign-in pages and the kids-space background.

- **Colors added:** `violet-600 #5b2c91`, `violet-800 #36195f` (the gradient runs plum → violet), `aqua-400/500` (bright brochure cyan, used for rims and small accents), `lilac-50/100` (soft section backgrounds). Utilities: `.bg-brand` (main gradient), `.full-bleed` (a band that breaks out of the page container).
- **Motifs** (`apps/web/src/components/site/decor.tsx`): the wave edge (`Wave`), photos inside the logo's rounded "7" triangle (`TriangleFrame`), and slowly drifting diagonal capsules (`CapsuleStreaks`). Big headings use Baloo Bhaijaan 2 (`font-play`).
- **Motion** (`motion` library, `components/site/motion.tsx`): one staggered hero entrance, bands rising into view, counting numbers, the hero tokens floating, and the schools marquee. Everything stops when the system asks for reduced motion. The marquee pauses on hover and focus.
- **Sections:** every CMS section type has a designed layout (`components/cms/sections.tsx`). The first section of an inner page becomes a gradient banner with the page's photo. Home sections have their own layouts keyed by section key (`stats`, `about`, `journey`, `fields`, `age-groups`). Text is still edited in the admin, and an image chosen in the admin always replaces the default photo.
- **Images:** `apps/web/public/images` (WebP, 1600 px max, about 3.6 MB in total). The registry is `apps/web/src/lib/imagery.ts`. The photos of the children with the robot, the smart-city lab, the presentation, the English class and the smart home come from the client brochure. The 17 program covers (two of them brochure photos) and the smart-center, schools and parents photos were generated with Higgsfield (Nano Banana Pro) in the brochure's style. `programCover(slug)` gives a program its cover, and the program image set in the admin wins.
- **New home sections from the brochure** (seeded, editable): the numbers (`stats`), from an idea to a first model (`journey`), English for everyday life (`english`). `pnpm db:seed` adds new seed sections to an existing site in place and never changes edited ones.

## 9. Type and 21st.dev components (2026-12-01, second pass)

- **Type = the INVEX website:** Cairo (Arabic, first on Arabic pages), DM Sans (Latin copy), Outfit (Latin headings). Set in `apps/web/src/app/[lang]/layout.tsx`; the per-language stacks live in `packages/ui/src/styles/tokens.css` (`--mk-font-sans`, `--mk-font-heading`). `font-play` is now the heading font.
- **Components from 21st.dev libraries** live in `apps/web/src/components/magic/`. Each file names its source. The 21st.dev registry itself needs a signed-in API key, so these come from the same authors' public registries:
  - Magic UI (MIT): Marquee, Number Ticker, Bento Grid, Blur Fade, Magic Card, Shimmer Button (+ our `ShimmerLink`), Border Beam, Shine Border, Dot Pattern, Animated Shiny Text, Text Animate, Word Rotate
  - Kokonut UI (MIT): Background Paths
  - Aceternity UI (free licence): Timeline, Glowing Effect

  Changes to them are minimal and noted in the file header: imports, brand colors, RTL-safe sides, strict-TS `!`.

- **Where they are used:** hero and page banners = Background Paths + Text Animate + Animated Shiny Text; the numbers = Number Ticker in a Border Beam card; "what makes us different" = Bento Grid; steps, statements and feature cards = Magic Card; learning fields = Glowing Effect; age path = Timeline; featured programs = Blur Fade; schools = Marquee; photo bands = Shine Border + Dot Pattern + Shimmer link.
- **One theme:** `dark:` classes in these components only apply under an explicit `.dark` class (`@custom-variant dark` in `globals.css`), so a visitor's dark system setting cannot turn the page dark.
- **Accessibility:** Text Animate keeps one readable copy of each heading (tests check headings by accessible name). The marquee is decorative, and a hidden list carries the same links once. Every animation stops with reduced motion.

## 10. INVEX header and hero slider (2026-12-03)

- **Header = the INVEX header:** shadcn/ui NavigationMenu (copied with Sheet, Accordion and Flags from `Desktop/INVEX/src/components/ui` into `apps/web/src/components/shadcn/`, on the same `radix-ui` package). «من نحن» and «البرامج» open mega menus with a picture tile and described links (the programs menu lists the 8 learning fields). The language switch shows the other language's flag. On phones, a Sheet drawer with an Accordion. Radix gets `dir` from the page, otherwise the menus open on the wrong side in Arabic. Built in `components/site/site-header.tsx` (server: the menu data) and `site-nav.tsx` (client).
- **Hero = the INVEX slider** (`components/site/auto-slider.tsx`, copied from INVEX; `hero-slider.tsx`): full-width photos that cross-fade every 6.5 s, with dots, a pause button and translated labels. The text sits on the reading side over a violet scrim. Slides: the CMS hero, the 17 schools, then the CMS sections `smart-center` and `schools` (edited in the admin as before; they no longer repeat as bands lower down).
- **Photos** (`public/images/hero/*.webp`, Higgsfield Nano Banana Pro, 2400×1340) keep their people on the left and a calm right half for Arabic text. English mirrors them.
- **Accessibility:** hidden slides leave the accessibility tree, so the page's `h1` is a permanent visually hidden heading above the slider. The animated title on slide 1 is its visual copy.
