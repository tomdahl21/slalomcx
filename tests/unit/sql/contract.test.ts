/**
 * One set of behaviours, run against both repositories: the JSON one the app uses today and the
 * Supabase one, here over PGlite with the real migrations. If they ever disagree, swapping the
 * backend in Phase 2 would change what people see, so these must stay green for both.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Actor, ViewerContext } from "@/lib/auth/viewer";
import { createJsonRepository } from "@/lib/repo/memory";
import { createSupabaseRepository } from "@/lib/repo/supabase";
import { PermissionError, PublishBlockedError, type Repository } from "@/lib/repo/types";
import type { Block, Media, Work } from "@/lib/schema";
import { blankSpace } from "@/lib/schema/space";
import * as seed from "../../../scripts/seed/source";
import { freshDb, inTx } from "./db";
import { pgliteClient } from "./client";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 60_000);

type For = (who: ViewerContext) => Repository;
const impls: [string, (body: (repo: For) => Promise<void>) => Promise<void>][] = [
  [
    "json",
    async (body) => {
      const r = createJsonRepository(
        structuredClone({
          people: seed.people,
          spaces: seed.spaces,
          works: seed.works,
          media: seed.media,
          answerThemes: seed.answerThemes,
        }),
      );
      await body(() => r);
    },
  ],
  ["supabase", (body) => inTx(db, () => body((who) => createSupabaseRepository(pgliteClient(db, who))))],
];

const anon: ViewerContext = { kind: "anonymous" };
const jo: Actor = { kind: "member", personId: "p02" };
const chen: Actor = { kind: "member", personId: "p04" };
const gus: Actor = { kind: "curator", personId: "p19" };
const noor: Actor = { kind: "member", personId: "p25" };

const draft = (personId: string, blocks: Block[]) => ({ ...blankSpace(personId, new Date()), blocks });
const said: Block = { id: "s1", type: "statement", text: "I map the parts of a service nobody owns." };
const photo = (id: string, extra: Partial<Media> = {}): Media => ({
  id,
  ownerId: "p02",
  kind: "image",
  status: "ready",
  originalKey: `p02/${id}/original.jpg`,
  renditions: [],
  confidentiality: "public",
  bytes: 1000,
  createdAt: new Date().toISOString(),
  ...extra,
});

describe.each(impls)("%s repository", (_name, run) => {
  it("lists what each viewer may see", () =>
    run(async (as) => {
      expect(await as(anon).listPeople({ asViewer: anon })).toHaveLength(22);
      expect((await as(gus).listPeople({ asViewer: gus })).length).toBe(25);
      const research = await as(anon).listPeople({ asViewer: anon, filter: { capability: "research" } });
      expect(research.every((p) => p.capabilities.includes("research"))).toBe(true);
    }));

  it("keeps drafts to the owner and staff", () =>
    run(async (as) => {
      await as(jo).saveSpaceDraft("p02", draft("p02", [said]), jo);
      expect((await as(jo).getDraft("p02", { asViewer: jo }))?.blocks).toEqual([said]);
      expect(await as(gus).getDraft("p02", { asViewer: gus })).not.toBeNull();
      expect(await as(chen).getDraft("p02", { asViewer: chen })).toBeNull();
      expect(await as(anon).getDraft("p02", { asViewer: anon })).toBeNull();
      expect((await as(anon).getSpace("p02", { asViewer: anon }))?.blocks).not.toContainEqual(said);
      await expect(as(chen).saveSpaceDraft("p02", draft("p02", [said]), chen)).rejects.toBeInstanceOf(PermissionError);
    }));

  it("blocks sending an image with no description, then lets it through", () =>
    run(async (as) => {
      await as(jo).saveMedia(photo("m-p02-desk"), jo);
      const block: Block = { id: "m1", type: "media", mediaIds: ["m-p02-desk"], treatment: { id: "plain", props: {} } };
      await as(jo).saveSpaceDraft("p02", draft("p02", [said, block]), jo);
      const err = await as(jo)
        .submitDraft("p02", jo)
        .catch((e) => e);
      expect(err).toBeInstanceOf(PublishBlockedError);
      expect(err.issues).toEqual([
        { blockId: "m1", mediaId: "m-p02-desk", message: "this image needs alt text, or mark it decorative" },
      ]);
      await as(jo).saveMedia(photo("m-p02-desk", { alt: "My desk" }), jo);
      await as(jo).submitDraft("p02", jo);
      expect((await as(jo).getDraft("p02", { asViewer: jo }))?.state).toBe("in_review");
    }));

  it("runs a first publish from send to published", () =>
    run(async (as) => {
      await as(noor).saveSpaceDraft("p25", draft("p25", [said]), noor);
      expect(await as(noor).reviewReasons("p25", noor)).toEqual([{ code: "first" }]);
      expect(await as(noor).submitDraft("p25", noor)).toBe("in_review");
      expect(await as(gus).listPendingReviews(gus)).toContain("p25");
      expect(await as(noor).listPendingReviews(noor)).toEqual([]);
      await expect(as(noor).publishDraft("p25", noor)).rejects.toBeInstanceOf(PermissionError);
      await as(gus).publishDraft("p25", gus, "Looks good");
      const live = await as(anon).getSpace("p25", { asViewer: anon });
      expect(live?.blocks).toEqual([said]);
      expect(live?.state).toBe("published");
      expect(await as(noor).getDraft("p25", { asViewer: noor })).toBeNull();
      const audit = await as(noor).listAudit("p25");
      expect(audit.at(-1)).toMatchObject({ actorId: "p19", action: "draft:in_review->published", note: "Looks good" });
    }));

  it("sends a draft back with a note the owner can read", () =>
    run(async (as) => {
      await as(noor).saveSpaceDraft("p25", draft("p25", [said]), noor);
      await as(noor).submitDraft("p25", noor);
      await as(gus).requestChanges("p25", gus, "Say what you're reading.");
      expect((await as(noor).getDraft("p25", { asViewer: noor }))?.state).toBe("changes_requested");
      expect(await as(noor).reviewReasons("p25", noor)).toContainEqual({ code: "first" });
      const audit = await as(noor).listAudit("p25");
      expect(audit.at(-1)).toMatchObject({
        action: "draft:in_review->changes_requested",
        note: "Say what you're reading.",
      });
    }));

  it("publishes an update straight away when there's nothing new to check", () =>
    run(async (as) => {
      await as(jo).saveSpaceDraft("p02", draft("p02", [said]), jo);
      expect(await as(jo).reviewReasons("p02", jo)).toEqual([]);
      expect(await as(jo).submitDraft("p02", jo)).toBe("published");
      expect((await as(anon).getSpace("p02", { asViewer: anon }))?.blocks).toEqual([said]);
      expect(await as(jo).getDraft("p02", { asViewer: jo })).toBeNull();
      expect(await as(gus).listPendingReviews(gus)).not.toContain("p02");
      expect((await as(jo).listAudit("p02")).at(-1)).toMatchObject({
        actorId: "p02",
        action: "draft:draft->published",
      });
      await expect(as(chen).reviewReasons("p02", chen)).rejects.toBeInstanceOf(PermissionError);
    }));

  it("sends a new image to a curator, and visitors only see it once it's checked", () =>
    run(async (as) => {
      await as(jo).saveMedia(photo("m-p02-new", { alt: "My desk" }), jo);
      const block: Block = { id: "m1", type: "media", mediaIds: ["m-p02-new"], treatment: { id: "plain", props: {} } };
      await as(jo).saveSpaceDraft("p02", draft("p02", [said, block]), jo);
      expect(await as(jo).reviewReasons("p02", jo)).toEqual([{ code: "new_media", id: "m-p02-new" }]);
      expect(await as(jo).submitDraft("p02", jo)).toBe("in_review");
      expect(await as(anon).getMedia(["m-p02-new"], { asViewer: anon })).toEqual([]);
      expect(await as(chen).getMedia(["m-p02-new"], { asViewer: chen })).toEqual([]);
      expect(await as(jo).getMedia(["m-p02-new"], { asViewer: jo })).toHaveLength(1);
      await as(gus).publishDraft("p02", gus);
      expect(await as(anon).getMedia(["m-p02-new"], { asViewer: anon })).toHaveLength(1);
      // Checked now, so using it again needs no review.
      await as(jo).saveSpaceDraft("p02", draft("p02", [block]), jo);
      expect(await as(jo).reviewReasons("p02", jo)).toEqual([]);
    }));

  it("sends a new project to a curator, and hides it until then", () =>
    run(async (as) => {
      const work: Work = {
        id: "w-p02-new",
        ownerId: "p02",
        title: "Clinic intake",
        year: 2026,
        role: "Designer",
        outcome: "Check-in went from twenty minutes to six.",
        whyProud: "The front desk designed half of it.",
        mediaIds: [],
        confidentiality: "public",
        collaborators: [],
      };
      await as(jo).saveWork(work, jo);
      expect((await as(anon).listWorks("p02", { asViewer: anon })).map((w) => w.id)).not.toContain(work.id);
      await as(jo).saveSpaceDraft("p02", draft("p02", [{ id: "w1", type: "work", workId: work.id }]), jo);
      expect(await as(jo).reviewReasons("p02", jo)).toEqual([{ code: "new_work", id: work.id }]);
      expect(await as(jo).submitDraft("p02", jo)).toBe("in_review");
    }));

  it("holds visitors to the checked visibility when a project is made more visible", () =>
    run(async (as) => {
      const p01: Actor = { kind: "member", personId: "p01" };
      const internal = (await as(p01).listWorks("p01", { asViewer: p01 })).find(
        (w) => w.confidentiality === "internal",
      )!;
      // Its media are internal too, so drop them: internal media can't sit in a public project.
      const { clientLabel: _c, ...rest } = internal;
      void _c;
      await as(p01).saveWork({ ...rest, confidentiality: "public", mediaIds: [] }, p01);
      expect((await as(anon).listWorks("p01", { asViewer: anon })).map((w) => w.id)).not.toContain(internal.id);
      expect((await as(chen).listWorks("p01", { asViewer: chen })).map((w) => w.id)).toContain(internal.id);
      await as(p01).saveSpaceDraft("p01", draft("p01", [{ id: "w1", type: "work", workId: internal.id }]), p01);
      const reasons = await as(p01).reviewReasons("p01", p01);
      expect(reasons).toContainEqual({ code: "more_visible", id: internal.id });
      expect(await as(p01).submitDraft("p01", p01)).toBe("in_review");
      await as(gus).publishDraft("p01", gus);
      expect((await as(anon).listWorks("p01", { asViewer: anon })).map((w) => w.id)).toContain(internal.id);
    }));

  it("keeps finished media's files as they were, while alt text can change", () =>
    run(async (as) => {
      const up = photo("m-p02-up", {
        status: "uploading",
        originalKey: "p02/m-p02-up/960.webp",
        renditions: [{ label: "960", url: "storage://media/p02/m-p02-up/960.webp", mime: "image/webp", bytes: 10 }],
      });
      await as(jo).saveMedia(up, jo);
      const ready = { ...up, status: "ready" as const };
      await as(jo).saveMedia(ready, jo);
      await as(jo).saveMedia({ ...ready, alt: "My desk" }, jo);
      await expect(
        as(jo).saveMedia({ ...ready, renditions: [{ ...ready.renditions[0], bytes: 11 }] }, jo),
      ).rejects.toBeInstanceOf(PermissionError);
      await expect(as(jo).saveMedia({ ...ready, status: "uploading" }, jo)).rejects.toBeInstanceOf(PermissionError);
    }));

  it("lets owners save their own work only", () =>
    run(async (as) => {
      const work: Work = {
        id: "w-p02-clinic",
        ownerId: "p02",
        title: "Clinic intake",
        year: 2026,
        role: "Designer",
        outcome: "Check-in went from twenty minutes to six.",
        whyProud: "The front desk designed half of it.",
        mediaIds: [],
        confidentiality: "anonymized",
        clientLabel: "A regional hospital",
        collaborators: [],
      };
      await as(jo).saveWork(work, jo);
      expect(await as(jo).listWorks("p02", { asViewer: jo })).toContainEqual(work);
      await expect(as(chen).saveWork({ ...work, id: "w-p04-x", ownerId: "p02" }, chen)).rejects.toThrow();
    }));

  it("keeps internal work from visitors", () =>
    run(async (as) => {
      const visitor = await as(anon).listWorks("p01", { asViewer: anon });
      const member = await as(chen).listWorks("p01", { asViewer: chen });
      expect(visitor.some((w) => w.confidentiality === "internal")).toBe(false);
      expect(member.some((w) => w.confidentiality === "internal")).toBe(true);
    }));

  it("applies what a person chooses to show", () =>
    run(async (as) => {
      await as(jo).savePerson("p02", { visibility: { photo: true, office: false, years: false } }, jo);
      const seen = await as(anon).getPersonBySlug("jo-park", { asViewer: anon });
      expect(seen?.office).toBeUndefined();
      expect(seen?.startYear).toBeUndefined();
      expect((await as(jo).getPersonBySlug("jo-park", { asViewer: jo }))?.office).toBeDefined();
      await expect(as(jo).savePerson("p02", { role: "" }, jo)).rejects.toThrow();
    }));

  it("lets staff invite someone, keeps them off the Floor for visitors, and cancels", () =>
    run(async (as) => {
      const input = {
        email: "Ada@Example.com",
        displayName: "Ada Lindqvist",
        role: "Senior consultant",
        office: "Chicago",
        startYear: 2022,
        capabilities: ["research" as const],
      };
      await expect(as(jo).invitePerson(input, jo)).rejects.toBeInstanceOf(PermissionError);
      const inv = await as(gus).invitePerson(input, gus);
      expect(inv).toMatchObject({ email: "ada@example.com", displayName: "Ada Lindqvist", slug: "ada-lindqvist" });
      await expect(as(gus).invitePerson(input, gus)).rejects.toThrow("already has an invite waiting");
      const second = await as(gus).invitePerson({ ...input, email: "ada2@example.com" }, gus);
      expect(second.slug).toBe("ada-lindqvist-2");

      const mine = (await as(gus).listInvites(gus)).filter((v) => v.email.endsWith("@example.com"));
      expect(mine.map((v) => v.email).sort()).toEqual(["ada2@example.com", "ada@example.com"]);
      expect(await as(jo).listInvites(jo)).toEqual([]);
      expect(await as(anon).getPersonBySlug("ada-lindqvist", { asViewer: anon })).toBeNull();
      expect(await as(gus).getPersonBySlug("ada-lindqvist", { asViewer: gus })).toMatchObject({
        role: "Senior consultant",
      });

      await expect(as(jo).cancelInvite(inv.id, jo)).rejects.toBeInstanceOf(PermissionError);
      await as(gus).cancelInvite(inv.id, gus);
      expect(await as(gus).getPersonBySlug("ada-lindqvist", { asViewer: gus })).toBeNull();
      expect((await as(gus).listInvites(gus)).some((v) => v.id === inv.id)).toBe(false);
    }));

  it("reads answer themes", () =>
    run(async (as) => {
      expect((await as(anon).listAnswerThemes()).map((t) => t.id).sort()).toEqual(
        seed.answerThemes.map((t) => t.id).sort(),
      );
    }));
});

describe("the review rule", () => {
  it("gives the same answer in both repositories for every person's unchanged panel", async () => {
    const answers: Record<string, Record<string, string[]>> = {};
    for (const [name, run] of impls) {
      answers[name] = {};
      await run(async (as) => {
        for (const p of seed.people) {
          const me: Actor = { kind: "member", personId: p.id };
          const live = await as(me).getSpace(p.id, { asViewer: me });
          await as(me).saveSpaceDraft(p.id, live ?? draft(p.id, [said]), me);
          const reasons = await as(me).reviewReasons(p.id, me);
          answers[name][p.id] = reasons.map((r) => `${r.code}:${r.id ?? ""}`).sort();
        }
      });
    }
    expect(answers.supabase).toEqual(answers.json);
    // Published panels go straight live. The rest need a curator.
    const live = seed.spaces.filter((s) => s.state === "published").map((s) => s.personId);
    for (const id of live) expect(answers.json[id]).toEqual([]);
    expect(answers.json.p25).toEqual(["first:"]);
  });
});
