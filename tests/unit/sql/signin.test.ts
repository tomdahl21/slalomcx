/**
 * Sign-in against the real database functions (PGlite), with a stand-in for the auth service.
 * Checks that signing in grants nothing by itself: the viewer comes from the invite and the roles table.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { AuthError, AuthLike, AuthSession, Backend } from "@/lib/backend";
import { authMessage, createAuthController } from "@/lib/auth/account";
import { personaEmail } from "../../../scripts/seed/sql";
import { freshDb, inTx, NOBODY, userIdOf, type Who } from "./db";
import { pgliteClient } from "./client";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 60_000);

const PASSWORD = "a long enough password";
type Account = { who: Who; id: string; email: string };
const accounts: Account[] = [
  { who: { kind: "member", personId: "p02" }, id: userIdOf("p02"), email: personaEmail("p02") },
  { who: { kind: "member", personId: "p19" }, id: userIdOf("p19"), email: personaEmail("p19") },
  { who: { kind: "member", personId: "p11" }, id: userIdOf("p11"), email: personaEmail("p11") },
  { who: "nobody", id: NOBODY, email: "nobody@personas.slalomcx.test" },
];

/** Signs in by email and password, then talks to the database as that account. */
function fakeBackend(
  opts: { signInError?: AuthError; resetError?: AuthError; updateError?: AuthError; otpError?: AuthError } = {},
) {
  let session: AuthSession | null = null;
  let as: Who = { kind: "anonymous" };
  const listeners = new Set<(event: string, s: AuthSession | null) => void>();
  const emit = (event: string) => listeners.forEach((fn) => fn(event, session));
  const calls: string[] = [];
  const auth: AuthLike = {
    async getSession() {
      return { data: { session }, error: null };
    },
    onAuthStateChange(cb) {
      listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    async signInWithPassword({ email, password }) {
      const a = accounts.find((x) => x.email === email);
      if (opts.signInError) return { data: { session: null }, error: opts.signInError };
      if (!a || password !== PASSWORD) {
        return {
          data: { session: null },
          error: { message: "Invalid login credentials", code: "invalid_credentials" },
        };
      }
      session = { user: { id: a.id, email: a.email } };
      as = a.who;
      emit("SIGNED_IN");
      return { data: { session }, error: null };
    },
    async signOut() {
      session = null;
      as = { kind: "anonymous" };
      emit("SIGNED_OUT");
      return { error: null };
    },
    async resetPasswordForEmail(email) {
      calls.push(`reset:${email}`);
      return { error: opts.resetError ?? null };
    },
    async signInWithOtp({ email, options }) {
      calls.push(`otp:${email}:${options?.shouldCreateUser}:${options?.emailRedirectTo}`);
      return { error: opts.otpError ?? null };
    },
    async updateUser() {
      calls.push("update");
      return { error: opts.updateError ?? null };
    },
  };
  // The database client follows whoever is signed in, as supabase-js does.
  const backend: Backend = {
    rpc: (fn, args) => pgliteClient(db, as).rpc(fn, args),
    from: (t) => pgliteClient(db, as).from(t),
    auth,
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  };
  return { backend, calls };
}

describe("signing in", () => {
  it("makes a member a member, and the curator and admin what the roles table says", () =>
    inTx(db, async () => {
      const { backend } = fakeBackend();
      const c = createAuthController(backend);
      expect(await c.signIn(personaEmail("p02"), PASSWORD)).toBeNull();
      expect(c.get()).toMatchObject({ status: "signed-in", viewer: { kind: "member", personId: "p02" } });
      await c.signOut();
      expect(c.get()).toEqual({ status: "signed-out" });
      await c.signIn(personaEmail("p19"), PASSWORD);
      expect(c.get()).toMatchObject({ viewer: { kind: "curator", personId: "p19" } });
      await c.signIn(personaEmail("p11"), PASSWORD);
      expect(c.get()).toMatchObject({ viewer: { kind: "admin", personId: "p11" } });
    }));

  it("leaves an account with no invite as a visitor, and says why", () =>
    inTx(db, async () => {
      const { backend } = fakeBackend();
      const c = createAuthController(backend);
      await c.signIn("nobody@personas.slalomcx.test", PASSWORD);
      expect(c.get()).toEqual({
        status: "signed-in",
        email: "nobody@personas.slalomcx.test",
        viewer: { kind: "anonymous" },
        problem: "This address doesn't have an invite yet. Ask a curator to invite it.",
      });
    }));

  it("says a wrong password plainly, without saying whether the address exists", async () => {
    const { backend } = fakeBackend();
    const c = createAuthController(backend);
    expect(await c.signIn(personaEmail("p02"), "wrong")).toBe("That email and password don't match.");
    expect(await c.signIn("unknown@example.com", PASSWORD)).toBe("That email and password don't match.");
    expect(c.get()).toEqual({ status: "loading" });
  });

  it("picks up an existing session on start, and follows sign-out from another tab", () =>
    inTx(db, async () => {
      const { backend } = fakeBackend();
      await backend.auth.signInWithPassword({ email: personaEmail("p02"), password: PASSWORD });
      const c = createAuthController(backend);
      const stop = c.start();
      await expect.poll(() => c.get().status).toBe("signed-in");
      await backend.auth.signOut();
      await expect.poll(() => c.get().status).toBe("signed-out");
      stop();
    }));
});

describe("passwords", () => {
  it("asks for a password after an invite or reset link, and stops asking once it's set", async () => {
    const { backend, calls } = fakeBackend();
    const c = createAuthController(backend, "invite");
    expect(c.needsPassword()).toBe(true);
    expect(await c.setPassword("short")).toBe("Use at least 10 characters.");
    expect(calls).toEqual([]);
    expect(await c.setPassword(PASSWORD)).toBeNull();
    expect(c.needsPassword()).toBe(false);
  });

  it("gives the same answer to a reset request whether or not the address exists", async () => {
    const quiet = createAuthController(fakeBackend({ resetError: { message: "User not found", status: 400 } }).backend);
    expect(await quiet.requestReset("unknown@example.com", "https://example.test/welcome")).toBeNull();
    const limited = createAuthController(
      fakeBackend({ resetError: { message: "rate", code: "over_email_send_rate_limit", status: 429 } }).backend,
    );
    expect(await limited.requestReset("a@b.test", "https://example.test/welcome")).toBe(
      "Too many tries. Wait a minute and try again.",
    );
  });

  it("explains the auth service's errors in plain words", () => {
    expect(authMessage({ message: "Email not confirmed", code: "email_not_confirmed" })).toBe(
      "Confirm your email first. The link is in your inbox.",
    );
    expect(authMessage({ message: "x", code: "weak_password" })).toBe("Use a longer password, at least 10 characters.");
    expect(authMessage({ message: "Something odd" })).toBe("That didn't work. Try again in a moment.");
  });
});

describe("sending an invite", () => {
  it("asks Auth for a one-time link that can create the account and lands on /welcome", async () => {
    const { backend, calls } = fakeBackend();
    const c = createAuthController(backend);
    expect(await c.sendInvite(" Ada@Example.com ", "https://site.test/welcome")).toBeNull();
    expect(calls).toEqual(["otp:ada@example.com:true:https://site.test/welcome"]);
  });

  it("says plainly when sign-ups are off, the address is refused, or there were too many emails", async () => {
    const cases: [AuthError, RegExp][] = [
      [{ message: "Signups not allowed for otp", code: "signup_disabled", status: 422 }, /Sign-ups are switched off/],
      [{ message: "This address doesn't have an invite.", status: 403 }, /refused the address/],
      [{ message: "email rate limit exceeded", code: "over_email_send_rate_limit", status: 429 }, /Too many tries/],
    ];
    for (const [otpError, says] of cases) {
      const c = createAuthController(fakeBackend({ otpError }).backend);
      expect(await c.sendInvite("ada@example.com", "https://site.test/welcome")).toMatch(says);
    }
  });
});
