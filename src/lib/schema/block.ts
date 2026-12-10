import { z } from "zod";
import { PROMPT_IDS } from "@/content/prompts";
import { isAllowedUrl } from "./allowlist";
import { Id } from "./common";

/** Free placement uses a 12-column snap grid. */
export const GRID_COLS = 12;
export const GRID_ROWS = 24;

export const Pos = z
  .object({
    col: z
      .number()
      .int()
      .min(0)
      .max(GRID_COLS - 1),
    row: z
      .number()
      .int()
      .min(0)
      .max(GRID_ROWS - 1),
    w: z.number().int().min(1).max(GRID_COLS),
    h: z.number().int().min(1).max(GRID_ROWS),
    z: z.number().int().min(0).max(99).optional(),
  })
  .strict()
  .refine((p) => p.col + p.w <= GRID_COLS, { message: `block runs past column ${GRID_COLS}` })
  .refine((p) => p.row + p.h <= GRID_ROWS, { message: `block runs past row ${GRID_ROWS}` });
export type Pos = z.infer<typeof Pos>;

/** Treatments known today. The registry in src/lib/interactions owns their props schemas (Phase 0b). */
export const TREATMENT_IDS = [
  "plain",
  "lens",
  "scrub",
  "pile",
  "hotspots",
  "contactSheet",
  "ripple",
  "peel",
  "timeline",
  "depth",
] as const;
export const TreatmentId = z.enum(TREATMENT_IDS);

const base = { id: Id, pos: Pos.optional() };
const line = (max: number) => z.string().trim().min(1).max(max);

export const Block = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("statement"), text: line(140) }).strict(),
  z.object({ ...base, type: z.literal("work"), workId: Id }).strict(),
  z.object({ ...base, type: z.literal("portrait"), mediaId: Id, alt: line(400) }).strict(),
  z
    .object({
      ...base,
      type: z.literal("media"),
      mediaIds: z.array(Id).min(1).max(40),
      treatment: z.object({ id: TreatmentId, props: z.record(z.string(), z.unknown()) }).strict(),
      caption: line(280).optional(),
    })
    .strict()
    .superRefine((b, ctx) => {
      if (!Array.isArray(b.mediaIds) || typeof b.treatment !== "object" || b.treatment === null) return;
      if (b.treatment.id === "lens" && b.mediaIds.length !== 2) {
        ctx.addIssue({ code: "custom", path: ["mediaIds"], message: "Lens needs exactly two images" });
      }
      if (b.treatment.id === "pile" && b.mediaIds.length < 2) {
        ctx.addIssue({ code: "custom", path: ["mediaIds"], message: "Pile needs at least two items" });
      }
    }),
  z.object({ ...base, type: z.literal("object"), mediaId: Id, alt: line(400) }).strict(),
  z.object({ ...base, type: z.literal("askMe"), chips: z.array(line(40)).min(3).max(6) }).strict(),
  z.object({ ...base, type: z.literal("currently"), text: line(120) }).strict(),
  z
    .object({ ...base, type: z.literal("colleagueNote"), fromPersonId: Id, text: line(280), approved: z.boolean() })
    .strict(),
  z
    .object({
      ...base,
      type: z.literal("whyHere"),
      promptId: z.enum(PROMPT_IDS),
      text: line(1200),
      answerThemeIds: z.array(Id),
    })
    .strict(),
  z.object({ ...base, type: z.literal("sketch"), mediaId: Id }).strict(),
  z
    .object({
      ...base,
      type: z.literal("elsewhere"),
      links: z
        .array(
          z
            .object({
              label: line(40),
              url: z.string().refine(isAllowedUrl, { message: "links must be https and on the allowed list" }),
            })
            .strict(),
        )
        .min(1)
        .max(6),
    })
    .strict(),
]);
export type Block = z.infer<typeof Block>;
export type BlockType = Block["type"];
