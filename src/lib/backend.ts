/**
 * The Lovable Cloud client, if this build has one.
 *
 * Lovable generates `src/integrations/supabase/client.ts` when the project is connected, and we never
 * edit it (CLAUDE.md). This picks it up when it exists and is null until then, so the app runs on the
 * JSON repository with no backend. The glob matches nothing while the file is absent.
 *
 * `Backend` is the part of supabase-js the app uses. The generated client satisfies it, and the
 * tests drive it with PGlite and a fake auth.
 */
import type { SupabaseLike } from "@/lib/repo/supabase";

export type AuthUser = { id: string; email?: string };
export type AuthSession = { user: AuthUser; access_token?: string };
export type AuthError = { message: string; code?: string; status?: number };

export interface AuthLike {
  getSession(): Promise<{ data: { session: AuthSession | null }; error: AuthError | null }>;
  onAuthStateChange(cb: (event: string, session: AuthSession | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
  signInWithPassword(c: {
    email: string;
    password: string;
  }): Promise<{ data: { session: AuthSession | null }; error: AuthError | null }>;
  signOut(): Promise<{ error: AuthError | null }>;
  resetPasswordForEmail(email: string, opts?: { redirectTo?: string }): Promise<{ error: AuthError | null }>;
  updateUser(attrs: { password: string }): Promise<{ error: AuthError | null }>;
}

export interface StorageLike {
  from(bucket: string): {
    createSignedUrls(
      paths: string[],
      expiresIn: number,
    ): Promise<{
      data: { path: string | null; signedUrl: string | null; error: string | null }[] | null;
      error: { message: string } | null;
    }>;
  };
}

export type Backend = SupabaseLike & { auth: AuthLike; storage: StorageLike };

const generated = import.meta.glob<{ supabase?: unknown }>("../integrations/supabase/client.ts", { eager: true });

/** Null until Lovable's client exists and the build has a backend URL. */
export const backend: Backend | null = (() => {
  const client = Object.values(generated)[0]?.supabase;
  return client && import.meta.env.VITE_SUPABASE_URL ? (client as Backend) : null;
})();

/**
 * Where an emailed link landed us, captured by the inline script in index.html before the client
 * reads and clears the URL. "invite" and "recovery" both mean: choose a password next.
 */
export function takeAuthLanding(): "invite" | "recovery" | null {
  try {
    const v = sessionStorage.getItem("slalomcx.authLanding");
    sessionStorage.removeItem("slalomcx.authLanding");
    return v === "invite" || v === "recovery" ? v : null;
  } catch {
    return null;
  }
}
