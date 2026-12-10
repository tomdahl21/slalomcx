import { describe, expect, it } from "vitest";
import { checkSeed } from "../../scripts/seed/checks";
import * as seed from "../../scripts/seed/source";

const set = () =>
  structuredClone({
    people: seed.people,
    spaces: seed.spaces,
    works: seed.works,
    media: seed.media,
    answerThemes: seed.answerThemes,
  });

describe("seed set", () => {
  it("is valid and covers every stress case", () => {
    expect(checkSeed(set())).toEqual([]);
  });

  it("catches a missing stress case", () => {
    const s = set();
    s.people = s.people.map((p) => ({ ...p, status: "current", endYear: undefined }));
    expect(checkSeed(s).some((e) => e.includes("alumni"))).toBe(true);
  });

  it("catches a published image with no alt text", () => {
    const s = set();
    const m = s.media.find((x) => x.kind === "image" && x.ownerId === "p13")!;
    delete m.alt;
    expect(checkSeed(s).some((e) => e.includes("alt text"))).toBe(true);
  });

  it("catches internal media inside a public block", () => {
    const s = set();
    const m = s.media.find((x) => x.ownerId === "p13")!;
    m.confidentiality = "internal";
    expect(checkSeed(s).some((e) => e.includes("internal media"))).toBe(true);
  });

  it("catches a video with speech and no captions", () => {
    const s = set();
    const v = s.media.find((x) => x.hasSpeech)!;
    delete v.captions;
    expect(checkSeed(s).some((e) => e.includes("captions"))).toBe(true);
  });
});
