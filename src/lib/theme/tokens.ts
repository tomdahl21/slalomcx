import type { Theme } from "@/lib/schema/theme";
import { PALETTES, TYPE_PAIRINGS } from "./palettes";

/**
 * Per-person CSS variables, set on the panel root. Frame styles never read these (DESIGN.md).
 */
export function spaceTokens(theme: Theme): Record<`--space-${string}`, string> {
  const p = PALETTES[theme.palette];
  const t = TYPE_PAIRINGS[theme.typePairing];
  return {
    "--space-bg": p.bg,
    "--space-fg": p.fg,
    "--space-accent": theme.accent ?? p.accent,
    "--space-font-display": t.display,
    "--space-font-body": t.body,
  };
}
