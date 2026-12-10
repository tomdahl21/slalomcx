import { z } from "zod";

export const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "ids are lowercase letters, digits and dashes");
export const Slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slugs are lowercase words joined by dashes")
  .max(80);
export const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "colors are six-digit hex, like #0C62FB");
export const IsoDateTime = z.iso.datetime({ offset: true });
export const Confidentiality = z.enum(["public", "anonymized", "internal"]);
export type Confidentiality = z.infer<typeof Confidentiality>;

/** Slalom was founded in 2001, so no start year can be earlier. */
export const FIRST_YEAR = 2001;
export const Year = z.number().int().min(FIRST_YEAR).max(2100);
