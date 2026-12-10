import {
  AnswerTheme,
  AuditEvent,
  Confidentiality,
  Media,
  migrateSpace,
  Person,
  publishIssues,
  Space,
  Work,
} from "@/lib/schema";
import type { Actor } from "@/lib/auth/viewer";
import {
  canSeeChecked,
  canSeeSpace,
  canTransition,
  canInvite,
  canWriteSpace,
  mediaChangeProblem,
  viewPerson,
} from "@/lib/permissions";
import type { ViewerContext } from "@/lib/auth/viewer";
import { emptyBaseline, recordChecked, reviewReasons, type Baseline } from "@/lib/review";
import { InviteInput, slugify, uniqueSlug, type Invite } from "@/lib/invites";
import { NotFoundError, PermissionError, PublishBlockedError, type PeopleFilter, type Repository } from "./types";
import { isStaff, isSelf } from "@/lib/auth/viewer";

export type SeedData = {
  people: unknown[];
  spaces: unknown[];
  works: unknown[];
  media: unknown[];
  answerThemes: unknown[];
};

/**
 * In-memory repository over validated seed data. Shared by the JSON driver and the unit tests.
 * Every record is validated on the way in. A space that fails validation is replaced by a safe
 * empty draft and logged, so one bad layout never takes the Floor down.
 */
/** Local changes layered over the seed: what the browser store persists between visits. */
export type Overlay = {
  live: unknown[];
  drafts: unknown[];
  works: unknown[];
  media: unknown[];
  audit: unknown[];
  people?: unknown[];
  /** Invites made in this browser, and the people they created (in `people`). */
  invites?: unknown[];
  /** What a curator has checked since the seed: [id, confidentiality] pairs. */
  reviewed?: { works: unknown[]; media: unknown[] };
};

export type RepoOptions = {
  now?: () => Date;
  overlay?: Overlay;
  /** Called after every write with everything that differs from the seed. */
  onChange?: (overlay: Overlay) => void;
};

export function createJsonRepository(seed: SeedData, opts: RepoOptions | (() => Date) = {}): Repository {
  const { now = () => new Date(), overlay, onChange } = typeof opts === "function" ? { now: opts } : opts;
  const people = seed.people.map((p) => Person.parse(p));
  const works = seed.works.map((w) => Work.parse(w));
  const media = seed.media.map((m) => Media.parse(m));
  const answerThemes = seed.answerThemes.map((t) => AnswerTheme.parse(t));
  const spaces = new Map<string, Space>();
  for (const raw of seed.spaces) {
    const personId = (raw as { personId?: unknown })?.personId;
    try {
      const s = migrateSpace(raw);
      spaces.set(s.personId, s);
    } catch (err) {
      console.error(`[repo] invalid space for ${String(personId)}, using a safe fallback`, err);
      if (typeof personId === "string") spaces.set(personId, fallbackSpace(personId, now()));
    }
  }
  const audit: AuditEvent[] = [];
  // The seed counts as checked. Anything added after it waits for a curator before visitors see it.
  const baseline: Baseline = emptyBaseline();
  for (const w of works) baseline.works.set(w.id, w.confidentiality);
  for (const m of media) baseline.media.set(m.id, m.confidentiality);
  const reviewedSince: Baseline = emptyBaseline();
  const drafts = new Map<string, Space>();
  const invites: Invite[] = [];
  const touched = {
    live: new Set<string>(),
    works: new Set<string>(),
    media: new Set<string>(),
    people: new Set<string>(),
  };

  // Apply what this browser saved last time. Anything that no longer validates is dropped, not trusted.
  if (overlay) {
    const ok = <T>(schema: { safeParse: (x: unknown) => { success: boolean; data?: T } }, x: unknown) => {
      const r = schema.safeParse(x);
      return r.success ? (r.data as T) : null;
    };
    for (const x of overlay.media ?? []) {
      const m = ok<Media>(Media, x);
      if (m) {
        const i = media.findIndex((y) => y.id === m.id);
        if (i >= 0) media[i] = m;
        else media.push(m);
        touched.media.add(m.id);
      }
    }
    for (const x of overlay.works ?? []) {
      const w = ok<Work>(Work, x);
      if (w) {
        const i = works.findIndex((y) => y.id === w.id);
        if (i >= 0) works[i] = w;
        else works.push(w);
        touched.works.add(w.id);
      }
    }
    for (const x of overlay.live ?? []) {
      const sp = ok<Space>(Space, x);
      if (sp) {
        spaces.set(sp.personId, sp);
        touched.live.add(sp.personId);
      }
    }
    for (const x of overlay.drafts ?? []) {
      const sp = ok<Space>(Space, x);
      if (sp) drafts.set(sp.personId, sp);
    }
    for (const x of overlay.invites ?? []) {
      const v = x as Partial<Invite> | null;
      if (v && typeof v.id === "string" && typeof v.email === "string" && typeof v.personId === "string") {
        invites.push({
          id: v.id,
          email: v.email,
          personId: v.personId,
          displayName: String(v.displayName ?? ""),
          slug: String(v.slug ?? ""),
          createdAt: String(v.createdAt ?? ""),
        });
      }
    }
    for (const x of overlay.people ?? []) {
      const p = ok<Person>(Person, x);
      const i = p ? people.findIndex((y) => y.id === p.id) : -1;
      // Only seed people, or people an invite here created, can come from the overlay: it can't invent anyone.
      if (p && i >= 0) {
        people[i] = p;
        touched.people.add(p.id);
      } else if (p && invites.some((v) => v.personId === p.id) && !people.some((y) => y.slug === p.slug)) {
        people.push(p);
        touched.people.add(p.id);
      }
    }
    for (const kind of ["works", "media"] as const) {
      for (const x of overlay.reviewed?.[kind] ?? []) {
        if (!Array.isArray(x) || typeof x[0] !== "string") continue;
        const c = Confidentiality.safeParse(x[1]);
        if (!c.success) continue;
        baseline[kind].set(x[0], c.data);
        reviewedSince[kind].set(x[0], c.data);
      }
    }
    for (const x of overlay.audit ?? []) {
      const a = ok<AuditEvent>(AuditEvent, x);
      if (a) audit.push(a);
    }
  }

  const changed = () =>
    onChange?.({
      live: [...touched.live].map((id) => spaces.get(id)).filter(Boolean),
      drafts: [...drafts.values()],
      works: works.filter((w) => touched.works.has(w.id)),
      media: media.filter((m) => touched.media.has(m.id)),
      audit,
      people: people.filter((p) => touched.people.has(p.id)),
      invites,
      reviewed: { works: [...reviewedSince.works], media: [...reviewedSince.media] },
    });

  const check = (space: Space) => {
    const before = { works: new Map(baseline.works), media: new Map(baseline.media) };
    recordChecked(baseline, space, works, media);
    for (const kind of ["works", "media"] as const) {
      for (const [id, c] of baseline[kind]) if (before[kind].get(id) !== c) reviewedSince[kind].set(id, c);
    }
  };

  const seesWork = (v: ViewerContext, w: Work) =>
    canSeeChecked(v, w.ownerId, w.confidentiality, baseline.works.get(w.id));
  const seesMedia = (v: ViewerContext, m: Media) =>
    canSeeChecked(
      v,
      m.ownerId,
      m.confidentiality,
      baseline.media.get(m.id),
      people.find((p) => p.id === m.ownerId)?.photoMediaId === m.id,
    );

  const reasonsFor = (personId: string, d: Space) =>
    reviewReasons({
      live: spaces.get(personId) ?? null,
      draft: d,
      works: works.filter((w) => w.ownerId === personId),
      media: media.filter((m) => m.ownerId === personId),
      baseline,
    });

  const log = (actorId: string, subjectId: string, action: string, note?: string) =>
    audit.push(
      AuditEvent.parse({
        id: `a-${audit.length + 1}-${now().getTime()}`,
        actorId,
        subjectType: "space",
        subjectId,
        action,
        at: now().toISOString(),
        note,
      }),
    );

  const cannotReviewOwn = (actor: Actor, personId: string) => {
    if (!isStaff(actor)) throw new PermissionError("Only a curator can do that.");
    if (actor.personId === personId) throw new PermissionError("A curator can't review their own panel.");
  };

  const matches = (p: Person, f?: PeopleFilter) =>
    !f ||
    ((!f.capability || p.capabilities.includes(f.capability)) &&
      (!f.office || p.office === f.office) &&
      (!f.status || p.status === f.status));

  return {
    async listPeople({ asViewer, filter }) {
      return people
        .filter((p) => {
          const s = spaces.get(p.id);
          return s ? canSeeSpace(asViewer, s) : isSelf(asViewer, p.id) || isStaff(asViewer);
        })
        .filter((p) => matches(p, filter))
        .map((p) => viewPerson(asViewer, p, spaces.get(p.id)));
    },

    async getPersonBySlug(slug, { asViewer }) {
      const p = people.find((x) => x.slug === slug);
      if (!p) return null;
      const s = spaces.get(p.id);
      const visible = s ? canSeeSpace(asViewer, s) : isSelf(asViewer, p.id) || isStaff(asViewer);
      return visible ? viewPerson(asViewer, p, s) : null;
    },

    async getSpace(personId, { asViewer }) {
      const s = spaces.get(personId);
      if (!s || !canSeeSpace(asViewer, s)) return null;
      // Work blocks pointing at works this viewer can't see are removed on the server.
      const hidden = new Set(works.filter((w) => w.ownerId === personId && !seesWork(asViewer, w)).map((w) => w.id));
      const hiddenMedia = new Set(
        media.filter((m) => m.ownerId === personId && !seesMedia(asViewer, m)).map((m) => m.id),
      );
      const blocks = s.blocks
        .filter((b) => !(b.type === "work" && hidden.has(b.workId)))
        .filter(
          (b) => !(b.type === "colleagueNote" && !b.approved && !isSelf(asViewer, personId) && !isStaff(asViewer)),
        )
        .map((b) => (b.type === "media" ? { ...b, mediaIds: b.mediaIds.filter((id) => !hiddenMedia.has(id)) } : b))
        .filter((b) => !(b.type === "media" && b.mediaIds.length === 0))
        .filter(
          (b) => !((b.type === "portrait" || b.type === "object" || b.type === "sketch") && hiddenMedia.has(b.mediaId)),
        );
      return structuredClone({ ...s, blocks });
    },

    async getDraft(personId, { asViewer }) {
      if (!isSelf(asViewer, personId) && !isStaff(asViewer)) return null;
      const d = drafts.get(personId);
      return d ? structuredClone(d) : null;
    },

    async saveSpaceDraft(personId, space, actor) {
      if (!canWriteSpace(actor, personId)) throw new PermissionError("You can only edit your own space.");
      if (space.personId !== personId) throw new PermissionError("That space belongs to someone else.");
      if (!people.some((p) => p.id === personId)) throw new NotFoundError();
      const existing = drafts.get(personId);
      // Editing never changes the published panel. A draft in review stays in review, so the owner can keep editing.
      const state =
        existing?.state === "in_review" || existing?.state === "changes_requested" ? existing.state : "draft";
      const { publishedAt: _p, ...rest } = space;
      void _p;
      drafts.set(personId, Space.parse({ ...rest, state, updatedAt: now().toISOString() }));
      changed();
    },

    async discardDraft(personId, actor) {
      if (!canWriteSpace(actor, personId)) throw new PermissionError("You can only edit your own space.");
      drafts.delete(personId);
      changed();
    },

    async submitDraft(personId, actor) {
      if (!canWriteSpace(actor, personId)) throw new PermissionError("You can only send your own space.");
      const d = drafts.get(personId);
      if (!d) throw new NotFoundError("There's no draft to send.");
      const issues = publishIssues(
        d,
        works.filter((w) => w.ownerId === personId),
        media,
      );
      if (issues.length) throw new PublishBlockedError(issues);
      const at = now().toISOString();
      if (reasonsFor(personId, d).length === 0) {
        // Nothing a curator hasn't seen: it goes live now.
        spaces.set(personId, Space.parse({ ...d, state: "published", updatedAt: at, publishedAt: at }));
        touched.live.add(personId);
        drafts.delete(personId);
        log(actor.personId, personId, `draft:${d.state}->published`, "Nothing new to check.");
        changed();
        return "published";
      }
      drafts.set(personId, { ...d, state: "in_review", updatedAt: at });
      log(actor.personId, personId, `draft:${d.state}->in_review`);
      changed();
      return "in_review";
    },

    async reviewReasons(personId, actor) {
      if (!isSelf(actor, personId) && !isStaff(actor)) throw new PermissionError("You can only check your own panel.");
      const d = drafts.get(personId);
      return d ? reasonsFor(personId, d) : [];
    },

    async publishDraft(personId, actor, note) {
      cannotReviewOwn(actor, personId);
      const d = drafts.get(personId);
      if (!d || d.state !== "in_review") throw new PermissionError("There's nothing waiting for review.");
      const issues = publishIssues(
        d,
        works.filter((w) => w.ownerId === personId),
        media,
      );
      if (issues.length) throw new PublishBlockedError(issues);
      const at = now().toISOString();
      spaces.set(personId, Space.parse({ ...d, state: "published", updatedAt: at, publishedAt: at }));
      touched.live.add(personId);
      drafts.delete(personId);
      check(d);
      log(actor.personId, personId, "draft:in_review->published", note);
      changed();
    },

    async requestChanges(personId, actor, note) {
      cannotReviewOwn(actor, personId);
      const d = drafts.get(personId);
      if (!d || d.state !== "in_review") throw new PermissionError("There's nothing waiting for review.");
      drafts.set(personId, { ...d, state: "changes_requested" });
      log(actor.personId, personId, "draft:in_review->changes_requested", note);
      changed();
    },

    async listPendingReviews(actor) {
      if (!isStaff(actor)) return [];
      return [...drafts.values()]
        .filter((d) => d.state === "in_review" && d.personId !== actor.personId)
        .map((d) => d.personId);
    },

    async saveWork(work, actor) {
      if (!canWriteSpace(actor, work.ownerId)) throw new PermissionError("You can only edit your own work.");
      const w = Work.parse(work);
      const i = works.findIndex((x) => x.id === w.id);
      if (i >= 0 && works[i].ownerId !== w.ownerId) throw new PermissionError("That work belongs to someone else.");
      if (i >= 0) works[i] = w;
      else works.push(w);
      touched.works.add(w.id);
      changed();
    },

    async savePerson(personId, patch, actor) {
      if (!canWriteSpace(actor, personId)) throw new PermissionError("You can only change your own details.");
      const i = people.findIndex((p) => p.id === personId);
      if (i < 0) throw new NotFoundError();
      const { photoMediaId, ...rest } = patch;
      if (photoMediaId) {
        const m = media.find((x) => x.id === photoMediaId);
        if (!m || m.ownerId !== personId) throw new PermissionError("That photo belongs to someone else.");
      }
      const next = { ...people[i], ...rest };
      if (photoMediaId === null) delete next.photoMediaId;
      else if (photoMediaId) next.photoMediaId = photoMediaId;
      people[i] = Person.parse(next);
      touched.people.add(personId);
      changed();
      return viewPerson(actor, people[i], spaces.get(personId));
    },

    async saveMedia(m, actor) {
      if (!canWriteSpace(actor, m.ownerId)) throw new PermissionError("You can only add your own media.");
      const parsed = Media.parse(m);
      const i = media.findIndex((x) => x.id === parsed.id);
      if (i >= 0 && media[i].ownerId !== parsed.ownerId)
        throw new PermissionError("That media belongs to someone else.");
      const problem = mediaChangeProblem(i >= 0 ? media[i] : undefined, parsed);
      if (problem) throw new PermissionError(problem);
      if (i >= 0) media[i] = parsed;
      else media.push(parsed);
      touched.media.add(parsed.id);
      changed();
    },

    async setSpaceState(personId, state, actor, note) {
      const s = spaces.get(personId);
      if (!s) throw new NotFoundError();
      if (!canTransition(actor, personId, s.state, state)) throw new PermissionError("You can't make that change.");
      const at = now().toISOString();
      spaces.set(
        personId,
        Space.parse({ ...s, state, updatedAt: at, publishedAt: state === "published" ? at : s.publishedAt }),
      );
      touched.live.add(personId);
      // Only staff can put a panel back up, so that counts as a check.
      if (state === "published") check(s);
      log(actor.personId, personId, `state:${s.state}->${state}`, note);
      changed();
    },

    async listWorks(ownerId, { asViewer }) {
      const s = spaces.get(ownerId);
      const visible = s ? canSeeSpace(asViewer, s) : isSelf(asViewer, ownerId) || isStaff(asViewer);
      if (!visible) return [];
      return structuredClone(works.filter((w) => w.ownerId === ownerId && seesWork(asViewer, w)));
    },

    async getMedia(ids, { asViewer }) {
      const want = new Set(ids);
      return structuredClone(
        media.filter((m) => {
          if (!want.has(m.id) || !seesMedia(asViewer, m)) return false;
          const s = spaces.get(m.ownerId);
          // Media of a hidden person is as hidden as the person.
          return s ? canSeeSpace(asViewer, s) : isSelf(asViewer, m.ownerId) || isStaff(asViewer);
        }),
      );
    },

    async listAnswerThemes() {
      return structuredClone(answerThemes);
    },

    async listAudit(subjectId) {
      return structuredClone(subjectId ? audit.filter((a) => a.subjectId === subjectId) : audit);
    },

    async invitePerson(input, actor) {
      if (!canInvite(actor)) throw new PermissionError("Only a curator can invite people.");
      const i = InviteInput.parse(input);
      if (invites.some((v) => v.email === i.email)) throw new Error("That address already has an invite waiting.");
      const id = `p-${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
      const slug = uniqueSlug(slugify(i.displayName) || id, (x) => people.some((p) => p.slug === x));
      const person = Person.parse({
        id,
        slug,
        status: "current",
        displayName: i.displayName,
        role: i.role,
        office: i.office,
        startYear: i.startYear,
        capabilities: [...new Set(i.capabilities)].sort(),
        visibility: { photo: true, office: true, years: true },
      });
      people.push(person);
      touched.people.add(id);
      const invite: Invite = {
        id: crypto.randomUUID(),
        email: i.email,
        personId: id,
        displayName: person.displayName,
        slug,
        createdAt: now().toISOString(),
      };
      invites.unshift(invite);
      log(actor.personId, id, "invite:created");
      changed();
      return { ...invite };
    },

    async listInvites(actor) {
      return canInvite(actor) ? structuredClone(invites) : [];
    },

    async cancelInvite(id, actor) {
      if (!canInvite(actor)) throw new PermissionError("Only a curator can cancel an invite.");
      const at = invites.findIndex((v) => v.id === id);
      if (at < 0) throw new NotFoundError("That invite doesn't exist.");
      const [gone] = invites.splice(at, 1);
      // Nobody can sign in as an invited person here, so the person always goes with the invite.
      const p = people.findIndex((x) => x.id === gone.personId);
      if (p >= 0 && touched.people.has(gone.personId) && !spaces.has(gone.personId)) {
        people.splice(p, 1);
        touched.people.delete(gone.personId);
        drafts.delete(gone.personId);
      }
      log(actor.personId, gone.personId, "invite:cancelled");
      changed();
    },
  };
}

function fallbackSpace(personId: string, at: Date): Space {
  return {
    personId,
    version: 1,
    state: "draft",
    theme: {
      palette: "paper",
      typePairing: "avenir-solo",
      background: { mode: "flat" },
      motion: "still",
      cursor: "default",
    },
    placement: "stack",
    blocks: [],
    updatedAt: at.toISOString(),
  };
}

export type { Actor };
