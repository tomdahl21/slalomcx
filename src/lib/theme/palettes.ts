/**
 * The 12 curated palettes. Every fg and accent passes AA against bg (tests/unit/theme.test.ts proves it).
 * Starting values. A designer should tune these in Phase 1 against real panels.
 */
export const PALETTES = {
  paper: { label: "Paper", bg: "#F6F5F2", fg: "#0B0B0C", accent: "#0C62FB" },
  ink: { label: "Ink", bg: "#0B0B0C", fg: "#F1EFEA", accent: "#7FA8FF" },
  chalk: { label: "Chalk", bg: "#FFFFFF", fg: "#1D1D1F", accent: "#B42318" },
  harbor: { label: "Harbor", bg: "#0F2A3D", fg: "#E8F1F6", accent: "#F2B544" },
  moss: { label: "Moss", bg: "#E9EDE3", fg: "#1F2A1C", accent: "#3D6B2A" },
  clay: { label: "Clay", bg: "#F3E6DA", fg: "#2B1A12", accent: "#A43F16" },
  plum: { label: "Plum", bg: "#2A1730", fg: "#F4E9F6", accent: "#E7A6FF" },
  signal: { label: "Signal", bg: "#FFE14D", fg: "#111111", accent: "#1F3DB8" },
  fog: { label: "Fog", bg: "#DDE1E6", fg: "#16191D", accent: "#7A2E8C" },
  ember: { label: "Ember", bg: "#1E1310", fg: "#F7E8DF", accent: "#FF8A5B" },
  lagoon: { label: "Lagoon", bg: "#D7F0EC", fg: "#0E2A27", accent: "#0B6B5E" },
  newsprint: { label: "Newsprint", bg: "#ECE8DF", fg: "#222222", accent: "#C01C28" },
} as const;

export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as [PaletteId, ...PaletteId[]];

/** Six type pairings. Display and body stacks for the space, never the frame. */
export const TYPE_PAIRINGS = {
  "avenir-lora": { label: "Avenir and Lora", display: "var(--font-ui)", body: "var(--font-accent)" },
  "lora-avenir": { label: "Lora and Avenir", display: "var(--font-accent)", body: "var(--font-ui)" },
  "avenir-solo": { label: "Avenir only", display: "var(--font-ui)", body: "var(--font-ui)" },
  "lora-solo": { label: "Lora only", display: "var(--font-accent)", body: "var(--font-accent)" },
  "mono-avenir": {
    label: "Mono and Avenir",
    display: "ui-monospace, 'SF Mono', Menlo, monospace",
    body: "var(--font-ui)",
  },
  "avenir-mono": {
    label: "Avenir and mono",
    display: "var(--font-ui)",
    body: "ui-monospace, 'SF Mono', Menlo, monospace",
  },
} as const;

export type TypePairingId = keyof typeof TYPE_PAIRINGS;
export const TYPE_PAIRING_IDS = Object.keys(TYPE_PAIRINGS) as [TypePairingId, ...TypePairingId[]];
