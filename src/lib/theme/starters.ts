import type { Theme } from "@/lib/schema/theme";

/** The four starter themes from DESIGN.md. A bare panel on any of these should already look designed. */
export const STARTER_THEMES = {
  editorial: {
    palette: "paper",
    typePairing: "avenir-lora",
    background: { mode: "flat" },
    motion: "drift",
    cursor: "default",
  },
  gallery: {
    palette: "ink",
    typePairing: "avenir-solo",
    background: { mode: "flat" },
    motion: "still",
    cursor: "default",
  },
  scrapbook: {
    palette: "clay",
    typePairing: "lora-avenir",
    background: { mode: "grain" },
    motion: "magnetic",
    cursor: "default",
  },
  quiet: {
    palette: "chalk",
    typePairing: "lora-solo",
    background: { mode: "flat" },
    motion: "still",
    cursor: "default",
  },
} as const satisfies Record<string, Theme>;

export type StarterId = keyof typeof STARTER_THEMES;
