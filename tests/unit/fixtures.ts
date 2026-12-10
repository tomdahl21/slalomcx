import type { Space } from "@/lib/schema";

export const validSpace = (): Space => ({
  personId: "p99",
  version: 1,
  state: "draft",
  theme: {
    palette: "paper",
    typePairing: "avenir-lora",
    background: { mode: "flat" },
    motion: "still",
    cursor: "default",
  },
  placement: "stack",
  blocks: [
    { id: "b1", type: "statement", text: "Cardboard first." },
    { id: "b2", type: "askMe", chips: ["Research", "Forms", "Coffee"] },
  ],
  updatedAt: "2026-12-01T00:00:00.000Z",
});
