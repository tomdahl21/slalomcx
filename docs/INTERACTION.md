# Interaction

The interactivity is the product's second job, right after putting people first. This doc sets the bar, names the idea underneath it, catalogues what we'll build, and says how we'll find out what's good. Media handling is in [MEDIA.md](MEDIA.md). Behavior of the site as a whole is in [EXPERIENCE.md](EXPERIENCE.md).

## The bar

An interaction ships only if it passes all three.

1. **Screen-record test.** Would someone capture it and send it to a friend without being asked?
2. **Point test.** Does it tell you something about this person or this practice? A trick that works on anyone's photos fails. A trick that shows how this designer thinks passes.
3. **Floor test.** Does it survive 100 panels, a mid-range laptop, a keyboard, a phone, and reduced motion?

## The idea underneath: traces

A studio is a place where work leaves marks and people leave traces. That's the interaction language for the whole site.

- Things respond to being looked at.
- Things you touch stay slightly changed while you're there.
- You can tell other people are in the room.
- You can see how the work got made, not only the finished shot.

That last one is the practice's argument in miniature. Customer experience design is about the thinking behind the surface. Interactions that peel back the surface fit the subject.

What this rules out: effects with no reason behind them. A cursor blob, parallax for its own sake, text that scrolls sideways because it can. Use them only if a specific panel's theme earns them.

## Five layers of interaction

### A. Media as material

Every image or video a person adds gets rendered through a **treatment** they pick. The treatment is the main way two people with similar photos end up with panels that feel nothing alike. Details on authoring are in [MEDIA.md](MEDIA.md).

| Treatment | What happens | Needs | Phase |
|---|---|---|---|
| Lens | The cursor (or a finger) is a lens that reveals a second image or video underneath. Sketch under final. Wireframe under shipped. Before under after. | Two assets, same aspect | 0b |
| Scrub | Moving across the video scrubs it. Let go and it resumes its loop. | A scrub rendition from the pipeline (short keyframe interval) | 0b |
| Pile | Images sit as a casual pile. Flick the top one away, or use arrow keys. They settle where they land. | 3 to 12 images | 0b |
| Hotspots | The author pins notes to points on an image. "This is where research changed the design." Visitors hover or tab through them. | Image, author-placed pins | 1 |
| Contact sheet | A video breaks into a grid of frames. Drag one out to enlarge. Double click plays from there. | Frames extracted on upload | 1 |
| Ripple | A light displacement shader responds to the pointer. Quiet, used for hero images. | Shared WebGL layer | 1 |
| Peel | A corner lifts to show the caption or outcome underneath. | | 2 |
| Timeline strip | A project as a sequence you can drag through. Images, clips, and notes in order. | | 2 |
| Depth | Subtle 2.5D motion from an estimated depth map. | A depth model. Research item, not a promise | later |

Every media block has a treatment. The default is a plain, well-made viewer, and it's a fine choice. Treatments are picked from a live preview in edit mode.

### B. The bench

Objects on a panel have a little physics. Nudge them, flick them, and they slide and settle against the edges of the bench and each other. Reloading resets them, so nothing a visitor does is permanent and nobody has to worry about wrecking a panel.

- Authors can give an object a back side: click to flip it and read a note.
- Keyboard: focus an object, arrow keys nudge it, Enter flips it.
- Optional soft sound on contact, off by default and silent under reduced motion.

### C. Presence

The room is occupied. When other people are on the same panel, you see them.

- Anonymous ghost cursors move on the panel and fade when they leave. Colors come from the visitor's session, names are never shown unless the person signs in and opts in.
- On the Map, small warmth appears behind people who have visitors right now.
- No presence data is stored. It's a live channel only.
- Anyone can turn it off. It's off by default for reduced motion and for the person who owns the panel, if they ask.

This is where "collaborative" gets literal. Without it, the site is a gallery.

### D. Travel

How you move says as much as what you see.

- Shared-element transitions (View Transitions API, with a fallback) so a work thumbnail grows into its case view, and a mark on the landing field becomes a panel.
- Theme-aware travel: moving from a dark panel to a pale one blends the background across the whole move, so the Floor feels like one continuous room.
- Threads: a thin line connecting two collaborators' frames. Drag it, and the Floor travels along it.

### E. Contribution

Visitors who are signed in can add to the room.

- Stamps and one-line notes on a panel, with the owner able to hide any of them.
- Leave an object: pick from a small curated set and drop it on someone's bench. The owner approves it.
- **Shared benches:** a panel owned by two or more people, for a project team or a pod. Each adds their own blocks, and the theme is agreed together. This is the most collaborative thing in the product, and it needs real design work on ownership and review. Phase 3 at the earliest.

Possible later idea, with a caveat: panels slowly accumulate faint wear where visitors lingered. It's attractive, but it signals popularity, and DESIGN.md says nothing on the site should rank people. If we try it, make it a texture per panel and never show comparisons.

## Interaction contract

Every interaction is a module with the same shape, registered in one place.

```ts
interface Interaction<Props> {
  id: string;
  kind: "treatment" | "object" | "presence" | "travel" | "contribution";
  propsSchema: ZodType<Props>;
  cost: { gpu: "none" | "low" | "med"; cpu: "low" | "med"; memoryMB: number };
  mount(el: HTMLElement, props: Props, ctx: InteractionContext): Instance;
  // Instance: { pause(), resume(), unmount() }
  keyboard?: KeyMap;                 // required if the interaction has pointer behavior
  reducedMotion: "static" | ((el: HTMLElement, props: Props) => Instance);
  describe(props: Props): string;    // text alternative for screen readers
}
```

Rules:
- If it isn't in the registry and doesn't have a static fallback, it doesn't ship.
- Pointer, touch and pen all arrive through one input layer using Pointer Events.
- Only the active panel runs interactions. Neighbors hold still frames.
- **One shared WebGL canvas** for all panels. Browsers cap the number of WebGL contexts, so each panel can't own one. A single renderer draws into whichever panel is active.
- Interaction code never touches layout. It animates transforms, opacity and canvas content only.

## Budgets

- Navigation stays at 60fps on a mid-range laptop, with an interaction running.
- Interactions together cost under 4ms per frame on the main thread.
- One playing video plus posters in the neighbors. At most two videos decoding at once.
- One WebGL context. Texture memory capped at 256MB, and the renderer downscales media when it nears that.
- The frame-time monitor drops quality (disable ripple, simplify physics, lower resolution) if frames run long for two seconds. It never drops the interaction entirely.

## Fallbacks

| Interaction | Reduced motion, touch, or keyboard fallback |
|---|---|
| Lens | A toggle between the two images, or side by side on small screens. Touch drag reveals, same as the cursor. |
| Scrub | Standard video controls with a poster. Scrub with a slider. |
| Pile | Previous and next buttons, and a plain grid view. |
| Hotspots | Numbered list below the image, pins are keyboard focusable. |
| Contact sheet | Grid of frames, each a button. |
| Ripple | Static image. |
| Bench physics | Objects stay where the author placed them. Nudging with arrow keys still works, without animation. |
| Presence | Off. |
| Travel | A fade. |

## The Interaction Lab

Build and judge interactions in isolation before they go into the Floor. A `/lab` route in dev only, one card per interaction, with:

- controls for every prop
- real sample images and videos, including a very large one and a very small one
- an FPS and frame-time meter
- a reduced-motion toggle, a touch emulation toggle, and a keyboard-only mode
- a record button (a short screen capture) to run the screen-record test

An interaction graduates from the Lab into the kit after it passes the three tests in "The bar" and meets its budget. The Lab is also the fastest way for Tom and the team to react to something real. Use it for review sessions.

## Order of work

Phase 0b builds the Lab and the first four interactions (Lens, Scrub, Pile, bench physics), because they set the feel of everything else. If those don't look unmistakably good, stop and fix them before building more of the site around them. Presence and shared benches come in Phase 3, once there's a Floor to put them in.
