# Build plan

Phases, acceptance criteria, and the first prompts to give Claude Code in VS Code. Context lives in [PRD.md](PRD.md), [EXPERIENCE.md](EXPERIENCE.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md), [VOICE.md](VOICE.md), [INTERACTION.md](INTERACTION.md), [MEDIA.md](MEDIA.md).

Each phase ends with something you can open in a browser and judge. Don't start the next phase until the current one passes review.

## Phase 0: Foundation

**Build**
- Vite, React and TypeScript (strict) app with React Router, Tailwind, Motion, Zod, Vitest, Playwright. Developed in VS Code, hosted on Vercel with Supabase as the backend since December 2026 (ARCHITECTURE.md)
- Design tokens from DESIGN.md as CSS variables
- Schemas for Person, Space, Block, Work, Theme
- Repository interface and JSON implementation
- Seed script and 24 fictional people (see ARCHITECTURE.md, Seed data)
- Persona switcher (dev only), backed by the JSON repository until Phase 2
- Hosting and backend set up (originally Lovable, now Vercel and Supabase, docs/SETUP.md). Dev and production separation decided
- `README` run instructions, lint and format config

**Done when**
- `npm run dev` shows a plain list of the 24 seed people from the repository
- Schemas reject malformed layouts, tests prove it
- Seed set covers the stress cases listed in ARCHITECTURE.md
- CI (or a local script) runs typecheck, lint, unit tests

## Phase 0b: Interaction Lab

The feel of the site is the product, so settle it before building the Floor around it.

**Build**
- `/lab` route, dev only, with one card per interaction, prop controls, FPS and frame-time meter, reduced-motion toggle, touch emulation, keyboard-only mode
- Interaction registry and contract from INTERACTION.md
- Shared WebGL canvas
- Sample media set made by hand: images in several aspect ratios, a very large image, a very small one, short videos with a scrub rendition, a pair of images suited to Lens
- First four interactions: Lens, Scrub, Pile, bench physics
- Static and keyboard fallbacks for each

**Done when**
- Each of the four passes the three tests in INTERACTION.md, judged by Tom and at least two practitioners looking at it live
- Each holds 60fps on a mid-range laptop and meets its budget
- Each works with touch, with keyboard only, and with reduced motion
- A written list of what felt flat, so the next round is aimed

**Gate:** if these don't look unmistakably good, stop and fix them before starting Phase 1.

## Phase 1: The Floor

**Build**
- Landing with the question and the field of marks
- Floor with scroll-snap panels, keyboard navigation, mount-only-near-current
- Frame (name, role, office, years, capability tags, prev/next, map button)
- Panel renderer that draws blocks from stored layout (stack and free placement)
- Four starter themes applied to the seed spaces
- Media block rendering with the Phase 0b treatments, seed panels using images and video
- Playback rules from MEDIA.md (muted loops only in the active panel, one playing, posters first)
- Hotspots and contact sheet treatments
- Map with filters (capability, office, tenure, alumni) that dim, not remove
- Deep links with metadata
- Alumni treatment
- Mobile layout
- "About the practice" first panel

**Done when**
- A person unfamiliar with the project can find three people by capability within a minute
- Seed stress spaces all render without layout breakage at 1440, 1024, 390 widths
- Keyboard only: reach every panel and every filter
- Reduced motion works and still feels intentional
- Lighthouse performance 85 or higher on a dev build of the Floor on desktop
- Scrolling through 24 panels with video stays at 60fps and never has more than one video playing

## Phase 2: Make it yours

**Build**
- Edit mode in place with block tray and theme drawer
- All block types except sketch
- Palettes, type pairings, background modes, motion presets, cursor options
- Contrast enforcement and media limits
- Draft autosave, preview as visitor, submit for review
- First-time path (starter, two prompts, one work item, preview)
- Supabase repository: tables, row-level security, roles and invites tables, state-transition SQL functions, storage buckets, test persona accounts. The JSON repository stays for tests and the Lab
- Email sign-in with confirmation, sign-up disabled, invites sent from Supabase, first-login claim of an invite
- Media pipeline from MEDIA.md as decided there: drop to upload, client-side image resizing, browser-side poster and contact sheet frames, and the chosen path for scrub renditions and transcoding
- Authoring UI: focal point, alt text, trim, poster pick, captions, treatment picker with live preview, Lens second-asset flow
- Decide the video processing path (browser-side or an external service), see MEDIA.md

**Done when**
- A new persona can go from nothing to a submitted panel in under ten minutes
- Invalid contrast can't be saved
- Preview matches published view pixel for pixel in a screenshot test
- Seed people can be edited and the result persists across a reload
- Policy tests pass for every persona: a member can't read another member's draft, anonymous users can't read internal works, a curator can't approve their own panel

## Phase 3: The Question

**Build**
- Why-here prompts and answers
- Question view with curator-managed themes
- Collaboration threads between panels
- Visitor marks (stamps and notes) for signed-in users
- Sketch block
- "Pass it on" nomination
- Presence: anonymous ghost cursors and Map warmth, opt-out
- Leave an object on a bench, owner approves
- Shared benches (a panel owned by two or more people)
- Ripple, peel, timeline strip treatments

**Done when**
- Curator can create themes and assign answers, and the Question view updates
- Following a thread from one panel to another draws the line and lands on the right panel
- Owners can hide marks

## Phase 4: Real environment

**Build**
- Production Supabase project and Vercel environment, region chosen deliberately, test personas absent
- Custom domain `slalomcx.com`, with DNS records added by whoever has access
- Auth email sender on our own domain, email-per-hour limit raised, CAPTCHA if sign-up is open
- Storage settings: upload limit, public bucket allowance or signed-link delivery, per-person quotas
- Moderation queue, audit log and takedown hardened
- Per-person share cards (prerender or meta-tag function spike)
- External video transcoding, if the Phase 2 decision called for it
- Security pass: upload handling, policy tests, a Content Security Policy in `vercel.json`
- Written exit plan checked against what we've actually built

**Done when**
- A real invited person can confirm their email, claim their invite, build a panel and submit it
- A curator can publish and take down
- `internal` works and media never reach anonymous users (the policy test proves it, on the production project)
- Invites look trustworthy in a real inbox, and don't land in spam
- Everything needed to rebuild is in the repo: code, migrations, seed, and a list of settings made in Supabase and Vercel (docs/SETUP.md)

## Phase 5: Open the doors

**Build**
- Alumni: invite by personal email, a current-to-alumni status change that keeps the panel, and the secure email change step for people whose work address is going away
- Decide whether to open sign-up with an in-app invite list (option B in ARCHITECTURE.md)
- Public versus internal visibility switch per panel
- Curator tools: nudge emails, stale panel report, bulk theme tagging
- Analytics (privacy-respecting) and the metrics in the PRD
- Launch checklist and refresh rhythm

## Cut list (if time runs short)

In this order: assisted theme suggestion, depth treatment, cursor presets, stamps, sketch, free placement, shader backgrounds. Do not cut the Phase 0b interactions, the media pipeline, bench physics or presence. Those are the product.

## Working with Claude Code

Open the repo in VS Code. Start each session by pointing Claude Code at `CLAUDE.md`, which links the rest. Keep sessions to one phase at a time.

### Prompt 1: scaffold (Phase 0)

> Read CLAUDE.md and docs/ARCHITECTURE.md. Scaffold the Vite and React app as described: TypeScript strict, React Router, Tailwind, Motion, Zod, Vitest, Playwright, ESLint and Prettier. (Written when the project was to be created in Lovable. Phase 0 is done, so this prompt is history.) Create the folder layout from ARCHITECTURE.md with placeholder files where needed. Add design tokens from docs/DESIGN.md as CSS variables. Don't build UI yet. Show me the file tree and the commands to run it.

### Prompt 2: schemas and seed (Phase 0)

> Implement the Zod schemas for Person, Space, Block, Work and Theme from docs/ARCHITECTURE.md, and the Repository interface with a JSON implementation. Then write 24 fictional seed people that cover every stress case in the "Seed data" section. Make the spaces genuinely different from each other, not variations of one template. Add unit tests that reject invalid layouts. Use fictional names only.

### Prompt 2b: Interaction Lab (Phase 0b)

> Read docs/INTERACTION.md and docs/MEDIA.md. Build the Interaction Lab at /lab (dev only): the interaction registry and contract, one shared WebGL canvas, a card per interaction with prop controls and an FPS and frame-time meter, a reduced-motion toggle and a keyboard-only mode. Make or generate sample media (several aspect ratios, a pair for Lens, a short video with a scrub rendition). Implement Lens, Scrub, Pile and bench physics, each with a static and keyboard fallback. Don't build any Floor UI yet. Make them feel good: tune easing, inertia and edge behavior, and tell me where you think each one is still flat.

### Prompt 3: first look at the Floor (Phase 1)

> Build the Floor from docs/EXPERIENCE.md: scroll-snap panels, keyboard navigation, mount only the current panel and neighbors, the persistent frame, and a panel renderer that draws blocks from the stored layout. Start with the Editorial and Gallery themes. No scroll hijacking. Include a reduced-motion path. Screenshot it at 1440 and 390 widths and tell me what looks wrong before I look.

### Prompt 4: stress test (Phase 1)

> Run the six stress spaces in the seed set through the renderer at 1440, 1024 and 390 widths. List every layout break, overflow, contrast failure and focus problem. Fix them. Then do a keyboard-only pass and report what you couldn't reach.

### Prompt 5: edit mode (Phase 2)

> Add edit mode in place per docs/EXPERIENCE.md. Same renderer as view mode with handles on top. Block tray, theme drawer, autosave drafts, preview as visitor. Enforce contrast and media limits with the guardrails listed. Use the persona switcher to test as a member.

### Prompt 6: backend and sign-in (Phase 2)

> Read docs/ARCHITECTURE.md (Data model, Identity and permissions, Hosting and environments). Write the Supabase schema as SQL migrations in supabase/migrations: people, spaces, works, media, marks, invites, user_roles, audit_events, with row-level security on every table. Use a security definer has_role() function and never store roles on a row a user can edit. Implement state transitions as SQL functions, mirrored by the pure functions in src/lib/permissions, and write the policy tests that sign in as each test persona. Then implement the Supabase Repository and swap it in behind the interface. Email sign-in with confirmation, sign-up disabled, and a first-login step that claims an invite by confirmed email. Don't use or assume a service role key. Tell me what you couldn't do from the repo and need me to do in Supabase or Vercel.

## Review rhythm

- End of each phase: Tom and two practice leaders look at it live
- Between phases: share the preview with 3 to 5 real practitioners, watch them try to edit, and don't explain anything
- Keep a running list of what surprised you in `docs/NOTES.md`
