/**
 * The Repository over Supabase. It calls the database with the signed-in user's
 * session and never holds a service key. Who the caller is comes from the session, so the
 * `asViewer` and `actor` arguments the JSON repository needs are ignored here: the database
 * decides, through row-level security and the functions in supabase/migrations.
 *
 * It's written against `SupabaseLike`, the few calls it needs, rather than the supabase-js types.
 * The supabase-js client satisfies it (src/lib/backend.ts), and the tests drive it against PGlite.
 */
import { AnswerTheme, AuditEvent, migrateSpace, type Space } from "@/lib/schema";
import {
  NotFoundError,
  PermissionError,
  PublishBlockedError,
  type PeopleFilter,
  type PersonView,
  type Repository,
} from "./types";
import type { ReviewReason } from "@/lib/review";
import { InviteInput, slugify, type Invite } from "@/lib/invites";
import { mediaToRow, rowToMedia, rowToWork, workToRow, type MediaRow, type WorkRow } from "./rows";

export type DbError = { code?: string; message: string; details?: string | null };
type Result<T> = { data: T | null; error: DbError | null };

export interface Query<T> extends PromiseLike<Result<T>> {
  eq(column: string, value: unknown): Query<T>;
  in(column: string, values: unknown[]): Query<T>;
  order(column: string, opts?: { ascending?: boolean }): Query<T>;
}

export interface SupabaseLike {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<Result<unknown>>;
  from(table: string): {
    select(columns?: string): Query<Record<string, unknown>[]>;
    upsert(row: Record<string, unknown>): PromiseLike<Result<unknown>>;
  };
}

/** Database errors as the app's own error types. Codes are documented in the functions migration. */
export function toAppError(e: DbError): Error {
  if (e.code === "42501") return new PermissionError(e.message);
  if (e.code === "P0002") return new NotFoundError(e.message);
  if (e.code === "P0001" && e.message === "publish_blocked") {
    return new PublishBlockedError(JSON.parse(e.details ?? "[]"));
  }
  if (e.code === "22023") {
    const problems: string[] = e.details ? JSON.parse(e.details) : [];
    return new Error(problems.length ? `${e.message} ${problems.join("; ")}` : e.message);
  }
  return new Error(e.message);
}

async function unwrap<T>(p: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await p;
  if (error) throw toAppError(error);
  return data as T;
}

function matches(p: PersonView, f?: PeopleFilter): boolean {
  if (!f) return true;
  if (f.capability && !p.capabilities.includes(f.capability)) return false;
  if (f.office && p.office !== f.office) return false;
  if (f.status && p.status !== f.status) return false;
  return true;
}

const space = (raw: unknown): Space | null => (raw ? migrateSpace(raw) : null);

export function createSupabaseRepository(db: SupabaseLike): Repository {
  const rpc = <T>(fn: string, args?: Record<string, unknown>) => unwrap<T>(db.rpc(fn, args) as PromiseLike<Result<T>>);

  return {
    async listPeople({ filter }) {
      const rows = (await rpc<PersonView[]>("list_people")) ?? [];
      return rows.filter((p) => matches(p, filter));
    },
    async getPersonBySlug(slug) {
      return (await rpc<PersonView | null>("get_person_by_slug", { _slug: slug })) ?? null;
    },
    async getSpace(personId) {
      return space(await rpc("get_space", { _person: personId }));
    },
    async getDraft(personId) {
      return space(await rpc("get_draft", { _person: personId }));
    },
    async saveSpaceDraft(personId, s) {
      await rpc("save_space_draft", { _person: personId, _space: s });
    },
    async discardDraft(personId) {
      await rpc("discard_draft", { _person: personId });
    },
    async submitDraft(personId) {
      return rpc<"published" | "in_review">("submit_draft", { _person: personId });
    },
    async reviewReasons(personId) {
      return (await rpc<ReviewReason[]>("review_reasons", { _person: personId })) ?? [];
    },
    async publishDraft(personId, _actor, note) {
      await rpc("publish_draft", { _person: personId, _note: note ?? null });
    },
    async requestChanges(personId, _actor, note) {
      await rpc("request_changes", { _person: personId, _note: note });
    },
    async listPendingReviews() {
      return (await rpc<string[]>("list_pending_reviews")) ?? [];
    },
    async saveWork(work) {
      await unwrap(db.from("works").upsert(workToRow(work)));
    },
    async saveMedia(m) {
      await unwrap(db.from("media").upsert(mediaToRow(m)));
    },
    async savePerson(_personId, patch) {
      return rpc<PersonView>("update_my_profile", { _patch: patch });
    },
    async setSpaceState(personId, state, _actor, note) {
      await rpc("set_space_state", { _person: personId, _to: state, _note: note ?? null });
    },
    async listWorks(ownerId) {
      const rows = await unwrap(db.from("works").select("*").eq("owner_id", ownerId).order("id"));
      return (rows as WorkRow[]).map(rowToWork);
    },
    async getMedia(ids) {
      if (!ids.length) return [];
      const rows = await unwrap(db.from("media").select("*").in("id", ids).order("id"));
      return (rows as MediaRow[]).map(rowToMedia);
    },
    async listAnswerThemes() {
      const rows = await unwrap(db.from("answer_themes").select("id, name").order("id"));
      return rows.map((r) => AnswerTheme.parse(r));
    },
    async invitePerson(input) {
      const i = InviteInput.parse(input);
      return rpc<Invite>("invite_person", {
        _email: i.email,
        _name: i.displayName,
        _title: i.role,
        _office: i.office,
        _start_year: i.startYear,
        _capabilities: i.capabilities,
        _slug: slugify(i.displayName) || null,
      });
    },
    async listInvites() {
      return (await rpc<Invite[]>("list_invites")) ?? [];
    },
    async cancelInvite(id) {
      await rpc("cancel_invite", { _id: id });
    },
    async listAudit(subjectId) {
      let query = db.from("audit_events").select("*");
      if (subjectId) query = query.eq("subject_id", subjectId);
      const rows = await unwrap(query.order("id"));
      return rows.map((r) =>
        AuditEvent.parse({
          id: String(r.id),
          actorId: r.actor_id,
          subjectType: r.subject_type,
          subjectId: r.subject_id,
          action: r.action,
          at: new Date(r.at as string).toISOString(),
          ...(r.note ? { note: r.note } : {}),
        }),
      );
    },
  };
}
