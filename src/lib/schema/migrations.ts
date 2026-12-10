import { Space, SPACE_VERSION } from "./space";

/**
 * Space migrations, keyed by the version they upgrade from.
 * Add `n: (raw) => upgraded` when SPACE_VERSION moves from n to n + 1.
 */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {};

export class MigrationError extends Error {}

/** Brings a stored space up to the current version, then validates it. */
export function migrateSpace(raw: unknown): Space {
  if (typeof raw !== "object" || raw === null) throw new MigrationError("space is not an object");
  let doc = raw as Record<string, unknown>;
  let v = doc.version;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new MigrationError("space has no valid version");
  if (v > SPACE_VERSION) throw new MigrationError(`space version ${v} is newer than this code (${SPACE_VERSION})`);
  while (v < SPACE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new MigrationError(`no migration from version ${v}`);
    doc = { ...step(doc), version: v + 1 };
    v += 1;
  }
  return Space.parse(doc);
}
