import type { Media } from "@/lib/schema";
import { mix, hash } from "@/lib/color";

export type Swatch = { bg: string; fg: string; accent: string; c1: string; c2: string; c3: string };

/** Colors for generated stand-in media: the owner's theme, shifted per item so a pile isn't uniform. */
export function swatchFor(
  media: Pick<Media, "id" | "dominantColors">,
  theme: { bg: string; fg: string; accent: string },
): Swatch {
  const h = hash(media.id);
  const [d1, d2] = media.dominantColors ?? [];
  const accent = d2 ?? theme.accent;
  const base = d1 ?? theme.bg;
  const t = (h % 100) / 100;
  return {
    bg: mix(base, theme.fg, 0.08 + t * 0.12),
    fg: theme.fg,
    accent,
    c1: mix(accent, theme.bg, 0.25 + t * 0.3),
    c2: mix(theme.fg, accent, 0.35 + ((h >> 8) % 40) / 100),
    c3: mix(theme.bg, accent, 0.55),
  };
}
