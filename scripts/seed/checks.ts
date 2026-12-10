/**
 * Validates the seed set and checks it still covers every stress case in docs/ARCHITECTURE.md.
 * Used by `npm run seed` and by tests/unit/seed.test.ts.
 */
import { CAPABILITY_IDS } from "../../src/content/capabilities";
import { AnswerTheme, Media, Person, publishIssues, Space, Work } from "../../src/lib/schema";
import { mediaIdsOf } from "../../src/lib/schema/space";

export type SeedSet = {
  people: unknown[];
  spaces: unknown[];
  works: unknown[];
  media: unknown[];
  answerThemes: unknown[];
};

export function checkSeed(raw: SeedSet): string[] {
  const errors: string[] = [];
  const parse = <T>(
    schema: {
      safeParse: (
        x: unknown,
      ) =>
        { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
    },
    x: unknown,
    label: string,
  ): T | null => {
    const r = schema.safeParse(x);
    if (r.success) return r.data;
    for (const i of r.error.issues) errors.push(`${label}: ${i.path.join(".")} ${i.message}`);
    return null;
  };

  const people = raw.people.map((p, i) => parse<Person>(Person, p, `person[${i}]`)).filter((x): x is Person => !!x);
  const works = raw.works.map((w, i) => parse<Work>(Work, w, `work[${i}]`)).filter((x): x is Work => !!x);
  const media = raw.media.map((m, i) => parse<Media>(Media, m, `media[${i}]`)).filter((x): x is Media => !!x);
  const spaces = raw.spaces.map((s, i) => parse<Space>(Space, s, `space[${i}]`)).filter((x): x is Space => !!x);
  const themes = raw.answerThemes
    .map((t, i) => parse<AnswerTheme>(AnswerTheme, t, `answerTheme[${i}]`))
    .filter((x): x is AnswerTheme => !!x);
  if (errors.length) return errors;

  const ids = new Set(people.map((p) => p.id));
  const mediaIds = new Set(media.map((m) => m.id));
  const workIds = new Set(works.map((w) => w.id));
  const themeIds = new Set(themes.map((t) => t.id));
  const fail = (cond: boolean, msg: string) => void (cond || errors.push(msg));

  // Uniqueness and references
  fail(ids.size === people.length, "person ids repeat");
  fail(new Set(people.map((p) => p.slug)).size === people.length, "slugs repeat");
  fail(mediaIds.size === media.length, "media ids repeat");
  fail(workIds.size === works.length, "work ids repeat");
  for (const p of people) {
    if (p.photoMediaId) fail(mediaIds.has(p.photoMediaId), `${p.id} photo ${p.photoMediaId} missing`);
  }
  for (const m of media) fail(ids.has(m.ownerId), `media ${m.id} owner missing`);
  for (const w of works) {
    fail(ids.has(w.ownerId), `work ${w.id} owner missing`);
    for (const c of w.collaborators) fail(ids.has(c), `work ${w.id} collaborator ${c} missing`);
    for (const m of w.mediaIds) fail(mediaIds.has(m), `work ${w.id} media ${m} missing`);
  }
  fail(new Set(spaces.map((s) => s.personId)).size === spaces.length, "two spaces for one person");
  for (const s of spaces) {
    fail(ids.has(s.personId), `space for missing person ${s.personId}`);
    if (s.theme.background.mediaId)
      fail(mediaIds.has(s.theme.background.mediaId), `${s.personId} background media missing`);
    for (const blk of s.blocks) {
      for (const m of mediaIdsOf(blk)) fail(mediaIds.has(m), `${s.personId} block ${blk.id} media ${m} missing`);
      if (blk.type === "work") fail(workIds.has(blk.workId), `${s.personId} block ${blk.id} work missing`);
      if (blk.type === "colleagueNote")
        fail(
          ids.has(blk.fromPersonId) && blk.fromPersonId !== s.personId,
          `${s.personId} note from ${blk.fromPersonId} is invalid`,
        );
      if (blk.type === "whyHere")
        for (const t of blk.answerThemeIds) fail(themeIds.has(t), `${s.personId} answer theme ${t} missing`);
    }
    if (s.state === "published" || s.state === "in_review") {
      for (const i of publishIssues(
        s,
        works.filter((w) => w.ownerId === s.personId),
        media,
      )) {
        errors.push(`${s.personId} can't be ${s.state}: ${i.message} (${i.blockId ?? ""} ${i.mediaId ?? ""})`);
      }
    }
  }
  // Everyone has a space except one new joiner, who exercises the first-time path.
  const noSpace = people.filter((p) => !spaces.some((s) => s.personId === p.id));
  fail(noSpace.length === 1, `need exactly one new joiner with no space yet, found ${noSpace.length}`);

  // Stress cases
  const alumni = people.filter((p) => p.status === "alumni");
  fail(people.length === 25, `expected 25 people, found ${people.length}`);
  fail(alumni.length >= 3, "need 3 alumni");
  fail(new Set(alumni.map((a) => `${a.startYear}-${a.endYear}`)).size === alumni.length, "alumni need different eras");
  fail(new Set(people.map((p) => p.office)).size >= 6, "need 6 offices");
  fail(
    CAPABILITY_IDS.every((c) => people.some((p) => p.capabilities.includes(c))),
    "every capability needs at least one person",
  );
  fail(
    people.some((p) => p.capabilities.length >= 3),
    "need someone with 3 or more capabilities",
  );
  // Latin, Latin Extended and Vietnamese diacritics don't count. Chinese, Greek and so on do.
  fail(
    people.filter((p) => /[^\p{Script=Latin}\p{Script=Common}\p{Mark}]/u.test(p.displayName)).length >= 2,
    "need 2 names with non-Latin characters",
  );
  fail(
    people.some((p) => p.displayName.length >= 30),
    "need a long name",
  );
  fail(
    people.some((p) => p.displayName.length <= 8),
    "need a short name",
  );
  fail(
    people.some((p) => p.role.length >= 60),
    "need a long role title",
  );
  fail(
    people.some((p) => !p.photoMediaId),
    "need people with no photo",
  );
  for (const c of ["public", "anonymized", "internal"] as const)
    fail(
      works.some((w) => w.confidentiality === c),
      `need a ${c} work`,
    );
  const workCount = (id: string) => works.filter((w) => w.ownerId === id).length;
  fail(
    people.some((p) => workCount(p.id) === 6),
    "need one person with 6 works",
  );
  fail(
    people.some((p) => workCount(p.id) === 0),
    "need one person with no works",
  );

  // Collaboration graph: one large connected group plus a few isolated people
  const adj = new Map<string, Set<string>>(people.map((p) => [p.id, new Set()]));
  for (const w of works)
    for (const c of w.collaborators) {
      adj.get(w.ownerId)!.add(c);
      adj.get(c)!.add(w.ownerId);
    }
  const isolated = people.filter((p) => adj.get(p.id)!.size === 0);
  fail(isolated.length >= 2 && isolated.length <= 5, `want a few isolated people, found ${isolated.length}`);
  const start = people.find((p) => adj.get(p.id)!.size > 0);
  const seen = new Set<string>();
  const stack = start ? [start.id] : [];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const nId of adj.get(id)!) stack.push(nId);
  }
  fail(
    seen.size === people.length - isolated.length,
    `collaboration graph splits: ${seen.size} connected, ${people.length - isolated.length} with collaborators`,
  );

  // The six stress spaces
  const byPerson = new Map(spaces.map((s) => [s.personId, s]));
  const has = (pred: (s: Space) => boolean, what: string) => fail(spaces.some(pred), `need a ${what} space`);
  has((s) => s.blocks.length === 1, "very sparse");
  has((s) => s.blocks.length >= 15, "very dense");
  has(
    (s) => s.theme.background.mode === "photo" && ["ink", "plum", "ember", "harbor"].includes(s.theme.palette),
    "dark photographic",
  );
  has(
    (s) =>
      s.blocks.filter((x) => x.type === "object").length >= 1 &&
      s.blocks.some((x) => x.type === "media" && x.mediaIds.length >= 4),
    "illustrated",
  );
  has(
    (s) =>
      s.blocks.length >= 4 &&
      s.blocks.every((x) => ["statement", "whyHere", "currently", "askMe", "elsewhere", "work"].includes(x.type)) &&
      s.blocks.every((x) => x.type !== "work" || works.find((w) => w.id === x.workId)?.mediaIds.length === 0),
    "type-only",
  );
  has((s) => s.placement === "free" && s.blocks.length >= 6, "free-placement scrapbook");
  fail(
    spaces.some((s) => s.state === "draft") && spaces.some((s) => s.state === "in_review"),
    "need a draft and an in-review space",
  );
  void byPerson;

  return errors;
}
