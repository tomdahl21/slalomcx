/**
 * The Supabase client, if this build has a backend (ARCHITECTURE.md: hosted on Vercel, backend on
 * Supabase). Null when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` aren't set, so the app
 * runs on the JSON repository with no backend.
 *
 * It only ever holds the publishable key and the signed-in user's session. There is no service key
 * anywhere in this app (CLAUDE.md).
 *
 * `Backend` is the part of supabase-js the app uses. The real client satisfies it, and the tests drive
 * it with PGlite and a fake auth.
 */
import { createClient } from "@supabase/supabase-js";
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
  /** Emails a one-time sign-in link. How invites are sent: there's no service key for Auth's admin invite. */
  signInWithOtp(c: {
    email: string;
    options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
  }): Promise<{ error: AuthError | null }>;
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

export const backendConfig = {
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
};

/** Null unless the build has a Supabase URL and publishable key. */
export const backend: Backend | null =
  backendConfig.url && backendConfig.key
    ? (createClient(backendConfig.url, backendConfig.key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          // Invite and reset links arrive with their type in the URL hash, which index.html notes
          // before the client clears it. That's the implicit flow.
          flowType: "implicit",
        },
      }) as unknown as Backend)
    : null;

/**
 * Where an emailed link landed us, captured by the inline script in index.html before the client
 * reads and clears the URL. Both answers mean: choose a password next.
 *
 * Invites from the app are one-time sign-in links. Supabase marks them "signup" for a new account and
 * "magiclink" for one that exists (an invite sent again), so both count as "invite".
 */
export function takeAuthLanding(): "invite" | "recovery" | null {
  try {
    const v = sessionStorage.getItem("slalomcx.authLanding");
    sessionStorage.removeItem("slalomcx.authLanding");
    if (v === "invite" || v === "signup" || v === "magiclink") return "invite";
    return v === "recovery" ? v : null;
  } catch {
    return null;
  }
}
