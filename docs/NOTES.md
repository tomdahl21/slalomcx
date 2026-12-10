# Notes

Things that surprised us. Add to the top.

## Experience pass (December 2026)

Tom's read of the first build: it looked like a list. Direction: large panels that fill the page, fun ways to move to the next person, motion and interactive elements that keep the interface alive even when nobody's touching it, a frame that's subtle and in the corners with the real Slalom logo, people and media first. What's in now:

- **Travel.** Panels tilt and recede as they leave and come forward as they arrive. Blocks move at different depths (parallax). The room color blends between the two people's themes. On arrival, blocks settle in with a stagger. Mouse drag throws you to the next person with a rubber band at the ends.
- **Alive at rest.** Statements ripple slowly and lean away from the cursor word by word. Portraits tilt toward the cursor. Blocks bob. Theme blobs drift. After four idle seconds, piles shuffle themselves, lenses wander, scrub clips play at quarter speed, landing marks call out names, and the next button nudges.
- **Interactions.** Pile (throw cards off), Lens (reveal the second image), Scrub (move to move through time), objects you can throw around the bench, work cards that turn over to show why they're proud and who they worked with. Collaborator names travel the Floor to that person.
- **Still version.** Reduced motion or "Pause motion" stops everything ambient. Every interaction keeps a button or key path.

What I think is still flat:
- The stand-in media. Real photos and video will change the feel more than anything else. Making the Phase 0b sample set is the next most useful thing.
- Dense panels (Rosalind) scroll inside the panel, which works but hides half the work below the fold. Worth trying a wider bench or a "more" tray.
- The landing marks are initials. Small crops of each person's media would make the field more interesting.
- Theme still and quiet panels (Jo Park, Ignatius Bello) rely on the statement ripple alone. That might be right, since that's the person's choice.
- Travel between far-apart people (from the Map) is a long smooth scroll. A dedicated fly-to transition would feel better.

## Edit mode demo (December 2026)

Pulled forward from Phase 2 so the editing feel can be judged next to the Floor. Switch "Viewing as" to Jo Park, go to her panel and press "Edit my space".

- Same renderer as view mode. Each block gets a handle; clicking one opens it in the drawer on the right. Move earlier, move later and remove sit on the block and in the drawer.
- The add tray at the bottom: Photos (or drop images on the panel), Project, Statement, Why here, Ask me about, Currently, Links.
- The Theme tab: starters, the 12 palettes, type, background, motion, cursor and a custom accent. A failing accent says its ratio and won't save. "Fix it for me" mixes it toward the text color until it passes.
- Drafts autosave and survive a reload. "See it as a visitor" hides the handles. "Send for review" runs the publish checks (alt text, captions, ownership, confidentiality) and points at the block that needs fixing.
- A curator (Gus) sees "Review changes" on a panel waiting for review, and can publish or send notes back. Jo then sees the notes in the drawer.
- "Reset edits" in the persona bar clears everything stored locally.

Second pass:

- First-time path for someone with nothing yet. Noor Castellanos (p25) is a new joiner with no panel. "Edit my space" opens a five-step guide in the drawer: you (name, title, office, start year, photo, what to show), a starter, a headline and two prompts, one project, then preview and send. The panel fills in beside it as you type. Anyone with two blocks or fewer can start the guide from the drawer.
- Drag to reorder in a stack, with a glide as blocks swap (transforms only, nothing with reduced motion). Alt and the arrow keys do the same from the keyboard.
- The Free layout from the Blocks tab. Drag blocks on the 12-column grid, drag the corner to resize. Arrow keys move a picked block, and Shift with the arrow keys resizes it. Wren (p07) starts on a free layout.
- Undo and redo for the space, from the tray or Cmd/Ctrl+Z. Typing into one field counts as one step.
- Focal point on every image: click the thumbnail, or use the arrow keys on it.
- An end-to-end test checks that the preview is pixel-identical to the published panel.

Not yet: video upload, cropping, touch dragging (touch uses the buttons, so it never fights with scrolling), and a statement on a narrow free block can overflow its box.

## Moved to Vercel and Supabase (December 2026)

- Lovable can't connect to an existing repo, and the repo it created sat in the Slalom GitHub organisation, out of reach without an admin. Tom chose Vercel for hosting and Supabase for the backend.
- Code change: `src/lib/backend.ts` now creates the client with supabase-js from two build settings, and `vercel.json` serves the single-page app. Nothing else changed: sign-in, uploads and the migrations were already written against Supabase.
- `docs/LOVABLE-SETUP.md` became `docs/SETUP.md`. Earlier notes below mention Lovable; they describe what was true then.
- Open: Slalom approval for Vercel and Supabase, and paid plans.

## Uploads (December 2026)

- With Lovable Cloud, images are resized in the browser to four sizes and uploaded straight to the private bucket. The block appears at once with a local preview, a thin progress bar runs along the bottom of the image, and the side panel shows the percentage and, after a failure, Try again. Alt text typed while it uploads is kept.
- Rows store paths, and links are signed when an image is shown, an hour at a time.
- Closed a gap: a finished image's files could have been swapped in place, past review. The database now refuses that, refuses overwrites in storage, and only takes files for media that's still uploading.
- Without a backend (dev personas, demo) images stay in the browser as before.
- Checked in a throwaway build with a fake client, at 1440 and 390: failure, retry, progress, finish. Not yet against real Lovable storage. On a phone the side panel covers the bottom of the image, so the failure shows in the panel rather than on the image.

## Inviting people (December 2026)

Tom asked for an invite page so real accounts don't need SQL for each person.

- `/invite`, for curators and admins, linked from the bar at the bottom of the Floor. Name, email, job title, office, start year and what they do. It creates the person and invite, then emails a one-time sign-in link. The list below shows who has joined, with Send again and Cancel for the rest.
- The app can't use Supabase's admin invite, which needs the service key. It uses a one-time sign-in link instead. That needs sign-ups on, so a Before User Created hook (migration `20261210000700_invite_people.sql`) refuses accounts for addresses with no open invite. The hook has to be switched on in the dashboard (SETUP.md, step 2).
- Without a backend the page saves invites in the browser and sends no email.
- Tested on PGlite: staff only, slugs made unique, repeats and unknown capabilities refused, cancel, the hook's answers, and the path from invite to member. Both repositories run the same behaviour test. Browser tests cover the form, the list, cancel and axe at 1440 and 390.
- Not yet checked against real Supabase. To check: that the hook runs for one-time links, how the emails look, and that the link lands on `/welcome` asking for a password.
- On a phone there's no link to the page, because the bar at the bottom is hidden on small screens. Type `/invite`.

## Sign-in (December 2026)

- `/sign-in` (email and password, reset link) and `/welcome` (choose a password after an invite or reset link). A "Sign in" button in the frame for visitors, and "Signed in as … · Sign out" at the bottom for members.
- Off until Lovable's client exists. In dev the persona switcher still decides who you are.
- Tested on PGlite with a stand-in for the auth service: members, curators and admins get the right viewer, an account with no invite stays a visitor and is told why, wrong passwords and reset requests never reveal whether an address exists. The form was checked in a throwaway build with a fake client at 1440 and 390, with axe.
- Not yet tested against real Lovable Cloud auth. Image uploads still store data in the row, so they need the storage work before members upload anything on the dev project.

## Updates go live (December 2026)

Tom asked for edits to show when he makes an update.

- Publish puts an update live straight away unless it needs a curator: a first publish, new images or video, a new project, or something made more visible. The bar says which, and why.
- Your own panel shows your latest version outside edit mode, marked "Not live yet", "Waiting for a curator" or "Changes requested". On a phone the labels are shorter ("Not live", "In review", "See notes") and the reason beside Publish is left to screen readers, because the corner is too tight.
- Closed a gap found on the way: works and media saved straight to the database, so a project switched from internal to public was visible at once, with no review. Visitors now see only what a curator has checked, at the visibility it was checked at (migration `20261210000500_review_rule.sql`).
- Still in this browser only until Lovable is connected.

## Backend, written ahead of Lovable (December 2026)

- `supabase/migrations`: schema, row-level security on every table, validation of layouts, review and state functions, invites, roles and storage rules.
- `src/lib/repo/supabase.ts`: the Repository over Supabase, not yet wired in.
- `tests/unit/sql`: the migrations run on PGlite. Every persona is compared between the JSON repository and the database. Writes and denials are covered for each role, the same behaviour tests run against both repositories, and guard tests fail if a table lacks row-level security or a function is opened to visitors.
- Found and fixed while writing the tests: filtering a media block for a viewer lost the owner's image order.
- Next: the steps in LOVABLE-SETUP.md, then sign-in screens, real uploads and a smoke test on the dev project.

## Phase 0

- **Avenir has no Greek or Chinese glyphs.** Δήμητρα Καλογεράκη and 陈思远 fall back to a system font at a lighter weight, so those names look quieter than everyone else's in the frame. That reads as ranking. Before Phase 1 ships, pick fallbacks per script with matching weight (for example Noto Sans for Greek and Noto Sans SC for Chinese, loaded from the repo). Add it to the type pairings work.
- **Opacity fails contrast at frame sizes.** 12px metadata at 80 percent opacity measured 3.61:1. Added `--ink-muted` and stopped using opacity for text.
- **Zod 4 runs object refinements even after a field fails.** A bad accent like `red` threw inside the contrast check instead of being rejected. Every refinement now checks shapes first, and `tests/unit/fuzz.test.ts` throws junk at each schema to prove nothing crashes.
- (Next.js only, before the move to Vite) Cache Components flagged `new Date()` in server components during prerender.
