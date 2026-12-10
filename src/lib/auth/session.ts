import type { ViewerContext } from "./viewer";

/** Role names as the database stores them (public.app_role). */
export type AppRole = "member" | "trusted" | "curator" | "confidentiality_reviewer" | "admin";

/**
 * The app's viewer from what the database says about the signed-in user: the person their invite
 * linked them to, and their roles. Signing in grants nothing, so no person or no roles means a
 * visitor. This only decides what the interface shows; the database enforces the same rules itself.
 */
export function viewerFromSession(personId: string | null, roles: readonly AppRole[]): ViewerContext {
  if (!personId || roles.length === 0) return { kind: "anonymous" };
  if (roles.includes("admin")) return { kind: "admin", personId };
  if (roles.includes("curator")) return { kind: "curator", personId };
  return { kind: "member", personId };
}
