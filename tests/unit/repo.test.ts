import { beforeEach, describe, expect, it } from "vitest";
import type { ViewerContext } from "@/lib/auth/viewer";
import { createJsonRepository } from "@/lib/repo/memory";
import { PermissionError, PublishBlockedError, type Repository } from "@/lib/repo/types";
import * as seed from "../../scripts/seed/source";

const anon: ViewerContext = { kind: "anonymous" };
const member = (id: string): ViewerContext => ({ kind: "member", personId: id });
const curator: ViewerContext = { kind: "curator", personId: "p19" };

let repo: Repository;
beforeEach(() => {
  repo = createJsonRepository(
    structuredClone({
      people: seed.people,
      spaces: seed.spaces,
      works: seed.works,
      media: seed.media,
      answerThemes: seed.answerThemes,
    }),
  );
});

describe("internal work never reaches anonymous viewers", () => {
  it("listWorks drops internal works for anonymous", async () => {
    const works = await repo.listWorks("p01", { asViewer: anon });
    expect(works.length).toBeGreaterThan(0);
    expect(works.some((w) => w.confidentiality === "internal")).toBe(false);
  });

  it("getSpace removes work blocks that point at internal works", async () => {
    const internal = new Set(seed.works.filter((w) => w.confidentiality === "internal").map((w) => w.id));
    for (const p of seed.people) {
      const s = await repo.getSpace(p.id, { asViewer: anon });
      if (!s) continue;
      expect(s.blocks.some((b) => b.type === "work" && internal.has(b.workId))).toBe(false);
    }
  });

  it("getMedia drops internal media for anonymous", async () => {
    const ids = seed.media.map((m) => m.id);
    const got = await repo.getMedia(ids, { asViewer: anon });
    expect(got.some((m) => m.confidentiality === "internal")).toBe(false);
  });

  it("signed-in members do see internal works", async () => {
    const works = await repo.listWorks("p01", { asViewer: member("p02") });
    expect(works.some((w) => w.confidentiality === "internal")).toBe(true);
  });
});

describe("drafts and reviews", () => {
  it("hides unpublished spaces from anonymous and other members", async () => {
    expect(await repo.getSpace("p23", { asViewer: anon })).toBeNull();
    expect(await repo.getSpace("p24", { asViewer: member("p01") })).toBeNull();
    expect(await repo.getPersonBySlug("corinne-batiste", { asViewer: anon })).toBeNull();
  });

  it("shows them to the owner and to curators", async () => {
    expect(await repo.getSpace("p23", { asViewer: member("p23") })).not.toBeNull();
    expect(await repo.getSpace("p24", { asViewer: curator })).not.toBeNull();
  });

  it("lists only published people to anonymous, and everyone, including the new joiner, to curators", async () => {
    expect((await repo.listPeople({ asViewer: anon })).length).toBe(22);
    expect((await repo.listPeople({ asViewer: curator })).length).toBe(25);
  });

  it("hides unapproved colleague notes from everyone but the owner and staff", async () => {
    await repo.setSpaceState("p23", "in_review", { kind: "member", personId: "p23" });
    await repo.setSpaceState("p23", "published", curator);
    const asOther = await repo.getSpace("p23", { asViewer: anon });
    expect(asOther?.blocks.some((b) => b.type === "colleagueNote")).toBe(false);
    const asOwner = await repo.getSpace("p23", { asViewer: member("p23") });
    expect(asOwner?.blocks.some((b) => b.type === "colleagueNote")).toBe(true);
  });
});

describe("visibility choices", () => {
  it("drops hidden fields instead of blanking them", async () => {
    const people = await repo.listPeople({ asViewer: anon });
    const priya = people.find((p) => p.id === "p11")!;
    expect("startYear" in priya).toBe(false);
    const beatrix = people.find((p) => p.id === "p17")!;
    expect("office" in beatrix).toBe(false);
    const ines = people.find((p) => p.id === "p21")!;
    expect("photoMediaId" in ines).toBe(false);
  });

  it("the owner sees their own hidden fields", async () => {
    const me = (await repo.listPeople({ asViewer: member("p11") })).find((p) => p.id === "p11")!;
    expect(me.startYear).toBe(2016);
  });

  it("never exposes identity or space state to the public", async () => {
    const people = await repo.listPeople({ asViewer: anon });
    expect(people.every((p) => !("identity" in p) && !("spaceState" in p))).toBe(true);
  });
});

describe("writes", () => {
  it("a member can only save their own draft", async () => {
    const s = (await repo.getSpace("p02", { asViewer: member("p02") }))!;
    await expect(repo.saveSpaceDraft("p02", s, { kind: "member", personId: "p01" })).rejects.toThrow(PermissionError);
    await repo.saveSpaceDraft(
      "p02",
      { ...s, blocks: [...s.blocks, { id: "b-new", type: "currently", text: "Settling in." }] },
      { kind: "member", personId: "p02" },
    );
    const draft = await repo.getDraft("p02", { asViewer: member("p02") });
    expect(draft?.blocks).toHaveLength(2);
    expect(draft?.state).toBe("draft");
  });

  it("rejects an invalid layout on save", async () => {
    const s = (await repo.getSpace("p02", { asViewer: member("p02") }))!;
    const bad = { ...s, blocks: [{ id: "b1", type: "statement", text: "x".repeat(500) }] } as unknown as typeof s;
    await expect(repo.saveSpaceDraft("p02", bad, { kind: "member", personId: "p02" })).rejects.toThrow();
  });

  it("members can't publish themselves, curators can, and it's audited", async () => {
    await expect(repo.setSpaceState("p24", "published", { kind: "member", personId: "p24" })).rejects.toThrow(
      PermissionError,
    );
    await repo.setSpaceState("p24", "published", { kind: "curator", personId: "p19" }, "Looks good");
    const audit = await repo.listAudit("p24");
    expect(audit).toHaveLength(1);
    expect(audit[0].action).toBe("state:in_review->published");
  });

  it("a member can take their own panel down the same day", async () => {
    await repo.setSpaceState("p02", "taken_down", { kind: "member", personId: "p02" });
    expect(await repo.getSpace("p02", { asViewer: anon })).toBeNull();
  });
});

describe("transitions", () => {
  it("a curator can't approve their own panel", async () => {
    await repo.setSpaceState("p19", "draft", { kind: "member", personId: "p19" });
    await repo.setSpaceState("p19", "in_review", { kind: "member", personId: "p19" });
    await expect(repo.setSpaceState("p19", "published", curator)).rejects.toThrow(PermissionError);
  });

  it("changes can only be requested on a panel in review", async () => {
    await expect(repo.setSpaceState("p23", "changes_requested", curator)).rejects.toThrow(PermissionError);
    await repo.setSpaceState("p24", "changes_requested", curator, "Name the client less");
    expect((await repo.getSpace("p24", { asViewer: member("p24") }))?.state).toBe("changes_requested");
  });
});

describe("drafts and review", () => {
  const jo = { kind: "member", personId: "p02" } as const;
  const gus = { kind: "curator", personId: "p19" } as const;
  // A new photo, so the update needs a curator (src/lib/review.ts).
  const edit = async () => {
    await repo.saveMedia(
      {
        id: "m-p02-fresh",
        ownerId: "p02",
        kind: "image",
        status: "ready",
        originalKey: "k",
        renditions: [],
        confidentiality: "public",
        alt: "A new photo",
        bytes: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      jo,
    );
    const s = (await repo.getSpace("p02", { asViewer: member("p02") }))!;
    await repo.saveSpaceDraft(
      "p02",
      {
        ...s,
        blocks: [
          ...s.blocks,
          { id: "b-new", type: "media", mediaIds: ["m-p02-fresh"], treatment: { id: "plain", props: {} } },
        ],
      },
      jo,
    );
  };

  it("visitors keep seeing the published panel while a draft exists", async () => {
    await edit();
    expect((await repo.getSpace("p02", { asViewer: anon }))?.blocks).toHaveLength(1);
    expect(await repo.getDraft("p02", { asViewer: anon })).toBeNull();
    expect(await repo.getDraft("p02", { asViewer: member("p01") })).toBeNull();
    expect(await repo.getDraft("p02", { asViewer: curator })).not.toBeNull();
  });

  it("submit, then a curator publishes, then visitors see it", async () => {
    await edit();
    await repo.submitDraft("p02", jo);
    expect(await repo.listPendingReviews(gus)).toEqual(["p02"]);
    expect(await repo.listPendingReviews(jo)).toEqual([]);
    expect(await repo.getMedia(["m-p02-fresh"], { asViewer: anon })).toEqual([]);
    await repo.publishDraft("p02", gus);
    expect((await repo.getSpace("p02", { asViewer: anon }))?.blocks).toHaveLength(2);
    expect(await repo.getMedia(["m-p02-fresh"], { asViewer: anon })).toHaveLength(1);
    expect(await repo.getDraft("p02", { asViewer: jo })).toBeNull();
  });

  it("a curator can request changes, and the owner keeps editing", async () => {
    await edit();
    await repo.submitDraft("p02", jo);
    await repo.requestChanges("p02", gus, "Add one project.");
    expect((await repo.getDraft("p02", { asViewer: jo }))?.state).toBe("changes_requested");
    expect((await repo.listAudit("p02")).at(-1)?.note).toBe("Add one project.");
    await expect(repo.publishDraft("p02", gus)).rejects.toThrow(PermissionError);
  });

  it("a curator can't publish their own draft", async () => {
    const s = (await repo.getSpace("p19", { asViewer: curator }))!;
    await repo.saveSpaceDraft("p19", s, gus);
    await repo.submitDraft("p19", gus);
    await expect(repo.publishDraft("p19", gus)).rejects.toThrow(PermissionError);
  });

  it("submitting is blocked while an image has no alt text", async () => {
    await repo.saveMedia(
      {
        id: "m-p02-up1",
        ownerId: "p02",
        kind: "image",
        status: "ready",
        originalKey: "k",
        renditions: [],
        confidentiality: "public",
        bytes: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      jo,
    );
    const s = (await repo.getSpace("p02", { asViewer: jo }))!;
    await repo.saveSpaceDraft(
      "p02",
      {
        ...s,
        blocks: [
          ...s.blocks,
          { id: "b-img", type: "media", mediaIds: ["m-p02-up1"], treatment: { id: "plain", props: {} } },
        ],
      },
      jo,
    );
    await expect(repo.submitDraft("p02", jo)).rejects.toThrow(PublishBlockedError);
  });

  it("members can't save media or work as someone else", async () => {
    await expect(
      repo.saveMedia(
        {
          id: "m-x",
          ownerId: "p01",
          kind: "image",
          status: "ready",
          originalKey: "k",
          renditions: [],
          alt: "x",
          confidentiality: "public",
          bytes: 1,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
        jo,
      ),
    ).rejects.toThrow(PermissionError);
    await expect(repo.saveWork({ ...seed.works[0] }, jo)).rejects.toThrow(PermissionError);
  });

  it("local changes survive a reload through the overlay, and junk in it is ignored", async () => {
    let saved:
      | Parameters<
          NonNullable<
            Parameters<typeof createJsonRepository>[1] extends infer O
              ? O extends { onChange?: infer C }
                ? C
                : never
              : never
          >
        >[0]
      | undefined;
    const data = () =>
      structuredClone({
        people: seed.people,
        spaces: seed.spaces,
        works: seed.works,
        media: seed.media,
        answerThemes: seed.answerThemes,
      });
    const r1 = createJsonRepository(data(), { onChange: (o) => (saved = o) });
    const s = (await r1.getSpace("p02", { asViewer: jo }))!;
    await r1.saveSpaceDraft("p02", { ...s, blocks: [{ id: "b1", type: "statement", text: "Back again." }] }, jo);
    const overlay = JSON.parse(JSON.stringify(saved));
    overlay.drafts.push({ personId: "p01", blocks: "<script>" });
    const r2 = createJsonRepository(data(), { overlay });
    expect((await r2.getDraft("p02", { asViewer: jo }))?.blocks[0]).toMatchObject({ text: "Back again." });
    expect(await r2.getDraft("p01", { asViewer: curator })).toBeNull();
  });
});

describe("bad stored data", () => {
  it("falls back to a safe empty draft instead of crashing", async () => {
    const data = structuredClone({
      people: seed.people,
      spaces: seed.spaces,
      works: seed.works,
      media: seed.media,
      answerThemes: seed.answerThemes,
    }) as { spaces: unknown[] } & Parameters<typeof createJsonRepository>[0];
    data.spaces[0] = {
      ...(data.spaces[0] as object),
      blocks: [{ id: "x", type: "iframe", src: "https://evil.example" }],
    };
    const original = console.error;
    console.error = () => {};
    const r = createJsonRepository(data);
    console.error = original;
    const s = await r.getSpace("p01", { asViewer: curator });
    expect(s?.blocks).toEqual([]);
    expect(s?.state).toBe("draft");
  });
});

describe("the new joiner and their own details", () => {
  const noor = { kind: "member", personId: "p25" } as const;

  it("a new joiner with no space is invisible to visitors and other members", async () => {
    expect((await repo.listPeople({ asViewer: anon })).some((p) => p.id === "p25")).toBe(false);
    expect((await repo.listPeople({ asViewer: member("p01") })).some((p) => p.id === "p25")).toBe(false);
    expect((await repo.listPeople({ asViewer: noor })).some((p) => p.id === "p25")).toBe(true);
  });

  it("an owner can change their own details, and nobody else's", async () => {
    const view = await repo.savePerson(
      "p25",
      { role: "Senior Service Designer", visibility: { photo: true, office: false, years: true } },
      noor,
    );
    expect(view.role).toBe("Senior Service Designer");
    await expect(repo.savePerson("p01", { role: "CEO" }, noor)).rejects.toBeInstanceOf(PermissionError);
  });

  it("an owner can't take someone else's photo", async () => {
    const theirs = seed.people.find((p) => p.id === "p01")!.photoMediaId!;
    await expect(repo.savePerson("p25", { photoMediaId: theirs }, noor)).rejects.toBeInstanceOf(PermissionError);
  });

  it("hidden details stay hidden from visitors once the panel is live", async () => {
    await repo.savePerson(
      "p02",
      { visibility: { photo: true, office: false, years: false } },
      { kind: "member", personId: "p02" },
    );
    const jo = await repo.getPersonBySlug("jo-park", { asViewer: anon });
    expect(jo?.office).toBeUndefined();
    expect(jo?.startYear).toBeUndefined();
  });

  it("an overlay can change people but never add them without an invite", () => {
    const r = createJsonRepository(
      structuredClone({
        people: seed.people,
        spaces: seed.spaces,
        works: seed.works,
        media: seed.media,
        answerThemes: seed.answerThemes,
      }),
      {
        overlay: {
          live: [],
          drafts: [],
          works: [],
          media: [],
          audit: [],
          people: [{ ...seed.people[0], id: "p99", slug: "intruder" }],
        },
      },
    );
    return expect(r.listPeople({ asViewer: curator }).then((ps) => ps.length)).resolves.toBe(25);
  });

  it("invites made in this browser survive a reload, with the people they created", async () => {
    const data = () =>
      structuredClone({
        people: seed.people,
        spaces: seed.spaces,
        works: seed.works,
        media: seed.media,
        answerThemes: seed.answerThemes,
      });
    let saved: unknown;
    const staff = { kind: "curator", personId: "p19" } as const;
    const r1 = createJsonRepository(data(), { onChange: (o) => (saved = JSON.parse(JSON.stringify(o))) });
    const inv = await r1.invitePerson(
      {
        email: "ada@example.com",
        displayName: "Ada Lindqvist",
        role: "Consultant",
        office: "Denver",
        startYear: 2024,
        capabilities: ["brand"],
      },
      staff,
    );
    const r2 = createJsonRepository(data(), { overlay: saved as never });
    expect(await r2.listInvites(staff)).toEqual([inv]);
    expect(await r2.getPersonBySlug("ada-lindqvist", { asViewer: curator })).toMatchObject({ office: "Denver" });
    await r2.cancelInvite(inv.id, staff);
    expect(await r2.getPersonBySlug("ada-lindqvist", { asViewer: curator })).toBeNull();
  });
});
