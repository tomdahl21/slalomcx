import { z } from "zod";
import { contrastRatio, AA_TEXT } from "@/lib/theme/contrast";
import { PALETTES, PALETTE_IDS, TYPE_PAIRING_IDS } from "@/lib/theme/palettes";
import { HexColor, Id } from "./common";

export const Theme = z
  .object({
    palette: z.enum(PALETTE_IDS),
    /** One custom accent. Must pass AA against the palette background or the theme can't be saved. */
    accent: HexColor.optional(),
    typePairing: z.enum(TYPE_PAIRING_IDS),
    background: z
      .object({
        mode: z.enum(["flat", "grain", "gradient", "photo", "shader"]),
        mediaId: Id.optional(),
        preset: z.string().max(40).optional(),
      })
      .strict(),
    motion: z.enum(["still", "drift", "magnetic", "parallax"]),
    cursor: z.enum(["default", "trail", "spotlight"]),
  })
  .strict()
  .superRefine((t, ctx) => {
    // Zod runs this even when a field already failed, so re-check shapes before using them.
    if (t.accent && HexColor.safeParse(t.accent).success && t.palette in PALETTES) {
      const bg = PALETTES[t.palette].bg;
      const ratio = contrastRatio(t.accent, bg);
      if (ratio < AA_TEXT) {
        ctx.addIssue({
          code: "custom",
          path: ["accent"],
          message: `Accent ${t.accent} on ${bg} is ${ratio.toFixed(2)}:1. It needs ${AA_TEXT}:1 to be readable.`,
        });
      }
    }
    if (t.background.mode === "photo" && !t.background.mediaId) {
      ctx.addIssue({ code: "custom", path: ["background", "mediaId"], message: "photo backgrounds need an image" });
    }
    if (t.background.mode === "shader" && !t.background.preset) {
      ctx.addIssue({ code: "custom", path: ["background", "preset"], message: "shader backgrounds need a preset" });
    }
  });
export type Theme = z.infer<typeof Theme>;
