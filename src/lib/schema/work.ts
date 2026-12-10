import { z } from "zod";
import { Confidentiality, Id, Year } from "./common";

export const Work = z
  .object({
    id: Id,
    ownerId: Id,
    title: z.string().trim().min(1).max(120),
    year: Year,
    role: z.string().trim().min(1).max(120),
    outcome: z.string().trim().min(1).max(600),
    whyProud: z.string().trim().min(1).max(800),
    mediaIds: z.array(Id).max(12, "a work can hold 12 media items"),
    confidentiality: Confidentiality,
    /** Required when anonymized, e.g. "A national retailer". */
    clientLabel: z.string().trim().min(1).max(80).optional(),
    collaborators: z.array(Id),
  })
  .strict()
  .superRefine((w, ctx) => {
    if (w.confidentiality === "anonymized" && !w.clientLabel) {
      ctx.addIssue({
        code: "custom",
        path: ["clientLabel"],
        message: 'anonymized work needs a client label, like "A national retailer"',
      });
    }
    if (Array.isArray(w.collaborators) && w.collaborators.includes(w.ownerId)) {
      ctx.addIssue({ code: "custom", path: ["collaborators"], message: "owner can't be their own collaborator" });
    }
  });
export type Work = z.infer<typeof Work>;
