import { describe, expect, it } from "vitest";
import { Block, migrateSpace, MigrationError, Person, Space, Theme, Work } from "@/lib/schema";
import { validSpace } from "./fixtures";

const reject = (schema: { safeParse: (x: unknown) => { success: boolean } }, x: unknown) =>
  expect(schema.safeParse(x).success).toBe(false);

describe("Space layout", () => {
  it("accepts a valid space", () => {
    expect(Space.safeParse(validSpace()).success).toBe(true);
  });

  it("rejects an unknown block type", () => {
    reject(Space, { ...validSpace(), blocks: [{ id: "b1", type: "html", html: "<script>alert(1)</script>" }] });
  });

  it("rejects extra keys on a block, so nobody can smuggle markup in", () => {
    reject(Space, { ...validSpace(), blocks: [{ id: "b1", type: "statement", text: "Hi", html: "<b>hi</b>" }] });
  });

  it("rejects repeated block ids", () => {
    const s = validSpace();
    reject(Space, { ...s, blocks: [s.blocks[0], { ...s.blocks[1], id: "b1" }] });
  });

  it("rejects free placement without positions", () => {
    reject(Space, { ...validSpace(), placement: "free" });
  });

  it("accepts free placement with positions, including overlaps", () => {
    const s = validSpace();
    const blocks = s.blocks.map((b, i) => ({ ...b, pos: { col: i, row: 0, w: 6, h: 2, z: i } }));
    expect(Space.safeParse({ ...s, placement: "free", blocks }).success).toBe(true);
  });

  it("rejects a position that runs off the grid", () => {
    reject(Space, {
      ...validSpace(),
      blocks: [{ id: "b1", type: "statement", text: "Hi", pos: { col: 10, row: 0, w: 4, h: 1 } }],
    });
  });

  it("rejects a missing or wrong version", () => {
    const { version: _v, ...rest } = validSpace();
    void _v;
    reject(Space, rest);
    reject(Space, { ...validSpace(), version: 2 });
  });

  it("rejects too many blocks", () => {
    const blocks = Array.from({ length: 41 }, (_, i) => ({ id: `b${i}`, type: "statement", text: "x" }));
    reject(Space, { ...validSpace(), blocks });
  });

  it("rejects more than 40 media items on a panel", () => {
    const blocks = [
      {
        id: "b1",
        type: "media",
        mediaIds: Array.from({ length: 21 }, (_, i) => `m${i}`),
        treatment: { id: "pile", props: {} },
      },
      {
        id: "b2",
        type: "media",
        mediaIds: Array.from({ length: 20 }, (_, i) => `n${i}`),
        treatment: { id: "pile", props: {} },
      },
    ];
    reject(Space, { ...validSpace(), blocks });
  });

  it("rejects a published space with no publish time", () => {
    reject(Space, { ...validSpace(), state: "published" });
  });
});

describe("Blocks", () => {
  it("caps statements at 140 characters", () => {
    reject(Block, { id: "b1", type: "statement", text: "x".repeat(141) });
  });

  it("rejects an empty statement", () => {
    reject(Block, { id: "b1", type: "statement", text: "   " });
  });

  it("needs 3 to 6 ask-me chips", () => {
    reject(Block, { id: "b1", type: "askMe", chips: ["a", "b"] });
    reject(Block, { id: "b1", type: "askMe", chips: ["a", "b", "c", "d", "e", "f", "g"] });
  });

  it("needs exactly two images for Lens", () => {
    reject(Block, { id: "b1", type: "media", mediaIds: ["m1"], treatment: { id: "lens", props: {} } });
  });

  it("rejects an unknown treatment", () => {
    reject(Block, { id: "b1", type: "media", mediaIds: ["m1"], treatment: { id: "marquee", props: {} } });
  });

  it("only allows https links on the allowed list", () => {
    const link = (url: string) => ({ id: "b1", type: "elsewhere", links: [{ label: "x", url }] });
    expect(Block.safeParse(link("https://www.linkedin.com/in/someone")).success).toBe(true);
    reject(Block, link("http://linkedin.com/in/someone"));
    reject(Block, link("javascript:alert(1)"));
    reject(Block, link("https://evil.example/linkedin.com"));
    reject(Block, link("https://linkedin.com.evil.example/"));
    reject(Block, link("https://user:pass@github.com/"));
  });

  it("rejects bad ids", () => {
    reject(Block, { id: "B 1", type: "statement", text: "Hi" });
  });
});

describe("Theme", () => {
  const theme = validSpace().theme;
  it("rejects an accent that fails AA on the palette background", () => {
    reject(Theme, { ...theme, accent: "#F2B544" }); // yellow on paper
  });
  it("accepts an accent that passes", () => {
    expect(Theme.safeParse({ ...theme, accent: "#0C62FB" }).success).toBe(true);
  });
  it("rejects a non-hex accent", () => {
    reject(Theme, { ...theme, accent: "red" });
  });
  it("needs an image for a photo background", () => {
    reject(Theme, { ...theme, background: { mode: "photo" } });
  });
  it("rejects an unknown palette", () => {
    reject(Theme, { ...theme, palette: "neon" });
  });
});

describe("Person and Work", () => {
  const person = {
    id: "p1",
    slug: "a-b",
    status: "current",
    displayName: "A B",
    role: "Designer",
    office: "Denver",
    startYear: 2020,
    capabilities: ["research"],
    visibility: { photo: true, office: true, years: true },
  };
  it("accepts a valid person", () => expect(Person.safeParse(person).success).toBe(true));
  it("needs an end year for alumni", () => reject(Person, { ...person, status: "alumni" }));
  it("rejects an end year before the start", () => reject(Person, { ...person, status: "alumni", endYear: 2019 }));
  it("rejects unknown capabilities", () => reject(Person, { ...person, capabilities: ["vibes"] }));

  const work = {
    id: "w1",
    ownerId: "p1",
    title: "T",
    year: 2024,
    role: "R",
    outcome: "O",
    whyProud: "W",
    mediaIds: [],
    confidentiality: "public",
    collaborators: [],
  };
  it("needs a client label when anonymized", () => reject(Work, { ...work, confidentiality: "anonymized" }));
  it("caps media at 12 per work", () =>
    reject(Work, { ...work, mediaIds: Array.from({ length: 13 }, (_, i) => `m${i}`) }));
});

describe("migrations", () => {
  it("passes a current space through", () => {
    expect(migrateSpace(validSpace()).personId).toBe("p99");
  });
  it("refuses a space from the future", () => {
    expect(() => migrateSpace({ ...validSpace(), version: 99 })).toThrow(MigrationError);
  });
  it("refuses a space with no version", () => {
    const { version: _v, ...rest } = validSpace();
    void _v;
    expect(() => migrateSpace(rest)).toThrow(MigrationError);
  });
});
