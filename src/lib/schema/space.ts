import { z } from "zod";
import { Block } from "./block";
import { Id, IsoDateTime } from "./common";
import { Theme } from "./theme";

/** Bump this and add a migration in ./migrations.ts on every shape change. */
export const SPACE_VERSION = 1;

export const SpaceState = z.enum(["draft", "in_review", "changes_requested", "published", "taken_down"]);
export type SpaceState = z.infer<typeof SpaceState>;

export const MAX_BLOCKS = 40;
export const MAX_MEDIA_PER_PANEL = 40;

export const Space = z
  .object({
    personId: Id,
    version: z.literal(SPACE_VERSION),
    state: SpaceState,
    theme: Theme,
    placement: z.enum(["stack", "free"]),
    blocks: z.array(Block).max(MAX_BLOCKS),
    updatedAt: IsoDateTime,
    publishedAt: IsoDateTime.optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    // Zod runs refinements even after field errors, so check shapes before relying on them.
    if (!Array.isArray(s.blocks)) return;
    const seen = new Set<string>();
    s.blocks.forEach((b, i) => {
      if (typeof b !== "object" || b === null) return;
      if (seen.has(b.id))
        ctx.addIssue({ code: "custom", path: ["blocks", i, "id"], message: `block id ${b.id} repeats` });
      seen.add(b.id);
      if (s.placement === "free" && !b.pos) {
        ctx.addIssue({
          code: "custom",
          path: ["blocks", i, "pos"],
          message: "free placement needs a position on every block",
        });
      }
    });
    const mediaCount = s.blocks.reduce((n, b) => n + mediaIdsOf(b).length, 0);
    if (mediaCount > MAX_MEDIA_PER_PANEL) {
      ctx.addIssue({
        code: "custom",
        path: ["blocks"],
        message: `${mediaCount} media items. The limit is ${MAX_MEDIA_PER_PANEL}.`,
      });
    }
    if (s.state === "published" && !s.publishedAt) {
      ctx.addIssue({ code: "custom", path: ["publishedAt"], message: "published spaces need a publish time" });
    }
  });
export type Space = z.infer<typeof Space>;

/** What a person starts from before they've made anything. */
export function blankSpace(personId: string, at: Date): Space {
  return {
    personId,
    version: SPACE_VERSION,
    state: "draft",
    theme: {
      palette: "paper",
      typePairing: "avenir-lora",
      background: { mode: "flat" },
      motion: "drift",
      cursor: "default",
    },
    placement: "stack",
    blocks: [],
    updatedAt: at.toISOString(),
  };
}

/** Media referenced directly by a block (not through a work). */
export function mediaIdsOf(b: Block): string[] {
  if (typeof b !== "object" || b === null) return [];
  switch (b.type) {
    case "portrait":
    case "object":
    case "sketch":
      return typeof b.mediaId === "string" ? [b.mediaId] : [];
    case "media":
      return Array.isArray(b.mediaIds) ? b.mediaIds : [];
    default:
      return [];
  }
}
