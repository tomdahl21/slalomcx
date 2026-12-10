# PRD: slalomcx.com (working codename: Open Studio)

Status: Draft 0.1, December 2026
Owner: Tom Dahl, Senior Director of Market Solutions, Central
Read next: [EXPERIENCE.md](EXPERIENCE.md), [INTERACTION.md](INTERACTION.md), [MEDIA.md](MEDIA.md), [ARCHITECTURE.md](ARCHITECTURE.md), [BUILD-PLAN.md](BUILD-PLAN.md)

## 1. What this is

A full-page website where each person in Slalom's customer experience practice gets a panel of their own. The panel shows work they're proud of and who they are. Each person shapes their panel with a kit of blocks and themes. Visitors move through the panels like a room full of studio benches. A thin layer of practice information frames the whole thing, and people are always in front of it.

The site exists to answer one question, and it answers it with evidence from the people rather than a claim from us:

> Why is customer experience design special at Slalom?

Every panel is a partial answer. The site is the sum.

## 2. Why build it

- Practice marketing today is capability pages and case studies. They say what we do. They say nothing about who does it, and the who is the reason clients and recruits pick us.
- Designers judge a studio by the people in it. A bench of real, specific, slightly different people is more convincing than any positioning statement.
- The practice is large and spread across offices. People rarely see each other's work or story outside their own pod. A shared space gives the practice a face it can recognize itself in.
- It's a working demonstration of the craft. A site built by CX people, with their own spaces inside it, is itself a case study.

## 3. Where I'd push back on the brief

These are recommendations. Argue with them.

**3.1 Don't ask "why did you choose Slalom" directly.**
Asked head on, people write career-page copy ("collaborative culture, great clients, room to grow"). Everyone writes the same paragraph and the site's answer turns to mush. Ask for evidence instead: a moment that couldn't have happened at their last job, who made their work better, what they do that isn't in their title, and what is hard here. See [VOICE.md](VOICE.md) for the prompts. Including the hard part is what makes the rest believable.

**3.2 The panel is a kit, not a blank canvas.**
Total freedom gives you a dozen brilliant panels and ninety empty or ugly ones. Participation is the real risk of this project, not tech. Give people a strong starting point, a curated set of blocks, themes and motion presets, and automatic guardrails (contrast, image size, no arbitrary scripts). Constraint is what makes 100 panels feel like one place, so we constrain brand, layout and accessibility. We do not constrain interaction. That is where panels get to surprise people (see 3.8). People bring their own images and video, and pick how each one behaves.

**3.3 Work they're proud of collides with client confidentiality.**
Much of the best work can't be shown, or can't be named. Every work block carries a confidentiality status (public, anonymized, internal only) and a review step before publishing. This needs an owner on the Marketing or Legal side before launch. Panels can still tell the story of work they can't show: the problem, their role, what they'd do again.

**3.4 People, not capabilities, are the navigation.**
The capability framing should not be a brochure strip. Make capability tags the way you browse the people ("show me everyone who does research"). The practice story sits inside the structure, and you never have to scroll away from people to find it.

**3.5 Design for alumni now, even if they join later.**
Alumni change the data model (a person can have a status of current or alumni, a Slalom era, and an email address that stops working when they leave Slalom). Retrofitting is painful. Build the field and the visual treatment in phase 1, build the invite flow later.

**3.6 The site should compute its answer.**
The headline question stays on screen. A separate view groups what people said into themes and shows who said what, so the answer visibly emerges from the panels. Start with manual theme tags by a curator. Consider assisted clustering later, with a human approving every tag.

**3.7 It needs an owner after launch.**
A site of people goes stale as people leave, change roles, and stop editing. Name a curator role and a refresh rhythm (quarterly nudge, new-joiner onboarding step, alumni transition step).

**3.8 Interactivity is the product.**
A people gallery with nice layouts is easy to build and easy to forget. What makes someone send the link to a friend is how it responds to them. The interaction system gets its own spec ([INTERACTION.md](INTERACTION.md)), its own sandbox (the Interaction Lab), and gets built before the Floor is finished, so the feel of the site is settled first. The test for anything we ship: would someone screen-record it, does it say something about the person, and does it still work with 100 panels on a mid-range laptop.

**3.9 Video changes the cost of everything.**
Images are easy. Video means upload size, processing, storage, bandwidth, captions, autoplay rules, and confidentiality review on moving footage. It's worth it, because video is where the work and the person show up best. But it means a real media pipeline and an answer from Slalom IT on storage and cost early. See [MEDIA.md](MEDIA.md).

## 4. Audiences

Ranked by who the site must work for first.

1. **The team.** If people don't want to be in it, nothing else matters. They're the authors. Design every edit flow around making someone feel good about their panel in ten minutes.
2. **Prospective hires**, especially experienced designers and strategists deciding where to go.
3. **Clients and partners** sizing up who they'd work with.
4. **Alumni** (later). A reason to stay connected, and to be seen as part of the lineage.
5. **Slalom colleagues in other practices**, who learn what the CX practice is like.

Open question: is the first public launch for 1 and 2, or all? See section 12.

## 5. Goals

| Goal | How we'd know |
|---|---|
| People want to be in it | 70 percent of invited practitioners publish a panel within 60 days of launch |
| Panels are distinct from each other | Curator review: no two panels read the same at a glance. At least 5 block types in use across the set |
| The "why" is believable | Recruiter and client feedback in interviews; every published panel has at least one evidence-style answer |
| It feels crafted | Passes design review against [DESIGN.md](DESIGN.md); 60fps on a three-year-old laptop |
| Interactions are worth sharing | Every shipped interaction passes the three tests in [INTERACTION.md](INTERACTION.md). At least half of published panels use a non-default media treatment |
| Media actually gets added | 80 percent of published panels have at least one image or video. 30 percent have video |
| It outlives launch week | Monthly edits rate, curator-owned refresh cadence in place |

## 6. Non-goals (for now)

- A recruiting portal, job listings or application flow.
- A general social network. No feeds, no follows, no DMs.
- Public comments from anonymous visitors.
- Replacing practice pages on slalom.com.
- A CMS for arbitrary marketing content.

## 7. Scope by phase

Details and acceptance criteria are in [BUILD-PLAN.md](BUILD-PLAN.md).

**Phase 0, Foundation (local).** Repo, stack, design tokens, mock data layer behind an interface, 24 fictional profiles with deliberately varied spaces.

**Phase 0b, Interaction Lab.** A dev-only sandbox for building and judging interactions with real media. First four: Lens, Scrub, Pile, bench physics. Gate: they look unmistakably good before more of the site is built around them.

**Phase 1, The Floor.** Full-page panel experience, navigation (scroll-snap, keyboard, map view), panel rendering from stored layout, capability filtering, alumni treatment, mobile layout.

**Phase 2, Make it yours.** Edit mode in place, block kit, themes, motion presets, guardrails, draft and preview, local persistence.

**Phase 3, The Question.** "Why here" answers, theme view, collaboration threads between panels, visitor interactions.

**Phase 4, Real environment.** Production Supabase project and Vercel environment, custom domain, email sender domain, moderation hardening, media storage settings, share cards, security pass.

**Phase 5, Open the doors.** Alumni invite flow, public versus internal visibility, analytics, curator tools.

## 8. Functional requirements

P0 means the product doesn't make sense without it. P1 is expected at launch. P2 is later.

### The Floor
- P0 Full-viewport panel per person, navigable by scroll, drag, arrow keys, and a visible control.
- P0 Overview map of everyone, filterable by capability, office, tenure band, alumni, and "worked with".
- P0 Deep-linkable panels (`/people/[slug]`), correct title and social preview image per person.
- P0 Persistent slim frame on each panel with name, role, office, years at Slalom, capability tags.
- P1 Capability whisper: a short line about the practice that surfaces at panel edges, drawn from a maintained list.
- P1 Mobile layout (vertical snap, same content, single column).
- P2 Ambient sound, off by default.

### The space
- P0 Block kit: statement, work, portrait, object, "ask me about", currently, colleague note, why-here answer, elsewhere links.
- P0 Themes: curated palettes, type pairings, background modes, motion presets, one custom accent.
- P0 Guardrails: enforced contrast (WCAG AA), image size and count limits, no custom scripts, embed allowlist.
- P1 Free placement on a snap grid in addition to ordered stacks.
- P1 Sketch block (draw in the panel, saved as vector).
- P2 Shader and 3D backgrounds as theme options.

### Media and interaction
- P0 Add images and video to a panel by dropping a file on it, with progress shown in place and the person free to keep working.
- P0 Every media block has a treatment. At launch: plain viewer, Lens, Scrub, Pile. See [INTERACTION.md](INTERACTION.md).
- P0 Media pipeline: virus scan, metadata strip, resized renditions, video transcoding, poster frames. See [MEDIA.md](MEDIA.md).
- P0 Playback rules: no audio autoplay, muted loops only in the active panel, captions or transcript for speech, alt text for images.
- P0 Every interaction has a keyboard path and a reduced-motion fallback.
- P0 Interaction Lab (dev only) for building and reviewing interactions in isolation.
- P1 Hotspots, contact sheet, ripple treatments. Object physics on the bench.
- P1 Presence: anonymous ghost cursors and live warmth on the Map.
- P1 Video trim, poster pick, captions upload in the editor.
- P2 Shared benches (a panel owned by two or more people). Peel, timeline strip, depth treatments. Audio clips.

### Work
- P0 Work block has title, role, year, outcome, "why I'm proud", media, confidentiality status.
- P0 Publish blocked until confidentiality status is set; "internal only" work hidden from public view.
- P1 Link a work item to collaborators, which creates a thread between their panels.

### The question
- P0 Headline question visible on landing and in the frame.
- P0 Why-here answers: structured prompts, optional, many per person.
- P1 Theme view: answers grouped by curator-assigned theme.
- P2 Assisted theme suggestion with human approval.

### Visitors
- P1 Leave a mark: small stamps or a one-line note on someone's panel, signed-in Slalom users only, owner can remove.
- P1 "Pass it on" nominate a colleague to add their panel.
- P2 Share a panel as an image card.

### Accounts and roles
- P0 (dev) Persona switcher with seeded test accounts to test member, curator, admin flows.
- P0 (deployed) Email and password sign-in with a confirmation email, through Supabase. People enter their own name, title, office and photo. Signing in grants nothing: only people with an invite get a panel.
- P0 Invite list managed by curators or admins. A curator checks each new person before their first publish.
- P0 Roles: visitor, member (own panel), curator (publish, theme tags, takedown), admin.
- P1 Alumni accounts via invite and email link.

### Moderation
- P0 States: draft, in review, published, taken down. Audit log of status changes.
- P1 Curator queue with preview and one-click approve, request changes.

## 9. Non-functional requirements

- **Accessibility:** WCAG 2.2 AA. Everything keyboard operable. `prefers-reduced-motion` produces a calm, fully usable version. Screen reader order follows reading order, not visual position. Autoplaying media is off.
- **Performance:** Largest contentful paint under 2.5s on a mid-range laptop on a typical office network. Interaction at 60fps on the panel navigation, including while a treatment is running. Only the current panel and its neighbors are mounted. At most one video playing and two decoding. One shared WebGL context for the whole site. Budgets are in [INTERACTION.md](INTERACTION.md).
- **Browser support:** Current Chrome, Edge, Safari, Firefox. Graceful fallback if WebGL is unavailable.
- **Privacy:** Only what a person enters and chooses to show is published. Individual control over photo, office, and years. Right to remove their panel at any time, the same day.
- **Security:** No user-supplied scripts. Uploaded files are re-encoded. Content security policy enforced. Admin actions audited.
- **Brand:** Slalom brand typography and color rules in the frame. See [DESIGN.md](DESIGN.md).
- **Portability:** Code lives in GitHub, the schema lives in SQL migrations in the repo, and the front end is a static build on Vercel. The backend is Supabase, which moved from Lovable Cloud in December 2026 (ARCHITECTURE.md decisions log).

## 10. Metrics

- Panels published, by week, against the invited set.
- Median time to first publish.
- Share of panels using a non-default theme, and with at least one work block.
- Visitor depth: panels opened per session, map-to-panel conversion.
- Why-here answers submitted.
- Qualitative: five recruiter and five client conversations after launch.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Low participation | Starter templates, 10-minute path, a short first-time flow, leadership goes first, a seeded launch set of 20 strong panels |
| Panels look inconsistent or messy | Kit with guardrails, curator review, theme previews |
| Client-confidential work exposed | Required confidentiality status, review step, takedown in one click |
| Heavy visuals hurt performance and accessibility | Mount only nearby panels, budgets, reduced-motion path, test with axe and real keyboard use |
| Becomes a maintenance burden | Named curator, refresh rhythm, onboarding and offboarding hooks |
| Identity is self-asserted, with no directory check | Invite list matched on confirmed email, curator check before a person's first publish, SAML single sign-on stays available later |
| Backend on Supabase is hard to leave | Everything in GitHub, schema as SQL migrations, one Repository interface, exit plan in ARCHITECTURE.md |
| Invite and confirmation emails look like spam or phishing | Sender on our own domain before the first invite, a heads-up message to the team, a test across real inboxes |
| Scope creep into "creative playground" | Phase gates in BUILD-PLAN, cut list kept there |
| Interactions are clever but slow, or break on touch and keyboard | Every interaction has a budget, a fallback, and passes the Lab review before it joins the kit |
| Video storage and bandwidth cost | Limits per person, CDN, renditions capped at 1080p, early answer from Slalom IT |
| Moving footage exposes client work or people who did not agree | Confidentiality inherited from the work, consent line on upload, curator review, one-click takedown |

## 12. Open questions

These need an answer from Tom or someone he names. Defaults in brackets are what the docs currently assume.

1. Who is the first audience at public launch: team and recruits, or clients as well? [team and recruits]
2. Is the site public on the internet, internal behind sign-in, or both with different content? [public view of published panels, edit behind sign-in]
3. Is email sign-in with an invite list acceptable to Slalom security for the pilot, and do we want SAML single sign-on later? [yes for the pilot, revisit at 100 or more people]
4. Who adds the DNS records for slalomcx.com, and who owns the Vercel and Supabase accounts and pays for them? [Tom, IT for DNS]
5. Who owns confidentiality review for work blocks (Marketing, Legal, practice leads)? [practice-level curator plus Marketing]
6. Is Avenir licensed for web use on this domain? [assume yes through Slalom brand, confirm]
7. Do we use the Slalom wordmark in the frame, and who approves a sub-brand look for slalomcx.com? [yes, small, brand team approves]
8. Which capabilities, and what language, describe the practice? [confirm with practice leaders, placeholder list in data]
9. Which offices and sub-capabilities are in scope: all of CX, or the Central region first? [Central region first, structure supports all]
10. Alumni: who is invited, who approves, and is it opt-in for the person leaving? [opt-in, curator approves]
11. Do we want an AI-assisted anything (theme clustering, writing prompts)? [not in v1]
12. Is "Open Studio" the name, or do we want one? [placeholder]
13. Which Supabase plan covers storage and bandwidth for video, and who pays? [Supabase storage, owner TBD]
14. Are video and image limits right (500 MB video, 5 minutes, 3 GB per person)? [yes as defaults]
15. Are third-party embeds (YouTube, Vimeo, Loom) allowed from a Slalom domain? [yes, click to load]
16. Is presence (anonymous live cursors) acceptable from a privacy standpoint, internally and publicly? [yes, nothing stored, opt-out available]
17. Are Vercel and Supabase approved at Slalom for staff photos, bios and excerpts of client work? Lovable's approval doesn't carry over. [to confirm, December 2026]
18. Dev and production separation. [Resolved: two Supabase projects, Vercel Preview on dev and Production on production]
19. How is video processed: in the browser, or by an external service that Slalom must approve? [browser first, see MEDIA.md]

## 13. Reference sites

See the notes at the end of [EXPERIENCE.md](EXPERIENCE.md).
