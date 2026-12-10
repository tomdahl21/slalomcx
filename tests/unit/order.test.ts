import { describe, expect, it } from "vitest";
import { dailyOrder } from "@/lib/order";

const items = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}` }));

describe("dailyOrder", () => {
  it("is stable within a day", () => {
    expect(dailyOrder(items, "2026-12-09")).toEqual(dailyOrder(items, "2026-12-09"));
  });
  it("changes between days", () => {
    expect(dailyOrder(items, "2026-12-09")).not.toEqual(dailyOrder(items, "2026-12-10"));
  });
  it("keeps everyone", () => {
    expect(new Set(dailyOrder(items, "2026-12-09").map((i) => i.id)).size).toBe(24);
  });
  it("puts pinned panels first", () => {
    expect(dailyOrder(items, "2026-12-09", ["p7"])[0].id).toBe("p7");
  });
});
