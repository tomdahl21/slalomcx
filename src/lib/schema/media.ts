import { z } from "zod";
import { Confidentiality, HexColor, Id, IsoDateTime } from "./common";

/** Full Media record from docs/MEDIA.md. */
export const Media = z
  .object({
    id: Id,
    ownerId: Id,
    kind: z.enum(["image", "video", "audio"]),
    status: z.enum(["uploading", "processing", "ready", "failed"]),
    failureReason: z.string().optional(),
    originalKey: z.string().min(1),
    renditions: z.array(
      z.object({
        label: z.string(),
        url: z.string(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
        mime: z.string(),
        bytes: z.number().int().nonnegative(),
      }),
    ),
    poster: z.string().optional(),
    scrubUrl: z.string().optional(),
    frames: z.array(z.string()).optional(),
    durationSec: z.number().positive().optional(),
    focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
    blurDataUrl: z.string().optional(),
    dominantColors: z.array(HexColor).optional(),
    alt: z.string().trim().min(1).max(400).optional(),
    decorative: z.boolean().optional(),
    /** Set by the author on upload. Videos with speech need captions before publishing. */
    hasSpeech: z.boolean().optional(),
    captions: z.array(z.object({ lang: z.string(), url: z.string() })).optional(),
    confidentiality: Confidentiality,
    bytes: z.number().int().nonnegative(),
    createdAt: IsoDateTime,
  })
  .strict()
  .superRefine((m, ctx) => {
    if (m.status === "failed" && !m.failureReason) {
      ctx.addIssue({ code: "custom", path: ["failureReason"], message: "failed media needs a reason" });
    }
    if (m.kind !== "video" && (m.scrubUrl || m.frames || m.poster)) {
      ctx.addIssue({ code: "custom", path: ["kind"], message: "poster, scrub and frames are for video only" });
    }
  });
export type Media = z.infer<typeof Media>;
