import type { Actor, ViewerContext } from "@/lib/auth/viewer";
import type { AnswerTheme, AuditEvent, Media, Person, PublishIssue, Space, SpaceState, Work } from "@/lib/schema";
import type { CapabilityId } from "@/content/capabilities";
import type { ReviewReason } from "@/lib/review";
import type { Invite, InviteInput } from "@/lib/invites";

export type PeopleFilter = {
  capability?: CapabilityId;
  office?: string;
  status?: Person["status"];
};

/**
 * A person as a given viewer may see them. Fields the person chose to hide are absent,
 * not blanked, so they can't leak through to the client.
 */
export type PersonView = Omit<Person, "office" | "startYear" | "endYear" | "photoMediaId" | "identity"> & {
  office?: string;
  startYear?: number;
  endYear?: number;
  photoMediaId?: string;
  /** Only present for the owner and staff. */
  spaceState?: SpaceState;
};

/** What a person may change about themselves. Status, slug and capabilities stay with admins. */
export type PersonPatch = Partial<Pick<Person, "displayName" | "role" | "office" | "startYear" | "visibility">> & {
  photoMediaId?: string | null;
};

export type ViewerOpts = { asViewer: ViewerContext };

export interface Repository {
  listPeople(opts: ViewerOpts & { filter?: PeopleFilter }): Promise<PersonView[]>;
  getPersonBySlug(slug: string, opts: ViewerOpts): Promise<PersonView | null>;
  getSpace(personId: string, opts: ViewerOpts): Promise<Space | null>;
  /**
   * Drafts live apart from the published panel, so visitors keep seeing the published version
   * while the owner edits and a curator reviews. Only the owner and staff can read a draft.
   */
  getDraft(personId: string, opts: ViewerOpts): Promise<Space | null>;
  saveSpaceDraft(personId: string, space: Space, actor: Actor): Promise<void>;
  discardDraft(personId: string, actor: Actor): Promise<void>;
  /**
   * Owner sends their draft. It goes live straight away if nothing in it needs a curator (src/lib/review.ts),
   * otherwise it waits for review. Throws PublishBlockedError if anything blocks publishing.
   */
  submitDraft(personId: string, actor: Actor): Promise<"published" | "in_review">;
  /** Why the current draft would need a curator. Empty means it would go live. Owner and staff only. */
  reviewReasons(personId: string, actor: Actor): Promise<ReviewReason[]>;
  /** Curator publishes a draft in review. Never their own. */
  publishDraft(personId: string, actor: Actor, note?: string): Promise<void>;
  requestChanges(personId: string, actor: Actor, note: string): Promise<void>;
  /** People with a draft waiting for review. Staff only. */
  listPendingReviews(actor: Actor): Promise<string[]>;
  saveWork(work: Work, actor: Actor): Promise<void>;
  /** The owner's own profile. Goes live straight away: it's directory information, not panel content. */
  savePerson(personId: string, patch: PersonPatch, actor: Actor): Promise<PersonView>;
  saveMedia(media: Media, actor: Actor): Promise<void>;
  setSpaceState(personId: string, state: SpaceState, actor: Actor, note?: string): Promise<void>;
  listWorks(ownerId: string, opts: ViewerOpts): Promise<Work[]>;
  getMedia(ids: string[], opts: ViewerOpts): Promise<Media[]>;
  listAnswerThemes(): Promise<AnswerTheme[]>;
  listAudit(subjectId?: string): Promise<AuditEvent[]>;
  /**
   * Staff only. Creates the person and their invite together. Emailing the link is separate
   * (AuthController.sendInvite), because the JSON repository has no email.
   */
  invitePerson(input: InviteInput, actor: Actor): Promise<Invite>;
  /** Every invite, newest first. Staff only. */
  listInvites(actor: Actor): Promise<Invite[]>;
  /** Takes back an unused invite, and the person it created if nobody has signed in as them. Staff only. */
  cancelInvite(id: string, actor: Actor): Promise<void>;
}

export class PermissionError extends Error {
  constructor(message = "You can't do that.") {
    super(message);
    this.name = "PermissionError";
  }
}

export class PublishBlockedError extends Error {
  constructor(public issues: PublishIssue[]) {
    super(issues.map((i) => i.message).join(" "));
    this.name = "PublishBlockedError";
  }
}

export class NotFoundError extends Error {
  constructor(message = "Not found.") {
    super(message);
    this.name = "NotFoundError";
  }
}
