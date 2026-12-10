/**
 * Signing in with Supabase, apart from React so it can be tested against the real database
 * functions. The provider in ./index.tsx subscribes to it.
 *
 * Signing in grants nothing (ARCHITECTURE.md). After sign-in we ask the database to claim an invite for
 * the confirmed email and, once ever, to make the first admin, then read back who the user is linked to
 * and their roles. Someone with an account but no invite stays a visitor.
 */
import type { AuthError, AuthSession, Backend } from "@/lib/backend";
import { toAppError } from "@/lib/repo/supabase";
import { viewerFromSession, type AppRole } from "./session";
import { ANONYMOUS, type ViewerContext } from "./viewer";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | {
      status: "signed-in";
      email: string;
      viewer: ViewerContext;
      /** Set when the account has no rights, saying why in plain words. */
      problem?: string;
    };

export type AuthController = {
  get(): AuthState;
  /** Whether an invite or reset link brought us here, so a password is needed next. */
  needsPassword(): boolean;
  subscribe(fn: () => void): () => void;
  start(): () => void;
  /** Each returns an error message for the person, or null when it worked. */
  signIn(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  requestReset(email: string, redirectTo: string): Promise<string | null>;
  setPassword(password: string): Promise<string | null>;
  /**
   * Emails an invite: a one-time sign-in link to `redirectTo`, where they choose a password. Call it
   * after the repository has created the invite, or Auth's hook refuses the address.
   */
  sendInvite(email: string, redirectTo: string): Promise<string | null>;
};

export const MIN_PASSWORD = 10;

/** Who the database says this user is. Claims an invite first, which does nothing after the first time. */
export async function loadViewer(db: Backend, userId: string): Promise<{ viewer: ViewerContext; problem?: string }> {
  const call = async (fn: string) => {
    const { data, error } = await db.rpc(fn);
    if (error) throw toAppError(error);
    return data;
  };
  try {
    await call("claim_invite");
    await call("bootstrap_admin");
    const personId = (await call("current_person_id")) as string | null;
    const { data, error } = await db.from("user_roles").select("role").eq("user_id", userId);
    if (error) throw toAppError(error);
    const viewer = viewerFromSession(
      personId,
      ((data ?? []) as { role: AppRole }[]).map((r) => r.role),
    );
    return viewer.kind === "anonymous"
      ? { viewer, problem: "This address doesn't have an invite yet. Ask a curator to invite it." }
      : { viewer };
  } catch (err) {
    return { viewer: ANONYMOUS, problem: err instanceof Error ? err.message : String(err) };
  }
}

/** Auth errors in plain words. Never says whether an address has an account. */
export function authMessage(e: AuthError): string {
  const code = e.code ?? "";
  if (code === "invalid_credentials" || /invalid login/i.test(e.message)) {
    return "That email and password don't match.";
  }
  if (code === "email_not_confirmed" || /not confirmed/i.test(e.message)) {
    return "Confirm your email first. The link is in your inbox.";
  }
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || e.status === 429) {
    return "Too many tries. Wait a minute and try again.";
  }
  if (code === "signup_disabled" || /signups not allowed/i.test(e.message)) {
    return "Sign-ups are switched off in Supabase, so the invite email can't be sent. See docs/SETUP.md, step 2.";
  }
  if (e.status === 403 || /invite/i.test(e.message))
    return "Supabase refused the address. Check its invite is still waiting.";
  if (code === "weak_password") return `Use a longer password, at least ${MIN_PASSWORD} characters.`;
  if (code === "same_password") return "That's your current password. Choose a new one.";
  return "That didn't work. Try again in a moment.";
}

export function createAuthController(db: Backend, landing: "invite" | "recovery" | null = null): AuthController {
  let state: AuthState = { status: "loading" };
  let password = landing !== null;
  let seq = 0;
  const listeners = new Set<() => void>();
  const set = (s: AuthState) => {
    state = s;
    listeners.forEach((fn) => fn());
  };

  const apply = async (session: AuthSession | null) => {
    const mine = ++seq;
    if (!session) {
      password = false;
      return set({ status: "signed-out" });
    }
    const { viewer, problem } = await loadViewer(db, session.user.id);
    // A later sign-in or sign-out wins over a slower earlier lookup.
    if (mine !== seq) return;
    set({ status: "signed-in", email: session.user.email ?? "", viewer, ...(problem ? { problem } : {}) });
  };

  return {
    get: () => state,
    needsPassword: () => password,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    start() {
      const { data } = db.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") password = true;
        if (event === "INITIAL_SESSION") return;
        // supabase-js holds a lock while this runs, so database calls wait until it returns.
        setTimeout(() => void apply(session), 0);
      });
      void db.auth.getSession().then(({ data: d }) => apply(d.session));
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, pw) {
      const { data, error } = await db.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error) return authMessage(error);
      await apply(data.session);
      return null;
    },
    async signOut() {
      await db.auth.signOut();
      await apply(null);
    },
    async requestReset(email, redirectTo) {
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      // Rate limits are worth saying. Anything else gets the same answer, so nobody can probe for accounts.
      if (error && (error.status === 429 || /rate_limit/.test(error.code ?? ""))) return authMessage(error);
      return null;
    },
    async sendInvite(email, redirectTo) {
      const { error } = await db.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
      });
      return error ? authMessage(error) : null;
    },
    async setPassword(pw) {
      if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
      const { error } = await db.auth.updateUser({ password: pw });
      if (error) return authMessage(error);
      password = false;
      set({ ...state });
      return null;
    },
  };
}
