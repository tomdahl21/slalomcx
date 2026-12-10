/**
 * Practice language. PLACEHOLDER until practice leaders confirm it (PRD open question 8).
 * Don't add claims about the practice (headcount, awards, results) here or anywhere else
 * without a named person on the practice team confirming them.
 */
export const CAPABILITIES = [
  { id: "research", label: "Research" },
  { id: "service-design", label: "Service design" },
  { id: "product-design", label: "Product design" },
  { id: "content-design", label: "Content design" },
  { id: "brand", label: "Brand" },
  { id: "cx-strategy", label: "CX strategy" },
  { id: "accessibility", label: "Accessibility" },
  { id: "design-systems", label: "Design systems" },
  { id: "prototyping", label: "Prototyping" },
  { id: "design-ops", label: "Design ops" },
] as const;

export type CapabilityId = (typeof CAPABILITIES)[number]["id"];

export const CAPABILITY_IDS = CAPABILITIES.map((c) => c.id) as [CapabilityId, ...CapabilityId[]];

export function capabilityLabel(id: CapabilityId): string {
  return CAPABILITIES.find((c) => c.id === id)?.label ?? id;
}

/** Offices in scope. Central region first (PRD open question 9). PLACEHOLDER list. */
export const OFFICES = ["Chicago", "Minneapolis", "Dallas", "Denver", "Kansas City", "St. Louis"] as const;

/**
 * Whisper lines. Every line must be confirmed with practice leaders before it ships (VOICE.md).
 * `confirmed: false` lines render only in development.
 */
export const WHISPERS = [
  { text: "Strategy, research and design sit at the same table here.", confirmed: false },
] as const;
