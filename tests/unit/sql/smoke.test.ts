import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, sql } from "./db";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 60_000);

describe("migrations and seed", () => {
  it("load, and every seed person claimed their invite", async () => {
    const rows = await db.query<{ n: number }>(
      "select count(*)::int as n from public.people where user_id is not null",
    );
    expect(rows.rows[0].n).toBe(25);
  });
  it("visitors see the 22 published people", async () => {
    const rows = await sql(db, { kind: "anonymous" }, "select public.list_people() as p");
    expect(rows.length).toBe(22);
  });
});
