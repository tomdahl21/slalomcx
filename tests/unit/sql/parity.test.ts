/**
 * Permission logic exists twice on purpose (ARCHITECTURE.md): pure functions for the interface and
 * the JSON repository, SQL for what the database enforces. These tests run every persona through
 * both and fail on any disagreement.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Actor, ViewerContext } from "@/lib/auth/viewer";
import { canTransition } from "@/lib/permissions";
import { createJsonRepository } from "@/lib/repo/memory";
import { rowToMedia, rowToWork, type MediaRow, type WorkRow } from "@/lib/repo/rows";
import { Space, SpaceState, type Block } from "@/lib/schema";
import { isAllowedUrl } from "@/lib/schema/allowlist";
import { PROMPT_IDS } from "@/content/prompts";
import { PALETTES, PALETTE_IDS, TYPE_PAIRING_IDS } from "@/lib/theme/palettes";
import { contrastRatio } from "@/lib/theme/contrast";
import { TREATMENT_IDS } from "@/lib/schema/block";
import * as seed from "../../../scripts/seed/source";
import { validSpace } from "../fixtures";
import { freshDb, sql, type Who } from "./db";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 60_000);

const repo = () =>
  createJsonRepository(
    structuredClone({
      people: seed.people,
      spaces: seed.spaces,
      works: seed.works,
      media: seed.media,
      answerThemes: seed.answerThemes,
    }),
  );

/** What each persona is in the app. Roles in the database come from claimed invites and grants. */
const viewerOf = (personId: string): ViewerContext =>
  personId === "p19"
    ? { kind: "curator", personId }
    : personId === "p11"
      ? { kind: "admin", personId }
      : { kind: "member", personId };

const personas: [string, ViewerContext, Who][] = [
  ["visitor", { kind: "anonymous" }, { kind: "anonymous" }],
  // Signed in with no invite: the app treats them as a visitor, and so must the database.
  ["account with no invite", { kind: "anonymous" }, "nobody"],
  ...seed.people.map((p): [string, ViewerContext, Who] => [p.id, viewerOf(p.id), viewerOf(p.id)]),
];

/** Timestamps come back as +00:00 from Postgres and Z from JSON. Same instant, so compare instants. */
const normalize = (s: Record<string, unknown> | null) =>
  s && {
    ...s,
    updatedAt: new Date(s.updatedAt as string).toISOString(),
    ...(s.publishedAt ? { publishedAt: new Date(s.publishedAt as string).toISOString() } : {}),
  };

describe.each(personas)("%s sees the same thing from both", (_label, viewer, who) => {
  it("people", async () => {
    const json = await repo().listPeople({ asViewer: viewer });
    const rows = await sql<{ p: unknown }>(db, who, "select public.list_people() as p");
    expect(rows.map((r) => r.p)).toEqual([...json].sort((a, b) => a.id.localeCompare(b.id)));
  });

  it("spaces", async () => {
    const r = repo();
    for (const p of seed.people) {
      const json = await r.getSpace(p.id, { asViewer: viewer });
      const [row] = await sql<{ s: Record<string, unknown> | null }>(db, who, "select public.get_space($1) as s", [
        p.id,
      ]);
      expect(normalize(row.s), `${p.id}`).toEqual(normalize(json as unknown as Record<string, unknown>));
    }
  });

  it("works", async () => {
    const r = repo();
    const rows = await sql<WorkRow>(db, who, "select * from public.works order by id");
    const json = (await Promise.all(seed.people.map((p) => r.listWorks(p.id, { asViewer: viewer })))).flat();
    expect(rows.map(rowToWork)).toEqual(json.sort((a, b) => a.id.localeCompare(b.id)));
  });

  it("media", async () => {
    const rows = await sql<MediaRow>(db, who, "select * from public.media order by id");
    const json = await repo().getMedia(
      seed.media.map((m) => m.id),
      { asViewer: viewer },
    );
    expect(rows.map(rowToMedia).map((m) => m.id)).toEqual(json.map((m) => m.id).sort());
    expect(rows.map(rowToMedia)).toEqual(json.sort((a, b) => a.id.localeCompare(b.id)));
  });
});

describe("state changes", () => {
  const states = SpaceState.options;
  it.each([
    ["p02", "p02"],
    ["p02", "p03"],
    ["p19", "p19"],
    ["p19", "p03"],
    ["p11", "p11"],
    ["p11", "p03"],
  ])("canTransition and can_transition agree for %s acting on %s's panel", async (actorId, owner) => {
    const actor = viewerOf(actorId) as Actor;
    for (const from of states) {
      for (const to of states) {
        const [row] = await sql<{ ok: boolean }>(db, actor, "select public.can_transition($1, $2, $3) as ok", [
          owner,
          from,
          to,
        ]);
        expect(row.ok, `${from} -> ${to}`).toBe(canTransition(actor, owner, from, to));
      }
    }
  });

  it("nobody without an invite can change any state", async () => {
    for (const from of states)
      for (const to of states) {
        const [row] = await sql<{ ok: boolean }>(db, "nobody", "select public.can_transition('p02', $1, $2) as ok", [
          from,
          to,
        ]);
        expect(row.ok).toBe(false);
      }
  });
});

describe("validation lists match the app", () => {
  it("palettes and their backgrounds", async () => {
    for (const id of PALETTE_IDS) {
      const [row] = await db.query<{ bg: string }>("select public.palette_bg($1) as bg", [id]).then((r) => r.rows);
      expect(row.bg).toBe(PALETTES[id].bg);
    }
  });

  it("contrast ratios", async () => {
    const colors = ["#000000", "#FFFFFF", "#0C62FB", "#FFE14D", "#7A2E8C", "#B42318", "#808080", "#123456"];
    for (const a of colors)
      for (const b of colors) {
        const [row] = (await db.query<{ r: number }>("select public.contrast_ratio($1, $2) as r", [a, b])).rows;
        expect(row.r).toBeCloseTo(contrastRatio(a, b), 6);
      }
  });

  it("allowed links", async () => {
    const urls = [
      "https://www.linkedin.com/in/someone",
      "https://linkedin.com",
      "http://linkedin.com",
      "https://evil.com/linkedin.com",
      "https://linkedin.com.evil.com",
      "https://user:pw@github.com",
      "https://github.com:443/x",
      "https://notgithub.com",
      "javascript:alert(1)",
      "https://medium.com/@someone",
      "https://slalom.com?x=1",
      "",
    ];
    for (const u of urls) {
      const [row] = (await db.query<{ ok: boolean }>("select public.is_allowed_url($1) as ok", [u])).rows;
      expect(row.ok, u).toBe(isAllowedUrl(u));
    }
  });

  /** A theme or block the app accepts, the database accepts. And the other way round. */
  const docs: [string, (s: Space) => unknown][] = [
    ["valid", (s) => s],
    ["failing accent", (s) => ({ ...s, theme: { ...s.theme, accent: "#FFEE00" } })],
    ["passing accent", (s) => ({ ...s, theme: { ...s.theme, accent: "#0B4FD1" } })],
    ["unknown block", (s) => ({ ...s, blocks: [{ id: "x", type: "iframe", src: "https://evil.example" }] })],
    ["html in a field", (s) => ({ ...s, blocks: [{ id: "x", type: "statement", text: "hi", html: "<b>" }] })],
    ["empty statement", (s) => ({ ...s, blocks: [{ id: "x", type: "statement", text: "   " }] })],
    ["long statement", (s) => ({ ...s, blocks: [{ id: "x", type: "statement", text: "a".repeat(141) }] })],
    [
      "bad link",
      (s) => ({ ...s, blocks: [{ id: "x", type: "elsewhere", links: [{ label: "x", url: "http://x.com" }] }] }),
    ],
    ["two chips", (s) => ({ ...s, blocks: [{ id: "x", type: "askMe", chips: ["a", "b"] }] })],
    ["repeated ids", (s) => ({ ...s, blocks: [s.blocks[0], s.blocks[0]] })],
    ["free with no positions", (s) => ({ ...s, placement: "free" })],
    [
      "off the grid",
      (s) => ({
        ...s,
        placement: "free",
        blocks: [{ id: "x", type: "statement", text: "a", pos: { col: 10, row: 0, w: 4, h: 1 } }],
      }),
    ],
    [
      "lens with one",
      (s) => ({ ...s, blocks: [{ id: "x", type: "media", mediaIds: ["m-a"], treatment: { id: "lens", props: {} } }] }),
    ],
    [
      "unknown prompt",
      (s) => ({ ...s, blocks: [{ id: "x", type: "whyHere", promptId: "nope", text: "a", answerThemeIds: [] }] }),
    ],
    [
      "41 blocks",
      (s) => ({ ...s, blocks: Array.from({ length: 41 }, (_, i) => ({ id: `b${i}`, type: "statement", text: "a" })) }),
    ],
    ["photo background with no image", (s) => ({ ...s, theme: { ...s.theme, background: { mode: "photo" } } })],
    ["extra theme field", (s) => ({ ...s, theme: { ...s.theme, css: "body{}" } })],
    [
      "unknown treatment",
      (s) => ({ ...s, blocks: [{ id: "x", type: "media", mediaIds: ["m-a"], treatment: { id: "nope", props: {} } }] }),
    ],
  ];
  it.each(docs)("%s", async (_label, make) => {
    const doc = make(validSpace()) as Space;
    const [row] = (
      await db.query<{ p: string[] }>("select public.space_doc_problems($1, $2, $3, $4) as p", [
        doc.version,
        JSON.stringify(doc.theme),
        doc.placement,
        JSON.stringify(doc.blocks),
      ])
    ).rows;
    expect(row.p.length === 0, row.p.join("; ")).toBe(Space.safeParse(doc).success);
  });

  it("every seed space is valid in both", async () => {
    for (const s of seed.spaces) {
      const [row] = (
        await db.query<{ p: string[] }>("select public.space_doc_problems($1, $2, $3, $4) as p", [
          s.version,
          JSON.stringify(s.theme),
          s.placement,
          JSON.stringify(s.blocks),
        ])
      ).rows;
      expect(row.p, s.personId).toEqual([]);
    }
  });

  it("prompts, type pairings and treatments", async () => {
    const accepts = async (block: Block, theme = validSpace().theme) => {
      const [row] = (
        await db.query<{ p: string[] }>("select public.space_doc_problems(1, $1, 'stack', $2) as p", [
          JSON.stringify(theme),
          JSON.stringify([block]),
        ])
      ).rows;
      return row.p.length === 0;
    };
    for (const promptId of PROMPT_IDS)
      expect(await accepts({ id: "x", type: "whyHere", promptId, text: "a", answerThemeIds: [] }), promptId).toBe(true);
    for (const typePairing of TYPE_PAIRING_IDS)
      expect(await accepts({ id: "x", type: "statement", text: "a" }, { ...validSpace().theme, typePairing })).toBe(
        true,
      );
    for (const id of TREATMENT_IDS)
      expect(
        await accepts({ id: "x", type: "media", mediaIds: ["a", "b"], treatment: { id, props: {} } } as Block),
        id,
      ).toBe(true);
  });
});
