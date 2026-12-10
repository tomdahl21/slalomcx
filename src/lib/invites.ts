/**
 * Inviting people. Staff enter a few details, the repository creates the person and their invite, and
 * the app emails a one-time sign-in link (src/lib/auth/account.ts). The database checks all of this
 * again in invite_person (supabase/migrations/20261210000700_invite_people.sql).
 */
import { z } from "zod";
import { CapabilityId } from "@/lib/schema/person";
import { Year } from "@/lib/schema/common";

export const InviteInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "That email address doesn't look right."),
  displayName: z.string().trim().min(1, "Add their name.").max(120),
  role: z.string().trim().min(1, "Add their job title.").max(160),
  office: z.string().trim().min(1, "Add their office.").max(80),
  startYear: Year,
  capabilities: z.array(CapabilityId).min(1, "Choose at least one thing they do.").max(8, "Choose up to 8."),
});
export type InviteInput = z.infer<typeof InviteInput>;

/** An invite as staff see it. `claimedAt` is set once the person has signed in. */
export type Invite = {
  id: string;
  email: string;
  personId: string;
  displayName: string;
  slug: string;
  createdAt: string;
  claimedAt?: string;
};

/** A slug from a name. Accents are dropped rather than lost: "José Núñez" becomes "jose-nunez". */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/** The first of base, base-2, base-3 and so on that isn't taken. Matches invite_person. */
export function uniqueSlug(base: string, taken: (slug: string) => boolean): string {
  let candidate = base;
  for (let n = 2; taken(candidate); n++) candidate = `${base}-${n}`;
  return candidate;
}
