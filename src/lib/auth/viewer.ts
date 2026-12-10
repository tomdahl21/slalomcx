export type ViewerContext =
  | { kind: "anonymous" }
  | { kind: "member"; personId: string }
  | { kind: "curator"; personId: string }
  | { kind: "admin"; personId: string };

export type Actor = Exclude<ViewerContext, { kind: "anonymous" }>;

export const ANONYMOUS: ViewerContext = { kind: "anonymous" };

export function isStaff(v: ViewerContext): v is Extract<ViewerContext, { kind: "curator" | "admin" }> {
  return v.kind === "curator" || v.kind === "admin";
}

export function isSelf(v: ViewerContext, personId: string): boolean {
  return v.kind !== "anonymous" && v.personId === personId;
}

/** Signed-in Slalom users. Internal works are visible to them, never to anonymous viewers. */
export function isSignedIn(v: ViewerContext): v is Actor {
  return v.kind !== "anonymous";
}

/** Encodes a viewer for the persona cookie: "anonymous" or "<kind>:<personId>". */
export function encodeViewer(v: ViewerContext): string {
  return v.kind === "anonymous" ? "anonymous" : `${v.kind}:${v.personId}`;
}

export function decodeViewer(raw: string | undefined): ViewerContext {
  if (!raw || raw === "anonymous") return ANONYMOUS;
  const m = /^(member|curator|admin):([a-z0-9-]{1,64})$/.exec(raw);
  if (!m) return ANONYMOUS;
  return { kind: m[1] as Actor["kind"], personId: m[2] };
}
