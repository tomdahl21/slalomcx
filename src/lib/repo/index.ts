import answerThemes from "../../../data/seed/answer-themes.json";
import media from "../../../data/seed/media.json";
import people from "../../../data/seed/people.json";
import spaces from "../../../data/seed/spaces.json";
import works from "../../../data/seed/works.json";
import { createJsonRepository, type Overlay } from "./memory";
import { createSupabaseRepository } from "./supabase";
import { authMode } from "@/lib/auth";
import { backend } from "@/lib/backend";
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
 * The only way components reach data. Supabase when the app signs in with it, using the
 * signed-in user's session. Otherwise the JSON repository. `VITE_REPO_DRIVER` overrides the choice.
 *
 * The JSON driver ships all fictional seed data to the browser and filters there, and keeps
 * edits in this browser's localStorage. Fine for a demo with fictional data. Real data is filtered
 * by row-level security and stored in Supabase, never here.
 */
export function getRepository(): Repository {
  if (instance) return instance;
  // Supabase when signing in with it. Personas and backend-less builds use the JSON repository.
  const driver = import.meta.env.VITE_REPO_DRIVER ?? (authMode === "cloud" ? "supabase" : "json");
  if (driver === "supabase") {
    if (!backend)
      throw new Error(
        "VITE_REPO_DRIVER is supabase, but VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY isn't set.",
      );
    instance = createSupabaseRepository(backend);
    return instance;
  }
  if (driver !== "json") throw new Error(`Unknown VITE_REPO_DRIVER "${driver}". Use "json" or "supabase".`);
  instance = createJsonRepository(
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
