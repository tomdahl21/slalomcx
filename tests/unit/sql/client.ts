/**
 * Just enough of the supabase-js surface, over PGlite, signed in as a persona. It translates the
 * calls the Supabase repository makes into SQL the way PostgREST would, so the repository can be
 * tested against the real policies without a server.
 */
import type { PGlite } from "@electric-sql/pglite";
import type { DbError, Query, SupabaseLike } from "@/lib/repo/supabase";
import { q, type Who } from "./db";

type Row = Record<string, unknown>;
const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`bad identifier ${s}`);
  return s;
};
const param = (v: unknown) => (v !== null && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v);

function asError(err: unknown): DbError {
  const e = err as { code?: string; message: string; detail?: string };
  return { code: e.code, message: e.message, details: e.detail ?? null };
}

export function pgliteClient(db: PGlite, who: Who): SupabaseLike {
  const run = async <T>(sql: string, params: unknown[]): Promise<{ data: T | null; error: DbError | null }> => {
    try {
      return { data: (await q(db, who, sql, params)) as T, error: null };
    } catch (err) {
      return { data: null, error: asError(err) };
    }
  };

  return {
    async rpc(fn, args = {}) {
      const keys = Object.keys(args);
      const call = `public.${ident(fn)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ")})`;
      const [meta] = (
        await db.query<{ set: boolean; void: boolean }>(
          `select proretset as set, prorettype = 'void'::regtype as void from pg_proc where proname = $1 limit 1`,
          [fn],
        )
      ).rows;
      const res = await run<Row[]>(
        `select ${call} as r`,
        keys.map((k) => param(args[k])),
      );
      if (res.error) return res;
      const rows = res.data!.map((r) => r.r);
      return { data: meta.set ? rows : meta.void ? null : (rows[0] ?? null), error: null };
    },

    from(table) {
      const t = ident(table);
      return {
        select(columns = "*") {
          const where: string[] = [];
          const params: unknown[] = [];
          let order = "";
          const cols =
            columns === "*"
              ? "*"
              : columns
                  .split(",")
                  .map((c) => ident(c.trim()))
                  .join(", ");
          const builder: Query<Row[]> = {
            eq(column, value) {
              params.push(value);
              where.push(`${ident(column)} = $${params.length}`);
              return builder;
            },
            in(column, values) {
              params.push(values);
              where.push(`${ident(column)} = any($${params.length})`);
              return builder;
            },
            order(column, opts) {
              order = ` order by ${ident(column)}${opts?.ascending === false ? " desc" : ""}`;
              return builder;
            },
            then(onfulfilled, onrejected) {
              const sql = `select ${cols} from public.${t}${where.length ? ` where ${where.join(" and ")}` : ""}${order}`;
              return run<Row[]>(sql, params).then(onfulfilled, onrejected);
            },
          };
          return builder;
        },
        async upsert(row) {
          const cols = Object.keys(row).map(ident);
          const set = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`);
          return run(
            `insert into public.${t} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})
             on conflict (id) do update set ${set.join(", ")}`,
            cols.map((c) => param(row[c])),
          );
        },
      };
    },
  };
}
