import { z } from "zod";
import { Id, IsoDateTime } from "./common";

export const Mark = z
  .object({
    id: Id,
    spaceId: Id,
    fromPersonId: Id,
    kind: z.enum(["stamp", "note"]),
    value: z.string().trim().min(1).max(140),
    hidden: z.boolean(),
    createdAt: IsoDateTime,
  })
  .strict();
export type Mark = z.infer<typeof Mark>;

/** Question-layer themes, curator managed. */
export const AnswerTheme = z.object({ id: Id, name: z.string().trim().min(1).max(80) }).strict();
export type AnswerTheme = z.infer<typeof AnswerTheme>;

export const AuditEvent = z
  .object({
    id: z.string().min(1),
    actorId: Id,
    subjectType: z.string().min(1),
    subjectId: z.string().min(1),
    action: z.string().min(1),
    at: IsoDateTime,
    note: z.string().max(1000).optional(),
  })
  .strict();
export type AuditEvent = z.infer<typeof AuditEvent>;
