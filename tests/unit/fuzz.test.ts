import { describe, expect, it } from "vitest";
import { Block, Media, Person, Space, Theme, Work } from "@/lib/schema";
import { validSpace } from "./fixtures";

/** Malformed values should be rejected, never thrown on. A throw here would crash a save or a read. */
const junk: unknown[] = [
  null,
  undefined,
  0,
  -1,
  1.5,
  "",
  "x",
  "#zzzzzz",
  true,
  [],
  {},
  [null],
  [{}],
  { type: "statement" },
  { id: 1 },
  NaN,
];

function mutations(base: Record<string, unknown>): unknown[] {
  const out: unknown[] = [];
  for (const key of Object.keys(base)) for (const j of junk) out.push({ ...base, [key]: j });
  return out;
}

describe("schemas never throw on malformed input", () => {
  const space = validSpace() as unknown as Record<string, unknown>;
  const cases: [string, { safeParse: (x: unknown) => unknown }, unknown[]][] = [
    [
      "Space",
      Space,
      [
        ...junk,
        ...mutations(space),
        { ...space, blocks: junk },
        { ...space, theme: { ...(space.theme as object), accent: "red" } },
      ],
    ],
    ["Theme", Theme, [...junk, ...mutations(space.theme as Record<string, unknown>)]],
    [
      "Block",
      Block,
      [
        ...junk,
        ...mutations({ id: "b1", type: "media", mediaIds: ["m1", "m2"], treatment: { id: "lens", props: {} } }),
      ],
    ],
    [
      "Person",
      Person,
      [
        ...junk,
        ...mutations({
          id: "p1",
          slug: "a",
          status: "alumni",
          displayName: "A",
          role: "R",
          office: "O",
          startYear: 2010,
          endYear: 2012,
          capabilities: ["research"],
          visibility: { photo: true, office: true, years: true },
        }),
      ],
    ],
    [
      "Work",
      Work,
      [
        ...junk,
        ...mutations({
          id: "w1",
          ownerId: "p1",
          title: "T",
          year: 2024,
          role: "R",
          outcome: "O",
          whyProud: "W",
          mediaIds: [],
          confidentiality: "anonymized",
          collaborators: ["p1"],
        }),
      ],
    ],
    [
      "Media",
      Media,
      [
        ...junk,
        ...mutations({
          id: "m1",
          ownerId: "p1",
          kind: "image",
          status: "failed",
          originalKey: "k",
          renditions: [],
          confidentiality: "public",
          bytes: 1,
          createdAt: "2026-01-01T00:00:00Z",
        }),
      ],
    ],
  ];
  for (const [name, schema, inputs] of cases) {
    it(name, () => {
      for (const input of inputs) expect(() => schema.safeParse(input)).not.toThrow();
    });
  }
});
