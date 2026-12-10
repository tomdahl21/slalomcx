# Design direction

Applies to the frame (Layer 1 and 2) and to the system that constrains personal spaces. Personal spaces use the theme kit, not these rules directly.

## Posture

The frame behaves like the wall of a gallery. Quiet, neutral, precise. The people's spaces are the work on the wall. If the frame is loud, every panel has to fight it.

## Brand rules

- **Primary typeface: Avenir.** Heavy for names and headings, Medium for UI, Book for body. Confirm web licensing for slalomcx.com before launch (open question 6 in the PRD). Until then, use the system fallback stack `"Avenir Next", Avenir, "Helvetica Neue", Arial, sans-serif` in development.
- **Accent serif: Lora.** For italic emphasis and pull quotes, sparingly. Open source, load from the repo, not a CDN.
- **Slalom blue:** `#0C62FB`. Use on light backgrounds for links, active states and small marks.
- **Dark blue:** `#002FAF`. Print and formal uses, and hover or pressed states on light backgrounds.
- **White** `#FFFFFF` for the wordmark on dark or navy backgrounds. Black as the default wordmark color.
- **Wordmark:** use the official SVG from the brand asset library. Do not redraw or approximate it. The master asset has `viewBox="0 0 216 56.1"` and six paths, with identical geometry across colors. Embed it inline with `height` set and `fill` on the `<svg>`, with no fill attributes on individual paths. Place it small, in the frame only, and check with the brand team how a slalomcx.com lockup should look.

## Tokens (starting values)

```css
:root {
  --ink: #0B0B0C;
  --paper: #F6F5F2;
  --line: color-mix(in srgb, var(--ink) 14%, transparent);
  --slalom-blue: #0C62FB;
  --slalom-deep: #002FAF;

  --font-ui: "Avenir Next", Avenir, "Helvetica Neue", Arial, sans-serif;
  --font-accent: "Lora", Georgia, serif;

  --frame-h: 56px;          /* bottom frame height, desktop */
  --space-1: 4px; --space-2: 8px; --space-3: 12px;
  --space-4: 16px; --space-5: 24px; --space-6: 40px; --space-7: 64px;

  --ease-travel: cubic-bezier(.22, .8, .2, 1);
  --dur-ui: 200ms;
  --dur-travel: 900ms;
}
```

Per-person themes override a separate set of variables on the panel root (`--space-bg`, `--space-fg`, `--space-accent`, `--space-font-display`, `--space-font-body`). Frame styles never read those.

## Type scale (frame)

| Use | Size and weight |
|---|---|
| Question (landing) | clamp(40px, 7vw, 120px), Heavy, tight leading |
| Person name in frame | 15px, Heavy |
| Frame metadata | 12px, Medium, 0.02em tracking |
| Whisper | 13px, Lora italic |
| Map labels | 12px Medium |

Spaces can go much larger. The frame should not.

## Frame anatomy (desktop)

Changed December 2026, at Tom's direction: the frame is four quiet corners, not a bottom strip. Panels sit inset from the window edge (44px sides, 48px top, 64px bottom) and the frame lives in that gutter, so no space can ever cover it. The gutter shows the "room": the current panel's color pushed slightly darker, blending between two people's colors as you travel. Frame text is ink or paper, whichever reads on the room.

- Top left: the Slalom wordmark, small, black or white. Goes back to the start.
- Top right: the headline question in Lora italic (from the first person onward), the "Everyone" map button, and "Pause motion".
- Bottom left: name, role, office, years or alumni era, capability tags.
- Bottom right: position (07 / 22), previous and next. Hovering next shows the next person's name.
- Whisper: not placed yet. Candidate spot is the top right, replacing the question on some panels.

Neighboring panels peek in at the side edges, which is the main hint that there's more to see.

## Starter themes

Four starters people can pick from. Each is a complete theme with sensible defaults, so a bare panel already looks designed.

- **Editorial:** large statement type, paper background, one accent, work cards in a column.
- **Gallery:** dark ink background, work media full-bleed, small type.
- **Scrapbook:** free placement, objects and photos overlapped, grain texture, accent color.
- **Quiet:** one statement, one work, generous empty space.

Design these first and test the system against them. If these four don't look like they belong to the same place, the kit is wrong.

## What to avoid

- Gradients and glow in the frame
- Custom cursor in the frame
- Entrance animation on the frame, it's the one thing that stays put
- Drop shadows to separate layers, use space and a hairline instead
- Stock illustration, stock iconography, emoji as design
- Any visual signal that implies ranking among people (size, position, ordering by seniority)

## Ordering on the Floor

Not hierarchical. Default order is stable but arbitrary (seeded shuffle per day, with the curator panel always first). Never order by title or tenure. Alumni are interleaved, not grouped.
