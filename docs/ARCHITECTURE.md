# Architecture

Stack choices, data model, permissions, and how the project runs on Vercel and Supabase. Product intent is in [PRD.md](PRD.md).

The site is a static build hosted on Vercel. Supabase is the backend: Postgres, sign-in and storage. People sign in with email and password plus a confirmation email. Claude Code in VS Code writes the application code. This replaced Lovable and Lovable Cloud in December 2026 (decisions log), because Lovable creates its own GitHub repo and the one it created wasn't reachable without a Slalom GitHub admin. The setup steps are in [SETUP.md](SETUP.md).

## Principles

1. **Claude Code writes the code, Vercel and Supabase run it.** The repo on GitHub is the source of truth. Vercel builds every push.
2. **Permissions live in the database.** Row-level security and database functions decide who can read and change what. The interface only reflects those decisions. A bug in a component must never expose a draft or an internal work.
3. **Spaces are data, not code.** A person's panel is a validated JSON layout plus a theme. No arbitrary HTML or scripts from users, ever.
4. **Edit and view are the same renderer.** Edit mode is the viewer with handles on it.
5. **Stay able to leave.** Everything we can keep portable stays portable: code in GitHub, schema in SQL migrations in the repo, all data access behind one interface.
6. **Performance is a feature.** Only render what's near the viewer.

## Recommended stack

| Layer | Choice | Why |
|---|---|---|
| App | Vite, React, TypeScript (strict), React Router | A single-page app, built and hosted by Vercel (`vercel.json`) |
| Styling | Tailwind CSS for the frame, CSS custom properties for per-person themes | Fast to build the frame, themes are runtime values so they need variables |
| Motion | Motion (motion.dev) for UI and block animation, CSS scroll-snap for navigation | Keep navigation native, animate only what's inside |
| Shaders and 3D | Three.js with one shared canvas for the whole site, lazy loaded | Browsers limit WebGL contexts, so panels can't own one each |
| Physics | Matter.js (or a small custom solver) for bench objects | Only runs on the active panel |
| Validation | Zod | One schema for layouts, themes, forms and payloads |
| State | React state and URL state first, Zustand only for the editor | Avoid global state until the editor needs it |
| Backend | Supabase: Postgres, auth, storage, realtime | One project for dev, one for production |
| Data access | Supabase client behind a `Repository` interface | Components never call the backend directly |
| Permissions | Row-level security policies and `security definer` functions in SQL migrations | Enforced even if the UI is wrong |
| Auth | Supabase email and password, confirmation email required | See Identity |
| Realtime | Built-in realtime (presence and broadcast), nothing persisted | Ghost cursors and Map warmth, phase 3 |
| Media storage | Supabase storage. A private bucket with signed links | See MEDIA.md |
| Media processing | Browser-side first, external service if needed | Nothing hosted runs ffmpeg for us yet. See MEDIA.md |
| Tests | Vitest for logic, Playwright for flows and screenshots, axe for accessibility, a small suite that signs in as each test persona and probes the policies | |

The Supabase client is created in `src/lib/backend.ts` from two build settings. There are no generated files to leave alone.

## Repository layout

```
slalomcx/
  CLAUDE.md
  README.md
  docs/
  src/
    pages/                    routes: landing, floor, person, map, question, edit, review, lab
    components/
      frame/                  Layer 1 and 2, ours: corners, wordmark, persona switcher
      floor/                  the Floor, panels, landing, travel
      space/                  Layer 0 renderer
      blocks/                 block components
      media/                  treatments (Pile, Lens, Scrub, Plain) and stand-in media
      editor/                 block tray, theme drawer
      map/
      review/                 queue, checklist, author status
    lib/
      repo/                   Repository interface, JSON implementation, Supabase implementation
      auth/                   session, role lookup, dev persona switcher
      permissions/            pure canTransition and friends, mirrored in SQL
      schema/                 Zod schemas (layout, theme, person, work)
      theme/                  token generation, contrast checks
      media/                  upload, client-side resizing, poster and frame extraction
      interactions/           registry, contract, treatments, objects, presence, travel
      realtime/               presence channel
    content/
      capabilities.ts         practice language, placeholder
      prompts.ts              evidence prompts
    styles/
  supabase/
    migrations/               every table, policy and function, as SQL
    seed/                     fictional people and test personas, as SQL
  data/
    seed/                     the same people as JSON for tests and the Lab
  public/
  tests/
    e2e/
    unit/
    policies/                 sign in as each persona, assert what they can and can't do
```

## Data model

Shown as TypeScript for clarity. Real schemas live in `src/lib/schema` and as SQL in `supabase/migrations`.

```ts
type Person = {
  id: string;
  slug: string;
  status: "current" | "alumni";
  displayName: string;
  role: string;
  office: string;
  startYear: number;
  endYear?: number;                 // alumni
  capabilities: CapabilityId[];
  visibility: { photo: boolean; office: boolean; years: boolean };
  userId?: string;                  // the auth user, set when the invite is claimed
};

// Who may sign in with rights. Created by curators or admins, matched on confirmed email.
type Invite = { id: string; email: string; personId: string; role: "member" | "trusted"; createdBy: string; claimedAt?: string };

// Roles live in their own table, never on the person or profile row.
type UserRole = { userId: string; role: "member" | "trusted" | "curator" | "confidentiality_reviewer" | "admin" };

type Space = {
  personId: string;
  version: number;                  // schema version for migrations
  state: "draft" | "in_review" | "changes_requested" | "published" | "taken_down";
  theme: Theme;
  placement: "stack" | "free";
  blocks: Block[];                  // stored as jsonb, validated by Zod on the client and checked again in SQL
  updatedAt: string;
  publishedAt?: string;
};

type Theme = {
  palette: PaletteId;
  accent?: string;                  // validated hex
  typePairing: TypePairingId;
  background: { mode: "flat" | "grain" | "gradient" | "photo" | "shader"; mediaId?: string; preset?: string };
  motion: "still" | "drift" | "magnetic" | "parallax";
  cursor: "default" | "trail" | "spotlight";
};

type Block =
  | { id: string; type: "statement"; text: string; pos?: Pos }
  | { id: string; type: "work"; workId: string; pos?: Pos }
  | { id: string; type: "portrait"; mediaId: string; alt: string; pos?: Pos }
  | { id: string; type: "media"; mediaIds: string[]; treatment: { id: string; props: Record<string, unknown> }; caption?: string; pos?: Pos }
  | { id: string; type: "object"; mediaId: string; alt: string; pos?: Pos }
  | { id: string; type: "askMe"; chips: string[]; pos?: Pos }
  | { id: string; type: "currently"; text: string; pos?: Pos }
  | { id: string; type: "colleagueNote"; fromPersonId: string; text: string; approved: boolean; pos?: Pos }
  | { id: string; type: "whyHere"; promptId: string; text: string; answerThemeIds: string[]; pos?: Pos }
  | { id: string; type: "sketch"; mediaId: string; pos?: Pos }
  | { id: string; type: "elsewhere"; links: { label: string; url: string }[]; pos?: Pos };

type Pos = { col: number; row: number; w: number; h: number; z?: number };

type Work = {
  id: string;
  ownerId: string;
  title: string;
  year: number;
  role: string;
  outcome: string;
  whyProud: string;
  media: Media[];
  confidentiality: "public" | "anonymized" | "internal";
  clientLabel?: string;             // required when anonymized, e.g. "A national retailer"
  collaborators: string[];          // person ids, creates threads
};

// Full definition, including renditions, poster, scrub, frames, captions and status, is in docs/MEDIA.md
type Media = { id: string; ownerId: string; kind: "image" | "video" | "audio"; status: "uploading" | "processing" | "ready" | "failed"; confidentiality: "public" | "anonymized" | "internal"; alt?: string; decorative?: boolean };

type Mark = { id: string; spaceId: string; fromPersonId: string; kind: "stamp" | "note"; value: string; hidden: boolean; createdAt: string };

type AnswerTheme = { id: string; name: string };  // Question-layer themes, curator managed
type AuditEvent = { id: string; actorId: string; subjectType: string; subjectId: string; action: string; at: string; note?: string };
```

Rules:
- Layout and theme are validated on every write and read. Invalid layouts render a safe fallback and log.
- Schema `version` is mandatory. Add a migration for every shape change.
- A person can only write their own Space, Works, and Media. Curators change `state` and Question themes. Admins manage roles.
- `internal` works and media are never returned to anonymous users. A policy enforces this, not a component.
- Panels in any state other than `published` return nothing to anyone but the owner and reviewers.

## Repository interface

All reads and writes go through one interface so components never touch the backend directly, and so the backend can change.

```ts
interface Repository {
  listPeople(filter?: PeopleFilter): Promise<Person[]>;
  getPersonBySlug(slug: string): Promise<Person | null>;
  getSpace(personId: string): Promise<Space | null>;       // what comes back depends on who is signed in
  saveSpaceDraft(personId: string, space: Space): Promise<void>;
  transitionSpace(personId: string, to: SpaceState, note?: string): Promise<void>;  // calls a SQL function
  listWorks(ownerId: string): Promise<Work[]>;
  // collaborations, themes, marks, audit...
}
```

Two implementations:
- **JSON**, used in phases 0 to 1 and in unit tests. No backend needed.
- **Supabase**, used from phase 2. It calls the database with the signed-in user's session. It never holds a service key.

## Identity and permissions

### Sign-in

Email and password through Supabase, with email confirmation required. Auto-confirm stays off, so a confirmed address proves the person controls that mailbox.

Signing in gives no rights. Rights come from an `Invite` matched to the confirmed email, which creates a row in `UserRole`. A person without an invite can have an account and see the public site, and nothing more.

Invites are sent from the app (December 2026). This replaced inviting everyone by hand from Supabase's Users view:

- A curator or admin fills in `/invite`. `invite_person()` creates the person and the `Invite` together, staff only.
- The browser then asks Supabase Auth to email a one-time sign-in link (`signInWithOtp`) with the publishable key. Auth's own invite call needs the service key, which this app never has.
- That only works with sign-ups switched on, so a **Before User Created** hook (`hook_before_user_created()`) refuses to create an account for any address without an open invite, apart from the bootstrap admin's. Accounts stay invitation only, and junk sign-ups can't happen, so no CAPTCHA is needed.
- The link lands on `/welcome`, where they choose a password. On sign-in, `claim_invite()` links them to their person and grants `member`.
- Staff can send again or cancel an unclaimed invite. Cancelling also removes the person it created, if nobody has signed in as them.

The hook is configured in Supabase's dashboard, not in a migration (docs/SETUP.md, step 2). If it's missing, anyone can create an account. That account still gets nothing, because rights come only from a claimed invite.

### Roles

`member`, `trusted` (no effect now: see "When an update needs review" in the decisions log), `curator`, `confidentiality_reviewer`, `admin`. Stored in `UserRole`, read by policies through a `security definer` function such as `has_role(user, role)`. Never store roles on a profile row the user can edit.

### Identity is self-asserted

Nothing checks that a person is who they say they are, or still works at Slalom. What stands in for that:
- the invite list, created by a curator or admin who knows the person
- a curator check on each person's first publish ("is this who they say they are")
- a quick way to remove a person's rights, which also hides their panel

A leaver's work email dies, so owners should add a personal email as a second address before they go. The alumni flow in phase 5 covers this.

### Later options

SAML single sign-on with Microsoft Entra ID is available in Supabase on paid plans, and Microsoft sign-in works with your own Azure registration. Neither is in scope now. To enforce SSO only, you'd disable email sign-in. Match existing people on email when switching.

### Local development and test personas

- `ViewerContext` is derived from the session and the role lookup. Components read it, they don't decide with it.
- A dev-only persona switcher picks a seeded person locally, over the JSON repository, with no sign-in. To test real sign-in, create persona accounts in the dev Supabase project with "Add user" and auto-confirm (SETUP.md).
- Test accounts must not exist in the production backend. A separate Supabase project for development, with its own seed. Vercel's Preview environment points at dev and Production at production. Seed rows are marked `is_test` as a second safeguard.
- The persona switcher is compiled out of production builds.

### Permission logic exists twice, on purpose

`src/lib/permissions` holds pure functions such as `canTransition(actor, from, to, context)`. The interface uses them to show or hide buttons. The same rules are implemented as SQL functions that the database actually enforces. A test signs in as each persona and checks the two agree.

## Rendering strategy

- It's a single-page app. The Floor, Map and editor are client rendered.
- The Floor mounts the current panel and its neighbors. Others render as lightweight placeholders with correct width.
- The Map reads the lightweight `Person` list only.
- Block components are lazy loaded by type.
- Images served in responsive sizes, videos load on first view only.
- Shader and 3D backgrounds lazy load, auto-disable under reduced motion or low-power hints.
- One shared WebGL canvas draws into the active panel. Neighbors hold still frames.
- Interactions mount through the registry in `src/lib/interactions` and only the active panel runs them.
- Video: poster first, loads after the panel settles, one playing, at most two decoding, pauses when off screen or hidden.
- A frame-time monitor lowers interaction quality after two seconds of long frames.
- **Share cards.** A single-page app doesn't give each person their own link preview, because crawlers read the HTML before scripts run. We need prerendering or a function that serves per-person meta tags. This is a phase 4 spike. Until it's solved, shared links show the site's default card.

## Hosting and environments

- Vercel hosts the static build. Every push to `main` deploys to production, and every other branch gets a preview address. `vercel.json` sends every path to `index.html` and sets a few security headers.
- `slalomcx.com` is attached in Vercel as a custom domain, and someone with DNS access adds the records.
- Supabase's built-in email sender is for testing only and sends a handful of emails an hour. Set up custom SMTP on a Slalom-approved domain before any invitations go out, or invites will look like phishing.
- CAPTCHA is available for sign-up, sign-in and password reset. Turn it on if we open sign-up.
- Region is chosen once per project and can't change. Pick it deliberately.
- The media bucket is private. Everything is served through signed links, which expire after an hour.
- Our upload limits are lower than Supabase's (MEDIA.md). The bucket has its own limit and allowed types as a backstop (`20261210000600_media_uploads.sql`).

Configuration, set in Vercel's environment variables and in `.env.development` locally:

```
VITE_SUPABASE_URL=              the project's URL
VITE_SUPABASE_PUBLISHABLE_KEY=  safe to ship, row-level security protects the data
VITE_ENABLE_PERSONAS=false      only ever true in local dev builds
```

There is no service role key in the app, in Vercel or in the repo. Nothing may assume one. Admin jobs on the dev project run in Supabase's SQL editor as the project owner.

## Exit plan

If we ever need to leave:
1. The front end is a static build and can be hosted anywhere.
2. The schema, policies and functions are in `supabase/migrations`, and apply to any Postgres with Supabase's `auth` and `storage` schemas.
3. Data and files are exported from Supabase with its standard tools.
4. Auth users move with a database dump. Moving off Supabase auth entirely would mean people verify their email again.

## Seed data

24 fictional people. Do not use real colleagues in seed data. Seed lives as SQL in `supabase/seed` and as JSON in `data/seed`, generated from one source. The point of the seed set is to stress the system:

- 3 alumni with different eras
- 6 offices
- capabilities spread across the full list, with some people holding 3 or more
- at least 6 deliberately different spaces: one very sparse, one very dense, one dark and photographic, one illustrated, one type-only, one free-placement scrapbook
- long and short names, long role titles, non-Latin characters in at least 2 names
- works with every confidentiality status, one person with 6 works, one with none
- collaborations forming a connected graph with a few isolated people
- some people with no photo
- test persona accounts for each role, and a handful of invites in different states (unclaimed, claimed)

If the renderer holds up against this set, it will hold up against the real team.

## Testing

- Unit: schema validation, contrast checker, theme token generator, permission functions.
- Policy tests: sign in as each persona against the dev project and assert what they can read and write, including anonymous access to internal works, drafts and taken-down panels.
- E2E (Playwright): landing to panel, keyboard navigation, map filter, edit and preview, publish review, takedown.
- Visual: screenshot each starter theme and the six seed stress spaces at desktop and mobile.
- Accessibility: axe on each route, manual keyboard pass per phase, reduced-motion run.
- Performance: Lighthouse budgets once the Floor exists.

## Decisions log

| Decision | Status | Notes |
|---|---|---|
| Host and backend on Lovable Cloud | Superseded (December 2026) | Lovable always creates its own GitHub repo. The one it made sat in the Slalom organisation, where Tom's account couldn't reach it without an admin |
| Host on Vercel, backend on Supabase | Decided (Tom, December 2026) | The code needed only a new client file and `vercel.json`. Open: Slalom approval for Vercel and Supabase holding colleagues' data (Lovable's approval doesn't carry over), and who pays for the paid plans |
| Claude Code writes all application code | Decided | One author, one source of truth |
| Vite, React, TypeScript | Decided | A static build any host can serve |
| Email sign-in with confirmation, no Microsoft or SSO | Decided | Descoped. SAML stays available later |
| Sign-up disabled for the pilot, invites from Supabase | Superseded (December 2026) | Inviting by hand from the dashboard didn't scale past a few testers |
| Invites from the app | Decided (Tom, December 2026) | `/invite` for curators and admins. One-time sign-in link sent with the publishable key, sign-ups on, a Before User Created hook refusing addresses with no open invite. Calling Auth directly shows whether an address has an account or invite, which Supabase already shows with sign-ups off. The app's own messages still don't. Only `member` is offered, because `trusted` has no effect. Capabilities are chosen at invite time and checked against `capability_ids()`, which a test keeps the same as `src/content/capabilities.ts` |
| Rights come from invites and roles, not from signing in | Decided | |
| Permissions enforced in row-level security and SQL functions | Decided | UI checks are hints only |
| Native scroll-snap, no scroll hijack | Decided | Accessibility and trackpad behavior |
| No user-supplied HTML or scripts | Decided | Security |
| One shared WebGL canvas | Decided | Context limits and memory |
| Interaction Lab before the Floor is finished | Decided | The feel of the site is settled first |
| Video processing path | Open | Browser-side first. External service if that isn't good enough. See MEDIA.md |
| Dev and production separation | Decided | Two Supabase projects. Vercel Preview uses dev, Production uses production |
| Per-person share cards | Open | Phase 4 spike |
| Vercel and Supabase plans, storage and bandwidth cost | Open | Vercel's free plan is non-commercial only. Supabase's free plan pauses idle projects |
| Vite 8, React 19, React Router 8, Tailwind 4 | Decided (Phase 0) | Dev server fixed on port 4317. Vitest 5 installed with `--legacy-peer-deps` because of an npm resolver bug, not a real conflict |
| JSON repository runs in the browser | Decided (phases 0 to 1) | Ships all fictional seed data and filters with `src/lib/permissions`. Fine for fictional data only. Real data is filtered by row-level security |
| `Work.mediaIds` instead of `Work.media: Media[]` | Decided (Phase 0) | Works point at Media by id, like blocks do |
| `Person.photoMediaId` and `Media.hasSpeech` added | Decided (Phase 0) | Photo needed a field. Captions rule needs to know which videos have speech |
| Repository reads take a viewer | Decided (Phase 0) | Returns `PersonView`, hidden fields absent rather than blank. The Supabase version gets the viewer from the session instead |
| `canTransition` in `src/lib/permissions` | Decided (Phase 0) | A curator can't approve their own panel. Changes can only be requested on a panel in review. Mirror in SQL in Phase 2 |
| Accent colors need 4.5:1 against the palette background | Decided (Phase 0) | Strict because accents are used for text and links |
| Frame in the corners, not a bottom strip | Decided (Tom, Dec 2026) | See DESIGN.md, Frame anatomy |
| Vertical mouse wheel pages sideways | Decided | Only when the panel under the pointer has nothing left to scroll that way. Trackpads, touch and keys are native. Snap stays native CSS |
| Mouse drag travels between people | Decided | Snap is suspended during the drag and restored on scrollend. Touch uses native scroll |
| One shared animation loop (`src/lib/motion/ticker.ts`) | Decided | Only the active panel subscribes. Stops when the tab is hidden or motion is off |
| Visitors can pause all motion | Decided | WCAG 2.2.2, since ambient motion runs longer than five seconds. Reduced motion turns it off automatically |
| Generated stand-in media | Temporary | Deterministic artwork and canvas "footage" from each media id, until real sample media exists. Alt text is the accessible name |
| Canvas 2D for footage, no WebGL yet | Temporary | The shared WebGL canvas arrives with Ripple and shader backgrounds |
| Drafts live apart from the published panel | Decided (edit demo, Dec 2026) | `getDraft`, `saveSpaceDraft`, `submitDraft`, `publishDraft`, `requestChanges` on the Repository. Visitors keep seeing the published space while the owner edits and a curator reviews. In Supabase this is a `space_drafts` table with owner and staff RLS |
| Edit demo persists to localStorage | Temporary | The JSON repository writes an overlay (drafts, live changes, works, media, audit) to `slalomcx.local.v1`. Uploaded images are resized in the browser to 1600px and stored as data URLs, so the store fills after a few dozen photos. Replaced by Supabase storage in Phase 2 |
| Autosave validates the whole space first | Decided | 450ms debounce, then `Space.safeParse`. An invalid space (empty block, failing accent, link off the allowlist) doesn't save and the bar says why |
| Edit mode holds the Floor still | Decided | No paging, dragging or map while editing or reviewing. Bob and pointer parallax are off on the panel being edited so handles stay put |
| Work confidentiality has no default | Decided | The project form makes you pick one of three. Anonymized requires a client label |
| Profile edits go live straight away | Decided (edit demo) | `savePerson` changes name, title, office, start year, photo and what to show. It's directory information, not panel content, so it isn't held for review. Status, slug and capabilities stay with admins. Revisit if curators want to see title changes |
| A new joiner's own panel shows before it exists | Decided | The Floor gives the owner a blank space to start from, and gives staff a never-published draft once it's in review. Visitors and other members see nothing |
| Undo history covers the space only | Decided | Projects and media save on their own and aren't undone. Kept in memory, so a reload clears it |
| Stack to free conversion uses shelves | Decided | Keeps reading order, so mobile order doesn't change. Too many blocks for the 24-row grid and the switch is refused with a message |
| SQL tested on PGlite | Decided (Dec 2026) | `@electric-sql/pglite` (dev only) runs the real migrations in Vitest with a small stand-in for Supabase's `auth` and `storage` schemas (`tests/unit/sql/shim.sql`). Parity tests run all 27 personas through the JSON repository and the database and fail on any difference. A smoke test against the dev project is still needed once it exists |
| People and spaces are read through functions, not tables | Decided | `list_people`, `get_person_by_slug` and `get_space` hide fields and blocks per viewer (visibility choices, internal works and media, unapproved notes). Visitors and members have no direct select on `people` or `spaces`, so nothing can be read around them. Works and media are plain tables behind row-level security |
| State changes only through SQL functions | Decided | `save_space_draft`, `submit_draft`, `publish_draft`, `request_changes`, `set_space_state`. They check the caller and write the audit trail. Errors use fixed codes that `src/lib/repo/supabase.ts` maps to the app's error types |
| Layouts validated in SQL too | Decided | `space_doc_problems` mirrors the Zod schemas (block types and fields, lengths, link allowlist, grid, accent contrast) and backs a check constraint on both space tables. Parity tests keep the lists in step |
| App ids in the database | Decided | People, works and media keep their text ids (p01, w-..., m-...), so seed, JSON and SQL agree. Auth users link to a person when an invite is claimed |
| First admin by bootstrap list | Decided | `admin_bootstrap` holds the address allowed to become the first admin, added by hand in the SQL editor and never committed. `bootstrap_admin()` works once |
| Seed as SQL generated from the same source | Decided | `npm run seed` writes `supabase/seed/seed.sql` with every person marked `is_test` and an unclaimed invite per persona at `<id>@personas.slalomcx.test` |
| When an update needs review | Decided (Tom, December 2026) | A person's first publish always goes to a curator. After that, an update goes live when the owner presses Publish, unless it adds images or video a curator hasn't seen, adds a project a curator hasn't seen, or makes a checked project or image more visible. Those go to review, as do drafts with changes requested and panels that are down. The rule is `src/lib/review.ts` and `review_reasons` in SQL, enforced by `submit_draft`, with a parity test across the seed |
| What visitors are held to | Decided | Works and media save straight to their tables, so the record of what a curator checked (`reviewed_items`) also limits reads: anyone but the owner and staff sees only checked items, at the stricter of their visibility now and when checked. The profile photo follows the plain rule, because profile details go live without review. The seed counts as checked |
| `trusted` role | Superseded | The rule above covers routine edits for everyone, so `trusted` has no effect. Keep or drop it when roles are next revisited |
| Where the viewer comes from | Decided | Three modes (`authMode` in `src/lib/auth`): dev personas when `VITE_ENABLE_PERSONAS` is on in a dev build, Supabase sign-in when the Supabase settings are present, otherwise everyone is a visitor. Cloud mode also switches the repository to Supabase |
| Supabase client | Decided | `src/lib/backend.ts` creates it with supabase-js when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set. Implicit flow, so invite and reset links carry their type in the URL hash. It ships in every build, adding about 50 KB compressed |
| Invite and reset links | Decided | Both land on `/welcome`, which asks for a password. A small inline script in `index.html` notes the link type before the auth client clears the URL. Minimum password length is 10 |
| Sign-in messages | Decided | Never say whether an address has an account. A reset request always gets the same answer, except a rate limit |
| Media rows hold paths, not links | Decided | Renditions are written `storage://media/{owner}/{id}/{file}`. Links are signed when an image is shown (`src/lib/media/signed.ts`), batched and reused for 50 minutes. Rows round-trip unchanged, and a takedown ends access within an hour |
| Finished media keeps its files | Decided | Once a media row is past `uploading`, its files and paths can't change (`media_guard` trigger, mirrored by `mediaChangeProblem`), files can only be added to a row that's uploading, and storage objects can't be overwritten. Otherwise a checked image could be swapped without review. Replacing an image makes a new media row |
| Upload path | Decided | Browser resizes to 480, 960, 1600 and 2400 on the longest edge, WebP or JPEG, then the row is saved as `uploading`, the block appears with a local preview, and files go straight to storage through an XHR to the storage endpoint so progress can be shown. supabase-js uploads can't report progress. Not resumable yet |
| No original upload | Decided | The untouched original would carry EXIF, including location. The largest rendition stands in for it. Revisit if a re-processing pipeline needs true originals |
| Block limit per panel | Decided (Tom, December 2026) | 40, as the schema and the SQL validation already enforce. EXPERIENCE.md said 12 and now says 40. Free layout still fits about a dozen |
| Autosave doesn't publish | Decided | Autosave keeps a draft. Going live takes a Publish press, so half-typed text never reaches visitors |
| Supabase repository written against a small interface | Decided | `SupabaseLike` covers the calls it makes. supabase-js satisfies it, and the tests drive it over PGlite |
