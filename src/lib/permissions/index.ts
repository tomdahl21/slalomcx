/**
 * Permission rules as pure functions. The interface uses them to show or hide controls, and the JSON
 * repository uses them to filter. From Phase 2 the same rules are enforced in SQL (row-level security
 * and security definer functions), and a policy test checks the two agree (ARCHITECTURE.md).
 */
import { isSelf, isSignedIn, isStaff, type Actor, type ViewerContext } from "@/lib/auth/viewer";
import type { Confidentiality, Media, Person, Space, SpaceState } from "@/lib/schema";
import { checkedVisibility } from "@/lib/review";
import type { PersonView } from "@/lib/repo/types";

/** Can this viewer see this space at all? */
export function canSeeSpace(v: ViewerContext, space: Space): boolean {
  if (isSelf(v, space.personId) || isStaff(v)) return true;
  return space.state === "published";
}

/**
 * The rule visitors are held to for a work or media item on someone's panel. The owner and staff see
 * everything. Everyone else sees only what a curator has checked, at the stricter of its visibility now
 * and when it was checked. `isPhoto` is the person's current profile photo: profile details go live
 * without review, so the photo follows only the plain rule.
 */
export function canSeeChecked(
  v: ViewerContext,
  ownerId: string,
  now: Confidentiality,
  checked: Confidentiality | undefined,
  isPhoto = false,
): boolean {
  if (isSelf(v, ownerId) || isStaff(v)) return true;
  if (isPhoto) return now !== "internal" || isSignedIn(v);
  if (checked === undefined) return false;
  const c = checkedVisibility(now, checked);
  return c !== "internal" || isSignedIn(v);
}

/** Applies the person's visibility choices. The owner and staff see everything. */
export function viewPerson(v: ViewerContext, p: Person, space: Space | undefined): PersonView {
  const full = isSelf(v, p.id) || isStaff(v);
  const view: PersonView = {
    id: p.id,
    slug: p.slug,
    status: p.status,
    displayName: p.displayName,
    role: p.role,
    capabilities: p.capabilities,
    visibility: p.visibility,
  };
  if (full || p.visibility.office) view.office = p.office;
  if (full || p.visibility.years) {
    view.startYear = p.startYear;
    if (p.endYear !== undefined) view.endYear = p.endYear;
  }
  if ((full || p.visibility.photo) && p.photoMediaId) view.photoMediaId = p.photoMediaId;
  if (full && space) view.spaceState = space.state;
  return view;
}

/** Who may move a space to which state. */
export function canSetState(actor: Actor, ownerId: string, to: SpaceState): boolean {
  if (isStaff(actor)) return true;
  if (actor.personId !== ownerId) return false;
  // Members can submit for review, pull back to draft, and remove their own panel at any time.
  return to === "in_review" || to === "draft" || to === "taken_down";
}

/** Who may move a space from one state to another. Mirrors the SQL transition function (Phase 2). */
export function canTransition(actor: Actor, ownerId: string, from: SpaceState, to: SpaceState): boolean {
  if (from === to) return false;
  // A curator can't approve their own panel.
  if (to === "published" && actor.personId === ownerId) return false;
  if (to === "published" && from !== "in_review" && from !== "taken_down") return false;
  if (to === "changes_requested" && from !== "in_review") return false;
  return canSetState(actor, ownerId, to);
}

/** Who may invite people, see invites and cancel them. Mirrors is_staff() in invite_person. */
export function canInvite(v: ViewerContext): boolean {
  return isStaff(v);
}

export function canWriteSpace(actor: Actor, ownerId: string): boolean {
  return actor.personId === ownerId;
}

/**
 * Once media is past uploading, its files stay as a curator saw them. Mirrors media_guard in SQL.
 * Returns why the change isn't allowed, or null. (The SQL also checks paths stay in the owner's folder,
 * which only applies to stored files.)
 */
export function mediaChangeProblem(before: Media | undefined, after: Media): string | null {
  if (!before || before.status === "uploading") return null;
  if (after.status === "uploading") return "A finished upload can't start again. Add the file as new media.";
  const files = (m: Media) =>
    JSON.stringify([
      m.ownerId,
      m.kind,
      m.originalKey,
      m.renditions,
      m.poster,
      m.scrubUrl,
      m.frames,
      m.durationSec,
      m.blurDataUrl,
      m.bytes,
    ]);
  return files(before) === files(after)
    ? null
    : "The files of finished media can't change. Add the new file as new media.";
}
