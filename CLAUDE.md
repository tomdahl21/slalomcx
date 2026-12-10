# CLAUDE.md

Context for Claude Code. Read this first, then the docs it points to.

## What this project is

slalomcx.com, working codename Open Studio. A full-page site where each person in Slalom's customer experience practice has a panel of their own: work they're proud of, who they are, and a customizable mini space. The site answers the question "Why is customer experience design special at Slalom?" by letting people answer it. People are the focus. Practice and capability information frames them lightly.

Owner: Tom Dahl (Senior Director of Market Solutions, Central).

## Read in this order

1. `docs/PRD.md` for what and why, scope, open questions
2. `docs/EXPERIENCE.md` for behavior and layers
3. `docs/ARCHITECTURE.md` for stack, schemas, repository interface
4. `docs/DESIGN.md` for tokens, brand rules, frame anatomy
5. `docs/INTERACTION.md` for the interaction bar, catalogue, contract and budgets. This is the second most important doc after the PRD
6. `docs/MEDIA.md` for images and video, pipeline, limits and playback rules
7. `docs/VOICE.md` before writing any user-facing text
8. `docs/BUILD-PLAN.md` for the current phase and acceptance criteria
9. `docs/LOVABLE-SETUP.md` for what has to happen in Lovable before the real backend is used

## Current phase

Phase 0 is built. At Tom's direction (December 2026) the Floor experience and the first interactions were pulled forward from Phases 0b and 1, so the feel could be judged early. Phase 2 is in progress: the editor works on local storage. The Supabase schema, policies, repository and sign-in are written and tested on PGlite, and switch on by themselves when Lovable's generated client appears, but no Lovable project is connected yet. Image uploads to storage are built the same way. Next is checking all of it on the dev project. See `docs/NOTES.md` and `docs/LOVABLE-SETUP.md`. Update this line when a phase finishes.

## Stack

Vite, React and TypeScript (strict) with React Router. Tailwind for the frame, CSS custom properties for per-person themes, Motion for UI animation, Zod for schemas, Vitest, Playwright, axe. Hosted on Lovable with Lovable Cloud as the backend (Postgres, auth, storage, realtime). Sign-in is Lovable Cloud email and password with confirmation, no Microsoft or SSO. Data behind a `Repository` interface: JSON in phases 0 to 1, Supabase from phase 2. One shared WebGL canvas for all panels. Media processing is browser-side first, see `docs/MEDIA.md`.

Lovable generated files (the Supabase client and types under `src/integrations`) are not ours. Do not edit them. List here once the project exists:
- (none yet. This repo isn't connected to a Lovable project. When it is, list the generated files here)

## Commands

```
npm run dev          # http://localhost:4317 (fixed port, strictPort)
npm run build        # tsc -b then vite build
npm run preview      # production build on :4318
npm run typecheck
npm run lint
npm run format       # prettier --write
npm run test         # vitest, tests/unit. Includes the SQL policy tests on PGlite (tests/unit/sql)
npm run test:e2e     # playwright at 1440 and 390, with axe. Reuses the dev server on 4317, or starts it
npm run seed         # validate scripts/seed/source.ts and write data/seed/*.json
npm run check        # typecheck, lint, format check, unit tests (what CI runs)
```

Vite allows one dev server per project, which is why the e2e run reuses 4317.

## Rules

**Product**
- People first. The frame is quiet and the same on every panel. Personal spaces never restyle the frame.
- A space is validated data (layout JSON and a theme). Never accept or render user-supplied HTML or scripts.
- Edit mode and view mode use the same renderer.
- Interactivity matters as much as layout. Every interaction must pass the three tests in `docs/INTERACTION.md` (screen-record, point, floor) before it joins the kit. Build and judge it in the Lab (`/lab`) first.
- Every interaction is registered through the contract in INTERACTION.md and has a keyboard path, a reduced-motion fallback, and a declared cost.
- `internal` confidentiality works and media must never reach anonymous viewers. Enforce it in row-level security, not in components.
- Don't order people by title or tenure anywhere.

**Engineering**
- All data reads and writes go through the `Repository` interface. Components never import seed files or call the backend directly.
- Claude Code is the only author of application code. Never ask Lovable to change code, because Git sync conflicts follow.
- Permissions are enforced in the database (row-level security and SQL functions). UI checks only show or hide controls. Keep `src/lib/permissions` and the SQL functions in agreement, and test both.
- There is no service role key. Never write code, scripts or docs that assume one.
- Signing in grants nothing. Rights come from an invite matched to a confirmed email, and from the roles table. Never store roles on a row a user can edit.
- Database changes are SQL files in `supabase/migrations`. Never change the schema only in Lovable's UI.
- Test personas exist only in the dev project and are compiled out of production builds.
- Every schema change bumps `version` and adds a migration.
- No scroll hijacking. Use native scroll with CSS scroll-snap.
- Mount only the current panel and its neighbors on the Floor.
- One WebGL context for the whole site. Never create a context per panel.
- Interactions animate transforms, opacity and canvas content only, never layout.
- Video: never autoplay audio, muted loops only in the active panel, at most one playing and two decoding, poster first.
- Media processing never blocks the editor. Uploads go direct to storage with progress shown in place.
- Videos with speech need captions or a transcript, and images need alt text or a decorative flag, before a panel can be published.
- Every pointer interaction needs a keyboard equivalent.
- Respect `prefers-reduced-motion` everywhere. A still version must feel finished.
- Contrast must meet WCAG AA, and failing theme combinations can't be saved.
- Images need alt text before a space can be published.
- Keep dependencies lean. Ask before adding a heavy one, especially 3D libraries.

**Brand**
- Avenir is the primary typeface and Lora is the accent serif. Use the fallback stack from `docs/DESIGN.md` in dev. Load Lora from the repo, not a CDN.
- The Slalom wordmark comes from the official brand asset. Never redraw or approximate it. If the asset isn't in the repo yet, leave a clearly marked placeholder, not a fake logo. The master SVG uses `viewBox="0 0 216 56.1"` with six paths. Inline it with `height` and `fill` set on the `<svg>` and no fill on individual paths. Blue `#0C62FB` on light, white on dark, dark blue `#002FAF` for formal and print, black by default.
- Don't make claims about the practice (headcount, awards, results) that aren't in `src/content/capabilities.ts` or confirmed by the owner.

**Data and privacy**
- Seed data is fictional. Never put real colleagues' names, photos or stories in the repo.
- Only publish what a person has entered and chosen to show. There is no directory import.

**Copy**
- Follow `docs/VOICE.md`. No parallel-structure headlines, no filler words, no em dashes for rhythm. Specific and plain beats polished.

## Working style

- Work one phase at a time, and stop at the acceptance criteria.
- After building UI, screenshot it at 1440 and 390 widths and say what looks wrong before asking for review.
- When a decision is open (see PRD section 12), pick the documented default, note it in `docs/ARCHITECTURE.md` decisions log, and move on.
- Prefer small commits with clear messages.
- If something in the docs seems wrong, say so and suggest a change rather than quietly working around it.
