import answerThemes from "../../../data/seed/answer-themes.json";
import media from "../../../data/seed/media.json";
import people from "../../../data/seed/people.json";
import spaces from "../../../data/seed/spaces.json";
import works from "../../../data/seed/works.json";
import { createJsonRepository, type Overlay } from "./memory";
import type { Repository } from "./types";

export * from "./types";

const STORE_KEY = "slalomcx.local.v1";

let instance: Repository | null = null;

function loadOverlay(): Overlay | undefined {
  if (typeof localStorage === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Overlay) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The only way components reach data. `VITE_REPO_DRIVER=json` (phases 0 to 1). Phase 2 adds the
 * Supabase implementation, which calls Lovable Cloud with the signed-in user's session.
 *
 * The JSON driver ships all fictional seed data to the browser and filters there, and keeps
 * edits in this browser's localStorage. Fine for a demo with fictional data. Real data is filtered
 * by row-level security and stored in Lovable Cloud, never here.
 */
export function getRepository(): Repository {
  const driver = import.meta.env.VITE_REPO_DRIVER ?? "json";
  if (driver !== "json") throw new Error(`Unknown VITE_REPO_DRIVER "${driver}". Use "json" until Phase 2.`);
  instance ??= createJsonRepository(
    { people, spaces, works, media, answerThemes },
    {
      overlay: loadOverlay(),
      // Throws on a full store, so the caller can say "That didn't save".
      onChange: (o) => localStorage.setItem(STORE_KEY, JSON.stringify(o)),
    },
  );
  return instance;
}

/** Forget every local edit and go back to the seed. Dev and demo only. */
export function resetLocalData() {
  localStorage.removeItem(STORE_KEY);
  instance = null;
}
