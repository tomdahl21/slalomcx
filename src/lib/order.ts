/**
 * Floor ordering (DESIGN.md): stable but arbitrary, a seeded shuffle per day.
 * Never by title or tenure. Alumni are interleaved, not grouped. Pinned ids (the curator's
 * "About the practice" panel) always come first.
 */
export function dailyOrder<T extends { id: string }>(items: T[], day: string, pinned: string[] = []): T[] {
  const first = pinned.map((id) => items.find((i) => i.id === id)).filter((i): i is T => Boolean(i));
  const rest = items.filter((i) => !pinned.includes(i.id));
  const rand = mulberry32(hash(day));
  const out = [...rest];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [...first, ...out];
}

/** The day key, in UTC, so every viewer sees the same order on the same day. */
export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
