# Experience spec

How the site behaves and what a person sees. Product reasoning is in [PRD.md](PRD.md). Visual rules are in [DESIGN.md](DESIGN.md). Interaction and media each have their own spec: [INTERACTION.md](INTERACTION.md) and [MEDIA.md](MEDIA.md). Those two carry the most weight, so read them before building any block.

## The idea in one picture

Think of a long studio with a bench for each person. You walk down it. Each bench is lit differently and covered with that person's things. The studio's name is on the door, and the question the studio exists to answer is painted above it. A narrow strip along the bottom edge tells you who's at each bench and what they do.

## Layers on every panel

Every panel stacks four layers. Keeping them separate is what lets personal spaces be wild while the site stays coherent.

| Layer | Owner | What it holds |
|---|---|---|
| 0, Space | The person | Their blocks, theme, background, motion |
| 1, Frame | Us | Name, role, office, years, capability tags, prev/next, map button, edit button on your own |
| 2, Whisper | Us | One short line about the practice, shown at the edge, rotating |
| 3, Touch | Visitors | Marks, notes, "worked with" threads, share |

Layer 1 is the same on every panel, small, and never covered by Layer 0. Layer 0 never leaks into Layer 1 styling.

## Moving around

**Landing.** Full viewport. The question sits large in the middle. Around it, a loose field of small marks, one per person (initials, a color, a tiny shape from their theme). Moving the cursor brings names forward. Pressing a mark, or just scrolling, travels into that person's panel.

**The Floor.** Panels sit side by side, each exactly one viewport. Navigation:
- Native scroll with CSS scroll-snap (no scroll hijacking, so trackpads, wheels and touch behave the way people expect)
- Arrow keys and PageUp/PageDown
- Drag on desktop
- Prev and next controls in the frame
- Only the current panel and its two neighbors are mounted

**The Map.** One key (M) or a button opens an overview: everyone at once, as a grid or a loose constellation. Filters across the top: capability, office, tenure band, alumni, worked with. Filtering dims people who don't match instead of removing them, so the room never changes size. Pressing a person flies to their panel.

**Threads.** If two people worked together, a "worked with" chip on one panel links to the other. Following it slides the Floor across with a thin line drawn between their frames. Threads come from work blocks that name collaborators.

**Mobile.** Panels stack vertically, one per screen, with snap. Blocks reflow into a single column in the order the person arranged them. Map is a full-screen sheet.

## The Question layer

A view reached from the landing and the frame. It shows the headline question and groups people's "why here" answers into themes a curator has named. Each answer carries the person's name and a link to their panel. Themes are not written in advance. The first version is hand-sorted by the curator. The page never states a conclusion on its own, it shows the pile and the groupings.

## Capability framing

Capabilities are not a brochure strip. They're:
- tags in every frame
- the first filter on the Map
- a short whisper line at panel edges ("Service design. Research. Brand. Content...") that links to the filter
- a single "About the practice" panel that sits first on the Floor, built like a normal panel but owned by the curator

Content comes from `src/content/capabilities.ts`. Language is placeholder until practice leaders confirm it.

## The space

### Blocks

| Block | What it is | Notes |
|---|---|---|
| Statement | Large type, a sentence they'd say | Max about 140 characters, the strongest block on most panels |
| Work | A project: media, role, year, outcome, why I'm proud | Has confidentiality status, links to collaborators |
| Portrait | Photo, cutout, or illustration | Can be replaced with a shape or object |
| Media | One or more images or videos shown through a treatment (Lens, Scrub, Pile and others) | The main source of difference between panels. See INTERACTION.md and MEDIA.md |
| Object | A small thing they'd put on their desk | Image or vector, can be dragged around by visitors for fun |
| Ask me about | 3 to 6 chips | Searchable from the Map |
| Currently | One line: reading, making, obsessed with | Quiet, small |
| Colleague note | A line from a colleague about them | Needs the colleague's approval |
| Why here | An answer to one of the evidence prompts | Feeds the Question layer |
| Sketch | A drawing area | Saved as vector, phase 3 |
| Elsewhere | Links outside | Allowlisted domains |

### Theme controls

- 12 curated palettes, each tested for AA contrast, plus one custom accent color that the system validates and adjusts
- 6 type pairings drawn from licensed and open fonts that fit the brand rules
- Background modes: flat, grain, soft gradient, photo, and later shader presets
- Motion presets: still, drift, magnetic, parallax. Applies to block entrances and idle behavior, not to anything that affects layout
- Cursor behavior: default, trail, spotlight (disabled for touch and reduced motion)

### Placement

Two modes. Stack mode orders blocks in a column or two-column layout and is the default, which also guarantees a clean mobile version. Free mode lets people place blocks on a 12-column snap grid. In free mode the system generates the mobile order from top-left to bottom-right unless the person sets it.

### Guardrails

- Contrast is checked on every text and background pairing, and failing combinations can't be saved
- Max 40 blocks per panel (decided December 2026, matching the schema). A free layout fits about a dozen, so larger panels use the stacked layout. Media limits are in MEDIA.md
- No custom scripts or HTML, embeds only from an allowlist
- Images and video are re-encoded, resized and stripped of metadata on upload
- Video with speech needs captions or a transcript before publishing
- Motion respects `prefers-reduced-motion` unconditionally
- Alt text required for images before publishing

## Interaction

Interaction is where panels become distinct. The panel owner picks a treatment for each image or video, objects on the bench respond to touch, visitors can see each other, and moving between panels carries the theme with it. The full catalogue, the three tests an interaction has to pass, budgets, and fallbacks are in [INTERACTION.md](INTERACTION.md).

## Editing

An edit button on your own panel switches the panel into edit mode in place. You see the real panel, with a block tray and a theme drawer. Changes autosave as a draft. "Preview as visitor" shows the exact published look. "Publish" puts the update live when nothing in it needs a curator. A first publish, new images or video, a new project, or making something more visible goes to a curator instead, and the button says "Send for review" with the reason beside it. Curators can request changes with a comment. Outside edit mode you see your own latest version, marked "Not live yet" or "Waiting for a curator" while visitors see the published one.

First-time path (target: ten minutes):
1. Confirm your email, then enter name, title, office, start year, and add a photo. Choose what to show.
2. Pick a starter: Editorial, Gallery, Scrapbook, Quiet.
3. Answer two prompts from [VOICE.md](VOICE.md).
4. Add one work item.
5. Preview, submit.

## Visitor touch

- Stamps (small shapes) and one-line notes, for signed-in Slalom users only
- Owner can hide any mark
- Objects on the bench can be nudged around, and the arrangement resets on reload (playful, not saved)
- "Pass it on": nominate a colleague, who gets a message with a link to start their panel

## Alumni

A person has `status: current | alumni`. Alumni panels:
- stay on the Floor in their original place
- show a "Slalom, 2016 to 2022" line in the frame in place of years
- have a separate filter on the Map
- can update their own space through an invite link, until revoked

## Motion principles

- Movement follows the person's theme, not ours. Our frame is nearly still.
- Nothing moves faster than 300ms for state changes. Travel between panels is longer and eased.
- Idle motion is slow and low amplitude.
- Everything is optional. A fully still version must feel intentional, not broken.
- No sound unless asked for.

## Accessibility

- Order in the DOM matches reading order, not visual position
- Focus is visible and managed when panels change
- Map and Floor have keyboard equivalents for every pointer action
- Reduced-motion mode replaces travel animation with a fade and turns off idle motion and cursor effects
- Color is never the only carrier of meaning
- All media has alt text or captions

## Reference sites

Two references were provided. What I could actually verify:

- **a1.gallery interactive design**: a curated list, 47 sites at time of reading. The page mostly names sites by type (3D agency, typographic portfolio, experimental portfolio) and doesn't describe their interactions. Sites named on it that are worth opening for specific behavior include Phantom Studios, forpeople, Bailey Elith, Michele Greco, MKTLM, Osmo, Igma, basement.studio and Stokt Creative Co.
- **Living Letters** (living-letters-zeta.vercel.app): I could only read the page metadata. It describes itself as a playground for words where you type a word, pick a material and touch the letters, on a near-black background. I couldn't see how it actually behaves. If the person who built it can share a screen recording or the repo, that's the best way to get the touch physics and material feel right for the Object block.

Add notes here as you review the sites: what to borrow, what to avoid.

| Site | What to borrow | What to avoid |
|---|---|---|
| (add) | | |
