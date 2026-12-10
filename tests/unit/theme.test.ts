import { describe, expect, it } from "vitest";
import { Theme } from "@/lib/schema";
import { contrastRatio, meetsAA } from "@/lib/theme/contrast";
import { PALETTES } from "@/lib/theme/palettes";
import { STARTER_THEMES } from "@/lib/theme/starters";
import { spaceTokens } from "@/lib/theme/tokens";

describe("contrast", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#767676", "#FFFFFF")).toBeCloseTo(4.54, 2);
  });
  it("is symmetric", () => {
    expect(contrastRatio("#0C62FB", "#F6F5F2")).toBeCloseTo(contrastRatio("#F6F5F2", "#0C62FB"), 10);
  });
});

describe("palettes", () => {
  it("has 12", () => expect(Object.keys(PALETTES)).toHaveLength(12));
  for (const [id, p] of Object.entries(PALETTES)) {
    it(`${id}: text and accent pass AA`, () => {
      expect(meetsAA(p.fg, p.bg)).toBe(true);
      expect(meetsAA(p.accent, p.bg)).toBe(true);
    });
  }
});

describe("starter themes", () => {
  for (const [id, t] of Object.entries(STARTER_THEMES)) {
    it(`${id} is a valid theme`, () => expect(Theme.safeParse(t).success).toBe(true));
  }
  it("produces space-scoped tokens only", () => {
    const tokens = spaceTokens(STARTER_THEMES.editorial);
    expect(Object.keys(tokens).every((k) => k.startsWith("--space-"))).toBe(true);
    expect(tokens["--space-bg"]).toBe(PALETTES.paper.bg);
  });
});
