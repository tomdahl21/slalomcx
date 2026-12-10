# slalomcx

A site for the people of Slalom's customer experience practice. Each person gets a panel with their work, their story and a space they shape themselves. Together the panels answer one question: why is customer experience design special at Slalom?

Status: Phase 0 built, with an early version of the Floor (Phase 1) and the first interactions (Phase 0b) pulled forward to settle the feel.

## Start here

- [docs/PRD.md](docs/PRD.md): what this is, why, scope, open questions
- [docs/EXPERIENCE.md](docs/EXPERIENCE.md): how it behaves
- [docs/INTERACTION.md](docs/INTERACTION.md): the interaction bar, catalogue and the Interaction Lab
- [docs/MEDIA.md](docs/MEDIA.md): images and video, pipeline and playback rules
- [docs/DESIGN.md](docs/DESIGN.md): brand rules and tokens
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, data model, deployment path
- [docs/VOICE.md](docs/VOICE.md): how we write, and the prompts we ask people
- [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md): phases and the first prompts for Claude Code
- [CLAUDE.md](CLAUDE.md): context for Claude Code

## Run it

Needs Node 22 or later.

```
npm install
npm run dev
```

Open http://localhost:4317. Drag, scroll, or use the arrow keys to move between people. Press M for everyone at once. In development, the "Viewing as" switcher at the bottom changes who you are: a signed-out visitor sees 22 people, a curator or admin sees all 24.

Before you push, run `npm run check`. The first time you run `npm run test:e2e`, run `npx playwright install chromium`.

Seed data is fictional. Edit `scripts/seed/source.ts`, then run `npm run seed`. Images and video are generated stand-ins until the Phase 0b sample set exists.

## Setting up in VS Code

1. Clone the repo and install Node 22 or later, then `npm install`.
2. `npm run dev` runs it on http://localhost:4317 with fictional seed data and the persona switcher. No backend is needed.
3. To run against Supabase, put `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the dev project in `.env.development.local` and turn personas off. Hosting and backend setup is in `docs/SETUP.md`.
