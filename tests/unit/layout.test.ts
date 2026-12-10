import { describe, expect, it } from "vitest";
import { clampPos, findSpot, moveTo, placeNew, toFree, toStack } from "@/lib/layout";
import { Space, type Block } from "@/lib/schema";
import { spaces } from "../../scripts/seed/source";

const st = (id: string): Block => ({ id, type: "statement", text: id });

describe("free placement layout", () => {
  it("finds the first free spot in reading order", () => {
    expect(findSpot([], 4, 2)).toEqual({ col: 0, row: 0, w: 4, h: 2 });
    expect(findSpot([{ col: 0, row: 0, w: 4, h: 2 }], 4, 2)).toEqual({ col: 4, row: 0, w: 4, h: 2 });
    expect(findSpot([{ col: 0, row: 0, w: 12, h: 24 }], 1, 1)).toBeNull();
  });

  it("stack to free and back keeps the order and stays valid", () => {
    for (const s of spaces.filter((x) => x.placement === "stack")) {
      const free = toFree(s.blocks);
      if (!free) continue; // too much to fit on one grid; the UI says so
      expect(Space.safeParse({ ...s, placement: "free", blocks: free }).success).toBe(true);
      expect(toStack(free).map((b) => b.id)).toEqual(s.blocks.map((b) => b.id));
    }
  });

  it("says when blocks won't fit", () => {
    expect(toFree(Array.from({ length: 40 }, (_, i) => st(`b${i}`)))).toBeNull();
  });

  it("new blocks never overlap", () => {
    const placed: Block[] = [];
    for (let i = 0; i < 10; i++) {
      const b = st(`b${i}`);
      const pos = placeNew(placed, b)!;
      for (const o of placed) {
        const a = o.pos!;
        const hit =
          a.col < pos.col + pos.w && pos.col < a.col + a.w && a.row < pos.row + pos.h && pos.row < a.row + a.h;
        expect(hit).toBe(false);
      }
      placed.push({ ...b, pos });
    }
  });

  it("clamps positions onto the grid", () => {
    expect(clampPos({ col: 11, row: 23, w: 4, h: 3 })).toEqual({ col: 8, row: 21, w: 4, h: 3 });
    expect(clampPos({ col: -2, row: -1, w: 20, h: 0 })).toEqual({ col: 0, row: 0, w: 12, h: 1 });
  });

  it("moves an item to an index", () => {
    expect(moveTo(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveTo(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
  });
});
