import { z } from "zod";
import { CAPABILITY_IDS } from "@/content/capabilities";
import { Id, Slug, Year } from "./common";

export const CapabilityId = z.enum(CAPABILITY_IDS);

export const Person = z
  .object({
    id: Id,
    slug: Slug,
    status: z.enum(["current", "alumni"]),
    displayName: z.string().trim().min(1).max(120),
    role: z.string().trim().min(1).max(160),
    office: z.string().trim().min(1).max(80),
    startYear: Year,
    endYear: Year.optional(),
    capabilities: z.array(CapabilityId).min(1).max(8),
    /** Directory photo. Optional: some people don't have or don't show one. */
    photoMediaId: Id.optional(),
    visibility: z.object({ photo: z.boolean(), office: z.boolean(), years: z.boolean() }),
    identity: z.object({ provider: z.enum(["entra", "invite"]), subject: z.string().min(1) }).optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.status === "alumni" && p.endYear === undefined) {
      ctx.addIssue({ code: "custom", path: ["endYear"], message: "alumni need an end year" });
    }
    if (p.status === "current" && p.endYear !== undefined) {
      ctx.addIssue({ code: "custom", path: ["endYear"], message: "current people don't have an end year" });
    }
    if (p.endYear !== undefined && p.endYear < p.startYear) {
      ctx.addIssue({ code: "custom", path: ["endYear"], message: "end year is before start year" });
    }
    if (Array.isArray(p.capabilities) && new Set(p.capabilities).size !== p.capabilities.length) {
      ctx.addIssue({ code: "custom", path: ["capabilities"], message: "capabilities repeat" });
    }
  });
export type Person = z.infer<typeof Person>;
