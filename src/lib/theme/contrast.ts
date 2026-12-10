/** WCAG 2.x relative luminance and contrast ratio. */

export function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Not a six-digit hex color: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** AA for normal text. Accents are used for text and links, so they meet the same bar. */
export const AA_TEXT = 4.5;

export function meetsAA(fg: string, bg: string): boolean {
  return contrastRatio(fg, bg) >= AA_TEXT;
}

/** Whether a background is dark. Used to pick the frame's paper or ink strip. */
export function isDark(hex: string): boolean {
  return luminance(hex) < 0.18;
}
