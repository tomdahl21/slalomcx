/**
 * A real Postgres (PGlite, in WebAssembly) with our migrations and seed, for policy tests.
 * Every seed person has a confirmed account that has claimed their invite. Priya (p11) became the
 * first admin through bootstrap_admin and made Gus (p19) a curator, the same path the real project
 * takes. Noor (p25) has an account but no panel. "nobody" is signed in with no invite.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { ViewerContext } from "@/lib/auth/viewer";
import * as source from "../../../scripts/seed/source";
import { personaEmail, seedSql } from "../../../scripts/seed/sql";

export const NOBODY = "00000000-0000-4000-8000-00000000dead";
export const userIdOf = (personId: string) =>
  `00000000-0000-4000-8000-${personId.replace(/\D/g, "").padStart(12, "0")}`;

export type Who = ViewerContext | "nobody" | "unconfirmed";

export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(path.join(__dirname, "shim.sql"), "utf8"));
  const dir = path.join(process.cwd(), "supabase", "migrations");
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    try {
      await db.exec(readFileSync(path.join(dir, f), "utf8"));
    } catch (err) {
      throw new Error(`${f}: ${(err as Error).message}`);
    }
  }
  await db.exec(seedSql(source));

  const users = source.people.map((p) => `('${userIdOf(p.id)}', '${personaEmail(p.id)}', now())`);
  await db.exec(`
    insert into auth.users (id, email, email_confirmed_at) values ${users.join(", ")},
      ('${NOBODY}', 'nobody@personas.slalomcx.test', now()),
      ('00000000-0000-4000-8000-0000000beef0', 'p20-imposter@personas.slalomcx.test', null);
    insert into public.admin_bootstrap (email) values ('${personaEmail("p11")}');
  `);
  for (const p of source.people) await sql(db, { kind: "member", personId: p.id }, "select public.claim_invite()");
  await sql(db, { kind: "member", personId: "p11" }, "select public.bootstrap_admin()");
  await sql(db, { kind: "member", personId: "p11" }, "select public.grant_role('p19', 'curator')");
  return db;
}

function claims(who: Who): { role: string; sub?: string } {
  if (who === "nobody") return { role: "authenticated", sub: NOBODY };
  if (who === "unconfirmed") return { role: "authenticated", sub: "00000000-0000-4000-8000-0000000beef0" };
  if (who.kind === "anonymous") return { role: "anon" };
  return { role: "authenticated", sub: userIdOf(who.personId) };
}

/**
 * Run statements as someone, inside a transaction that commits. Use `inTx` for tests that change
 * things and shouldn't leak into the next test.
 */
export async function sql<T = Record<string, unknown>>(db: PGlite, who: Who, query: string, params: unknown[] = []) {
  const c = claims(who);
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [c.sub ? JSON.stringify({ sub: c.sub }) : ""]);
    await db.exec(`set local role ${c.role}`);
    const res = await db.query<T>(query, params);
    await db.exec("commit");
    return res.rows;
  } catch (err) {
    await db.exec("rollback");
    throw err;
  }
}

/** Run a test body and roll everything back afterwards, whatever happened. */
export async function inTx(db: PGlite, fn: () => Promise<void>) {
  await db.exec("begin");
  await db.exec("savepoint outer_test");
  try {
    await fn();
  } finally {
    await db.exec("rollback");
  }
}

/** Like `sql`, but nested inside `inTx`: uses a savepoint, and rolls back only itself on error. */
export async function q<T = Record<string, unknown>>(db: PGlite, who: Who, query: string, params: unknown[] = []) {
  const c = claims(who);
  await db.exec("savepoint step");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [c.sub ? JSON.stringify({ sub: c.sub }) : ""]);
    await db.exec(`set local role ${c.role}`);
    const res = await db.query<T>(query, params);
    await db.exec("reset role");
    await db.exec("release savepoint step");
    return res.rows;
  } catch (err) {
    await db.exec("rollback to savepoint step");
    await db.exec("reset role");
    throw err;
  }
}

/** Like `q`, but as any role and user id: for accounts made during a test, and for Auth's own role. */
export async function qRaw<T = Record<string, unknown>>(
  db: PGlite,
  role: "anon" | "authenticated" | "supabase_auth_admin",
  sub: string | null,
  query: string,
  params: unknown[] = [],
) {
  await db.exec("savepoint step");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [sub ? JSON.stringify({ sub }) : ""]);
    await db.exec(`set local role ${role}`);
    const res = await db.query<T>(query, params);
    await db.exec("reset role");
    await db.exec("release savepoint step");
    return res.rows;
  } catch (err) {
    await db.exec("rollback to savepoint step");
    await db.exec("reset role");
    throw err;
  }
}
