/**
 * What each persona can and can't change, against the real policies and functions. Each test runs
 * in a transaction that's rolled back, so they don't leak into each other.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { blankSpace } from "@/lib/schema/space";
import { CAPABILITY_IDS } from "@/content/capabilities";
import { freshDb, inTx, NOBODY, q, qRaw, type Who } from "./db";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 60_000);

const jo: Who = { kind: "member", personId: "p02" };
const noor: Who = { kind: "member", personId: "p25" };
const chen: Who = { kind: "member", personId: "p04" };
const gus: Who = { kind: "curator", personId: "p19" };
const priya: Who = { kind: "admin", personId: "p11" };
const anon: Who = { kind: "anonymous" };

const draftOf = (personId: string, blocks: unknown[] = [{ id: "s1", type: "statement", text: "Hello." }]) =>
  JSON.stringify({ ...blankSpace(personId, new Date()), blocks });

const hello = { id: "s1", type: "statement", text: "Hello." };

/** A described photo no curator has seen, as a block. Puts the update into review. */
async function newPhoto(who: Who, personId: string) {
  const id = `m-${personId}-fresh`;
  await q(
    db,
    who,
    `insert into public.media (id, owner_id, kind, status, original_key, confidentiality, alt)
     values ($1, $2, 'image', 'ready', $3, 'public', 'A new photo')`,
    [id, personId, `${personId}/${id}/a.webp`],
  );
  return { id: "m-fresh", type: "media", mediaIds: [id], treatment: { id: "plain", props: {} } };
}

/** Expect a call to fail with a Postgres error code. */
async function denied(p: Promise<unknown>, code = "42501") {
  await expect(p).rejects.toMatchObject({ code });
}

describe("drafts", () => {
  it("an owner saves a draft, and only they and staff can read it", async () => {
    await inTx(db, async () => {
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02")]);
      expect((await q(db, jo, "select public.get_draft('p02') as d"))[0].d).toMatchObject({ state: "draft" });
      expect((await q(db, gus, "select public.get_draft('p02') as d"))[0].d).not.toBeNull();
      expect((await q(db, chen, "select public.get_draft('p02') as d"))[0].d).toBeNull();
      expect((await q(db, anon, "select public.get_draft('p02') as d"))[0].d).toBeNull();
      expect(await q(db, chen, "select * from public.space_drafts")).toEqual([]);
    });
  });

  it("nobody can save someone else's draft, even staff", async () => {
    await inTx(db, async () => {
      await denied(q(db, chen, "select public.save_space_draft('p02', $1)", [draftOf("p02")]));
      await denied(q(db, gus, "select public.save_space_draft('p02', $1)", [draftOf("p02")]));
      await denied(q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p04")]));
      await denied(q(db, "nobody", "select public.save_space_draft('p02', $1)", [draftOf("p02")]));
    });
  });

  it("an invalid space is refused with its problems", async () => {
    await inTx(db, async () => {
      const bad = draftOf("p02", [{ id: "x", type: "statement", text: "hi", html: "<script>" }]);
      await expect(q(db, jo, "select public.save_space_draft('p02', $1)", [bad])).rejects.toMatchObject({
        code: "22023",
        detail: expect.stringContaining("unknown field html"),
      });
    });
  });

  it("the constraint holds even if a function is bypassed", async () => {
    await inTx(db, async () => {
      await expect(
        db.query(
          `insert into public.space_drafts (person_id, version, theme, placement, blocks)
           values ('p02', 1, '{"palette":"paper","typePairing":"avenir-solo","background":{"mode":"flat"},"motion":"still","cursor":"default"}', 'stack', '[{"id":"x","type":"iframe"}]')`,
        ),
      ).rejects.toMatchObject({ code: "23514" });
    });
  });

  it("members can't write tables directly", async () => {
    await inTx(db, async () => {
      await denied(q(db, jo, "update public.space_drafts set state = 'in_review'"));
      await denied(q(db, jo, "update public.spaces set state = 'published' where person_id = 'p23'"));
      await denied(q(db, jo, "update public.people set role = 'CEO' where id = 'p02'"));
      await denied(q(db, jo, "select * from public.people"));
      await denied(q(db, anon, "select * from public.spaces"));
    });
  });
});

describe("review", () => {
  it("send, publish, and visitors see it", async () => {
    await inTx(db, async () => {
      await q(db, jo, "select public.save_space_draft('p02', $1)", [
        draftOf("p02", [hello, await newPhoto(jo, "p02")]),
      ]);
      await q(db, jo, "select public.submit_draft('p02')");
      expect((await q(db, gus, "select public.list_pending_reviews() as p")).map((r) => r.p)).toContain("p02");
      expect(await q(db, jo, "select public.list_pending_reviews() as p")).toEqual([]);
      await q(db, gus, "select public.publish_draft('p02', 'Looks good')");
      const [row] = await q<{ s: { blocks: { text: string }[] } }>(db, anon, "select public.get_space('p02') as s");
      expect(row.s.blocks[0].text).toBe("Hello.");
      expect((await q(db, jo, "select public.get_draft('p02') as d"))[0].d).toBeNull();
      const audit = await q<{ action: string; actor_id: string }>(
        db,
        jo,
        "select action, actor_id from public.audit_events where subject_id = 'p02' order by id",
      );
      expect(audit.map((a) => a.action)).toEqual([
        "invite:claimed",
        "draft:draft->in_review",
        "draft:in_review->published",
      ]);
      expect(audit.at(-1)!.actor_id).toBe("p19");
    });
  });

  it("a missing image description blocks sending, with the issues", async () => {
    await inTx(db, async () => {
      await q(
        db,
        jo,
        `insert into public.media (id, owner_id, kind, status, original_key, confidentiality)
         values ('m-p02-new', 'p02', 'image', 'ready', 'p02/m-p02-new/a.webp', 'public')`,
      );
      const blocks = [{ id: "m1", type: "media", mediaIds: ["m-p02-new"], treatment: { id: "plain", props: {} } }];
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02", blocks)]);
      const err = await q(db, jo, "select public.submit_draft('p02')").catch((e) => e);
      expect(err).toMatchObject({ code: "P0001", message: "publish_blocked" });
      expect(JSON.parse(err.detail)).toEqual([
        { blockId: "m1", mediaId: "m-p02-new", message: "this image needs alt text, or mark it decorative" },
      ]);
    });
  });

  it("someone else's media can't go on your panel", async () => {
    await inTx(db, async () => {
      const [theirs] = (await db.query<{ id: string }>("select id from public.media where owner_id = 'p04' limit 1"))
        .rows;
      const blocks = [{ id: "p", type: "portrait", mediaId: theirs.id, alt: "Not me" }];
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02", blocks)]);
      const err = await q(db, jo, "select public.submit_draft('p02')").catch((e) => e);
      expect(JSON.parse(err.detail)[0].message).toBe("media belongs to someone else");
    });
  });

  it("a curator can't review their own panel, and members can't review at all", async () => {
    await inTx(db, async () => {
      await q(db, gus, "select public.save_space_draft('p19', $1)", [draftOf("p19", [await newPhoto(gus, "p19")])]);
      await q(db, gus, "select public.submit_draft('p19')");
      await denied(q(db, gus, "select public.publish_draft('p19')"));
      await denied(q(db, jo, "select public.publish_draft('p19')"));
      await denied(q(db, jo, "select public.request_changes('p19', 'no')"));
      expect((await q(db, gus, "select public.list_pending_reviews() as p")).map((r) => r.p)).not.toContain("p19");
      await q(db, priya, "select public.publish_draft('p19')");
    });
  });

  it("changes can only be requested on a draft in review, with a note", async () => {
    await inTx(db, async () => {
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02", [await newPhoto(jo, "p02")])]);
      await denied(q(db, gus, "select public.request_changes('p02', 'too early')"));
      await q(db, jo, "select public.submit_draft('p02')");
      await denied(q(db, gus, "select public.request_changes('p02', '  ')"));
      await q(db, gus, "select public.request_changes('p02', 'Say what you are reading.')");
      expect((await q(db, jo, "select public.get_draft('p02') as d"))[0].d).toMatchObject({
        state: "changes_requested",
      });
      // Editing keeps it in changes requested, and the owner can read the note.
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02")]);
      expect((await q(db, jo, "select public.get_draft('p02') as d"))[0].d).toMatchObject({
        state: "changes_requested",
      });
      const notes = await q(
        db,
        jo,
        "select note from public.audit_events where subject_id = 'p02' and note is not null",
      );
      expect(notes).toEqual([{ note: "Say what you are reading." }]);
      expect(await q(db, chen, "select * from public.audit_events where subject_id = 'p02'")).toEqual([]);
    });
  });

  it("publishes an update with nothing new straight away, as the owner", async () => {
    await inTx(db, async () => {
      await q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02")]);
      expect(await q(db, jo, "select public.review_reasons('p02') as r")).toEqual([{ r: [] }]);
      expect(await q(db, jo, "select public.submit_draft('p02') as s")).toEqual([{ s: "published" }]);
      const [row] = await q<{ s: { blocks: { text: string }[] } }>(db, anon, "select public.get_space('p02') as s");
      expect(row.s.blocks[0].text).toBe("Hello.");
    });
  });

  it("keeps the record of what was checked out of everyone's reach", async () => {
    await inTx(db, async () => {
      await denied(q(db, anon, "select * from public.reviewed_items"));
      await denied(q(db, jo, "select * from public.reviewed_items"));
      await denied(q(db, priya, "insert into public.reviewed_items values ('p02', 'media', 'm-x', 'public')"));
      await denied(q(db, jo, "select public.record_checked('p02', '{}', '[]')"));
      await denied(q(db, chen, "select public.review_reasons('p02')"));
      await denied(q(db, anon, "select public.review_reasons('p02')"));
    });
  });

  it("hides new media files from visitors until a curator has checked them", async () => {
    await inTx(db, async () => {
      await newPhoto(jo, "p02");
      const visible = "select public.storage_object_visible('p02/m-p02-fresh/a.webp') as v";
      expect(await q(db, anon, visible)).toEqual([{ v: false }]);
      expect(await q(db, chen, visible)).toEqual([{ v: false }]);
      expect(await q(db, jo, visible)).toEqual([{ v: true }]);
      expect(await q(db, gus, visible)).toEqual([{ v: true }]);
    });
  });

  it("a new joiner with no panel can be reviewed and published", async () => {
    await inTx(db, async () => {
      await q(db, noor, "select public.save_space_draft('p25', $1)", [draftOf("p25")]);
      await q(db, noor, "select public.submit_draft('p25')");
      expect((await q(db, anon, "select public.get_person_by_slug('noor-castellanos') as p"))[0].p).toBeNull();
      await q(db, gus, "select public.publish_draft('p25')");
      expect((await q(db, anon, "select public.get_person_by_slug('noor-castellanos') as p"))[0].p).toMatchObject({
        displayName: "Noor Castellanos",
      });
    });
  });

  it("a takedown hides the panel, and the owner can pull their own", async () => {
    await inTx(db, async () => {
      await q(db, jo, "select public.set_space_state('p02', 'taken_down', 'Leaving for a while')");
      expect((await q(db, anon, "select public.get_space('p02') as s"))[0].s).toBeNull();
      expect((await q(db, jo, "select public.get_space('p02') as s"))[0].s).toMatchObject({ state: "taken_down" });
      await denied(q(db, jo, "select public.set_space_state('p02', 'published')"));
      await q(db, gus, "select public.set_space_state('p02', 'published')");
      await denied(q(db, chen, "select public.set_space_state('p02', 'taken_down')"));
    });
  });
});

describe("works and media", () => {
  const work = (id: string, owner: string) =>
    `insert into public.works (id, owner_id, title, year, role, outcome, why_proud, confidentiality)
     values ('${id}', '${owner}', 'T', 2025, 'R', 'O', 'W', 'public')`;

  it("owners write their own, never anyone else's", async () => {
    await inTx(db, async () => {
      await q(db, jo, work("w-p02-new", "p02"));
      await denied(q(db, jo, work("w-p04-new", "p04")));
      await denied(q(db, "nobody", work("w-x", "p02")));
      // Handing a work to someone else fails the check.
      await denied(q(db, jo, "update public.works set owner_id = 'p04' where id = 'w-p02-new'"));
      // Someone else's rows are simply not there to change.
      const rows = await q(db, jo, "update public.works set title = 'Mine now' where owner_id = 'p04' returning id");
      expect(rows).toEqual([]);
    });
  });

  it("internal work and media never reach visitors or accounts without an invite", async () => {
    await inTx(db, async () => {
      for (const who of [anon, "nobody" as const]) {
        expect(await q(db, who, "select id from public.works where confidentiality = 'internal'")).toEqual([]);
        expect(await q(db, who, "select id from public.media where confidentiality = 'internal'")).toEqual([]);
      }
      expect(
        (await q(db, chen, "select id from public.works where confidentiality = 'internal'")).length,
      ).toBeGreaterThan(0);
    });
  });

  it("a hidden person's work is hidden too", async () => {
    await inTx(db, async () => {
      expect(await q(db, anon, "select id from public.works where owner_id in ('p23', 'p24')")).toEqual([]);
      expect((await q(db, gus, "select id from public.works where owner_id in ('p23', 'p24')")).length).toBeGreaterThan(
        0,
      );
    });
  });
});

describe("profile", () => {
  it("you change your own details, and only the allowed ones", async () => {
    await inTx(db, async () => {
      const [row] = await q<{ p: { role: string } }>(
        db,
        noor,
        `select public.update_my_profile('{"role": "Senior Service Designer", "visibility": {"photo": true, "office": false, "years": true}}') as p`,
      );
      expect(row.p.role).toBe("Senior Service Designer");
      await denied(q(db, noor, `select public.update_my_profile('{"status": "alumni"}')`));
      await denied(q(db, noor, `select public.update_my_profile('{"capabilities": ["research"]}')`));
      await denied(q(db, noor, `select public.update_my_profile('{"photoMediaId": "m-p01-1"}')`));
      await denied(q(db, "nobody", `select public.update_my_profile('{"role": "x"}')`));
    });
  });

  it("hidden details stay hidden from visitors", async () => {
    await inTx(db, async () => {
      await q(
        db,
        jo,
        `select public.update_my_profile('{"visibility": {"photo": true, "office": false, "years": false}}')`,
      );
      const [row] = await q<{ p: Record<string, unknown> }>(
        db,
        anon,
        "select public.get_person_by_slug('jo-park') as p",
      );
      expect(row.p.office).toBeUndefined();
      expect(row.p.startYear).toBeUndefined();
      const [own] = await q<{ p: Record<string, unknown> }>(db, jo, "select public.get_person_by_slug('jo-park') as p");
      expect(own.p.office).toBeDefined();
    });
  });
});

describe("inviting people from the app", () => {
  const invite = (who: Who, email: string, name = "Ada Lindqvist", caps = "{research,brand}") =>
    q<{ i: { id: string; personId: string; slug: string; email: string } }>(
      db,
      who,
      "select public.invite_person($1, $2, 'Senior consultant', 'Chicago', 2022, $3::text[]) as i",
      [email, name, caps],
    ).then((r) => r[0].i);
  const hook = (email: string) =>
    qRaw<{ r: Record<string, unknown> }>(
      db,
      "supabase_auth_admin",
      null,
      "select public.hook_before_user_created($1::jsonb) as r",
      [JSON.stringify({ metadata: { name: "before-user-created" }, user: { email } })],
    ).then((r) => r[0].r);

  it("keeps the capability list the same as the app's", async () => {
    expect((await db.query<{ c: string[] }>("select public.capability_ids() as c")).rows[0].c).toEqual([
      ...CAPABILITY_IDS,
    ]);
  });

  it("creates the person and their invite together, hidden from visitors until they publish", async () => {
    await inTx(db, async () => {
      const i = await invite(gus, "  Ada.L@Example.com ");
      expect(i).toMatchObject({ email: "ada.l@example.com", slug: "ada-lindqvist" });
      expect(i.personId).toMatch(/^p-[0-9a-f]{10}$/);
      const list = await q<{ v: { email: string; claimedAt?: string } }>(db, gus, "select public.list_invites() as v");
      expect(list[0].v).toMatchObject({ email: "ada.l@example.com", personId: i.personId });
      expect(list[0].v.claimedAt).toBeUndefined();
      expect(await q(db, anon, "select public.get_person_by_slug('ada-lindqvist') as p")).toEqual([{ p: null }]);
      expect((await q(db, gus, "select public.get_person_by_slug('ada-lindqvist') as p"))[0].p).toMatchObject({
        displayName: "Ada Lindqvist",
        capabilities: ["brand", "research"],
      });
    });
  });

  it("makes slugs unique and refuses repeats, bad addresses and unknown capabilities", async () => {
    await inTx(db, async () => {
      await invite(gus, "a@example.com");
      expect((await invite(gus, "b@example.com")).slug).toBe("ada-lindqvist-2");
      await denied(invite(gus, "a@example.com"), "22023");
      await denied(invite(gus, "not-an-address"), "22023");
      await denied(invite(gus, "c@example.com", "Ada", "{research,juggling}"), "22023");
      // Jo already has a panel, linked to this address.
      await denied(invite(gus, "p02@personas.slalomcx.test"), "22023");
    });
  });

  it("is for staff only", async () => {
    await inTx(db, async () => {
      await denied(invite(jo, "a@example.com"));
      await denied(invite("nobody", "a@example.com"));
      await denied(invite(anon, "a@example.com"));
      await invite(priya, "a@example.com");
      expect(await q(db, jo, "select public.list_invites()")).toEqual([]);
      const id = (await q<{ v: { id: string } }>(db, priya, "select public.list_invites() as v"))[0].v.id;
      await denied(q(db, jo, "select public.cancel_invite($1)", [id]));
    });
  });

  it("cancelling takes back the invite and the person it made, but never a claimed one", async () => {
    await inTx(db, async () => {
      const i = await invite(gus, "a@example.com");
      const id = (await q<{ v: { id: string } }>(db, gus, "select public.list_invites() as v"))[0].v.id;
      await q(db, gus, "select public.cancel_invite($1)", [id]);
      expect((await q(db, gus, "select public.get_person_by_slug($1) as p", [i.slug]))[0].p).toBeNull();
      const claimed = (await db.query<{ id: string }>("select id from public.invites where person_id = 'p02'")).rows[0]
        .id;
      await denied(q(db, gus, "select public.cancel_invite($1)", [claimed]), "22023");
    });
  });

  it("lets Auth create accounts only for invited addresses, then the invite makes them a member", async () => {
    await inTx(db, async () => {
      expect(await hook("stranger@example.com")).toMatchObject({ error: { http_code: 403 } });
      expect(await hook("")).toMatchObject({ error: { http_code: 403 } });
      // Claimed invites don't count: that address has its account already.
      expect(await hook("p02@personas.slalomcx.test")).toMatchObject({ error: { http_code: 403 } });
      const i = await invite(gus, "ada@example.com");
      expect(await hook("ADA@example.com")).toEqual({});

      const uid = "00000000-0000-4000-8000-00000000ada0";
      await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'ada@example.com', now())", [
        uid,
      ]);
      expect((await qRaw(db, "authenticated", uid, "select public.claim_invite() as p"))[0].p).toBe(i.personId);
      expect((await qRaw(db, "authenticated", uid, "select public.is_member() as m"))[0].m).toBe(true);
      const list = await q<{ v: { claimedAt?: string } }>(db, gus, "select public.list_invites() as v");
      expect(list[0].v.claimedAt).toBeDefined();
      expect(await hook("ada@example.com")).toMatchObject({ error: { http_code: 403 } });
    });
  });

  it("lets the bootstrap admin's address through", async () => {
    await inTx(db, async () => {
      await db.query("insert into public.admin_bootstrap (email) values ('owner@example.com')");
      expect(await hook("owner@example.com")).toEqual({});
    });
  });

  it("keeps the hook away from visitors and members", async () => {
    const who = await db.query<{ r: string }>(
      `select r.rolname as r from pg_roles r
       where r.rolname in ('anon', 'authenticated', 'supabase_auth_admin')
         and has_function_privilege(r.rolname, 'public.hook_before_user_created(jsonb)', 'execute') order by 1`,
    );
    expect(who.rows.map((x) => x.r)).toEqual(["supabase_auth_admin"]);
  });
});

describe("invites and roles", () => {
  it("signing in grants nothing", async () => {
    await inTx(db, async () => {
      expect((await q(db, "nobody", "select public.is_member() as m"))[0].m).toBe(false);
      expect((await q(db, "nobody", "select public.claim_invite() as p"))[0].p).toBeNull();
    });
  });

  it("an unconfirmed address can't claim an invite meant for it", async () => {
    await inTx(db, async () => {
      await q(db, gus, "select public.create_invite('p20-imposter@personas.slalomcx.test', 'p25')");
      expect((await q(db, "unconfirmed", "select public.claim_invite() as p"))[0].p).toBeNull();
    });
  });

  it("an invite can't take over someone who's already linked", async () => {
    await inTx(db, async () => {
      await q(db, gus, "select public.create_invite('nobody@personas.slalomcx.test', 'p02')");
      await denied(q(db, "nobody", "select public.claim_invite()"));
    });
  });

  it("only staff invite, only admins grant, and nobody writes the roles table", async () => {
    await inTx(db, async () => {
      await denied(q(db, jo, "select public.create_invite('x@example.test', 'p25')"));
      await denied(q(db, gus, "select public.grant_role('p02', 'curator')"));
      await denied(q(db, jo, `insert into public.user_roles (user_id, role) values ('${NOBODY}', 'admin')`));
      expect(await q(db, "nobody", "select * from public.invites")).toEqual([]);
      expect((await q(db, jo, "select role from public.user_roles")).map((r) => r.role)).toEqual(["member"]);
      await q(db, priya, "select public.grant_role('p02', 'curator')");
      expect((await q(db, jo, "select public.is_staff() as s"))[0].s).toBe(true);
    });
  });

  it("bootstrap admin works once, for the listed address only", async () => {
    await inTx(db, async () => {
      expect((await q(db, jo, "select public.bootstrap_admin() as ok"))[0].ok).toBe(false);
      await denied(q(db, jo, "select * from public.admin_bootstrap"));
    });
  });

  it("revoking access removes rights and takes the panel down", async () => {
    await inTx(db, async () => {
      await denied(q(db, gus, "select public.revoke_access('p02')"));
      await q(db, priya, "select public.revoke_access('p02', 'Left Slalom')");
      expect((await q(db, jo, "select public.is_member() as m"))[0].m).toBe(false);
      expect((await q(db, anon, "select public.get_space('p02') as s"))[0].s).toBeNull();
      await denied(q(db, jo, "select public.save_space_draft('p02', $1)", [draftOf("p02")]));
      await denied(q(db, priya, "select public.revoke_access('p11')"));
    });
  });
});

describe("storage", () => {
  const put = (who: Who, name: string) =>
    q(db, who, "insert into storage.objects (bucket_id, name) values ('media', $1)", [name]);

  const uploading = (who: Who, owner: string, id: string, status = "uploading") =>
    q(
      db,
      who,
      `insert into public.media (id, owner_id, kind, status, original_key, renditions, confidentiality)
       values ($1, $2, 'image', $3, $4, $5, 'public')`,
      [
        id,
        owner,
        status,
        `${owner}/${id}/960.webp`,
        JSON.stringify([
          {
            label: "960",
            url: `storage://media/${owner}/${id}/960.webp`,
            width: 960,
            height: 640,
            mime: "image/webp",
            bytes: 1,
          },
        ]),
      ],
    );

  it("you upload into your own folder only, and only for media that's still uploading", async () => {
    await inTx(db, async () => {
      await uploading(jo, "p02", "m-p02-new");
      await put(jo, "p02/m-p02-new/960.webp");
      await denied(put(jo, "p02/m-p02-none/960.webp"));
      await denied(put(jo, "p04/m-p04-new/960.webp"));
      await denied(put(anon, "p02/m-p02-new/960.webp"));
      await denied(put("nobody", "p02/m-p02-new/960.webp"));
      await q(db, jo, "update public.media set status = 'ready' where id = 'm-p02-new'");
      await denied(put(jo, "p02/m-p02-new/2400.webp"));
      // Captions can be added to finished media.
      await put(jo, "p02/m-p02-new/captions-en.vtt");
    });
  });

  it("a file can't be overwritten once it's there", async () => {
    await inTx(db, async () => {
      await uploading(jo, "p02", "m-p02-new");
      await put(jo, "p02/m-p02-new/960.webp");
      const updated = await q(
        db,
        jo,
        "update storage.objects set name = 'p02/m-p02-new/960.webp' where name = 'p02/m-p02-new/960.webp' returning name",
      );
      expect(updated).toEqual([]);
    });
  });

  it("a media row points only into its own folder", async () => {
    await inTx(db, async () => {
      await denied(uploading(jo, "p04", "m-p04-new"));
      const outside = JSON.stringify([{ label: "1", url: "https://example.com/x.jpg", mime: "image/jpeg", bytes: 1 }]);
      await denied(
        q(
          db,
          jo,
          `insert into public.media (id, owner_id, kind, status, original_key, renditions, confidentiality)
           values ('m-p02-x', 'p02', 'image', 'uploading', 'p02/m-p02-x/a.webp', $1, 'public')`,
          [outside],
        ),
      );
      await denied(
        q(
          db,
          jo,
          `insert into public.media (id, owner_id, kind, status, original_key, confidentiality)
           values ('m-p02-y', 'p02', 'image', 'uploading', 'p04/m-p04-y/a.webp', 'public')`,
        ),
      );
    });
  });

  it("finished media keeps its files: alt text can change, the image can't", async () => {
    await inTx(db, async () => {
      await uploading(jo, "p02", "m-p02-new");
      await q(db, jo, "update public.media set status = 'ready' where id = 'm-p02-new'");
      await q(db, jo, "update public.media set alt = 'A desk', focal = '{\"x\":0.2,\"y\":0.5}' where id = 'm-p02-new'");
      await denied(
        q(db, jo, "update public.media set original_key = 'p02/m-p02-new/other.webp' where id = 'm-p02-new'"),
      );
      await denied(q(db, jo, "update public.media set renditions = '[]' where id = 'm-p02-new'"));
      await denied(q(db, jo, "update public.media set status = 'uploading' where id = 'm-p02-new'"));
    });
  });

  it("files are only readable where the media row is", async () => {
    await inTx(db, async () => {
      const [internal] = (
        await db.query<{ id: string; owner_id: string }>(
          "select id, owner_id from public.media where confidentiality = 'internal' and owner_id = 'p01' limit 1",
        )
      ).rows;
      const [pub] = (
        await db.query<{ id: string }>(
          "select id from public.media where confidentiality = 'public' and owner_id = 'p01' limit 1",
        )
      ).rows;
      await db.query("insert into storage.objects (bucket_id, name) values ('media', $1), ('media', $2)", [
        `p01/${internal.id}/a.jpg`,
        `p01/${pub.id}/a.jpg`,
      ]);
      const names = async (who: Who) =>
        (await q<{ name: string }>(db, who, "select name from storage.objects order by name")).map((r) => r.name);
      expect(await names(anon)).toEqual([`p01/${pub.id}/a.jpg`]);
      expect(await names(chen)).toEqual([`p01/${internal.id}/a.jpg`, `p01/${pub.id}/a.jpg`].sort());
    });
  });
});

describe("guard rails for future migrations", () => {
  it("every public table has row-level security on", async () => {
    const rows = await db.query<{ t: string }>(
      `select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.rows).toEqual([]);
  });

  it("visitors can run only the read functions and the helpers policies need", async () => {
    const rows = await db.query<{ f: string }>(
      `select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1`,
    );
    expect(rows.rows.map((r) => r.f)).toEqual([
      "can_see_confidential",
      "current_person_id",
      "get_draft",
      "get_person_by_slug",
      "get_space",
      "has_role",
      "is_member",
      "is_self",
      "is_staff",
      "item_visible",
      "list_people",
      "space_is_visible",
      "storage_object_visible",
    ]);
  });

  it("visitors and members can't touch tables beyond what the app reads", async () => {
    const rows = await db.query<{ t: string; who: string; priv: string }>(
      `select c.relname as t, r.rolname as who, p.priv
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       cross join (values ('anon'), ('authenticated')) as r(rolname)
       cross join (values ('select'), ('insert'), ('update'), ('delete')) as p(priv)
       where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege(r.rolname, c.oid, p.priv)
       order by 1, 2, 3`,
    );
    expect(rows.rows.map((r) => `${r.who} ${r.priv} ${r.t}`)).toEqual([
      "anon select answer_themes",
      "authenticated select answer_themes",
      "authenticated select audit_events",
      "authenticated select invites",
      "anon select media",
      "authenticated delete media",
      "authenticated insert media",
      "authenticated select media",
      "authenticated update media",
      "authenticated select space_drafts",
      "authenticated select user_roles",
      "anon select works",
      "authenticated delete works",
      "authenticated insert works",
      "authenticated select works",
      "authenticated update works",
    ]);
  });
});
