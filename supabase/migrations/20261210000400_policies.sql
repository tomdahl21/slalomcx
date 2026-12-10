-- Row-level security on every table, and grants kept as narrow as the app needs.
--
-- Supabase grants anon and authenticated broad rights on new tables and functions by default.
-- This migration takes them all back and grants only what's listed. Any later migration that adds
-- a table or function must do the same.

alter table public.people enable row level security;
alter table public.user_roles enable row level security;
alter table public.invites enable row level security;
alter table public.admin_bootstrap enable row level security;
alter table public.media enable row level security;
alter table public.works enable row level security;
alter table public.spaces enable row level security;
alter table public.space_drafts enable row level security;
alter table public.answer_themes enable row level security;
alter table public.audit_events enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- People and spaces are read through list_people, get_person_by_slug and get_space, which hide
-- fields and blocks per viewer. No direct table access, so nothing can be read around them.

-- Works and media: readable when the person is visible and the confidentiality allows it.
grant select on public.works, public.media to anon, authenticated;
grant insert, update, delete on public.works, public.media to authenticated;

create policy works_read on public.works for select to anon, authenticated
  using (public.space_is_visible(owner_id) and public.can_see_confidential(owner_id, confidentiality));
create policy works_insert on public.works for insert to authenticated with check (public.is_self(owner_id));
create policy works_update on public.works for update to authenticated
  using (public.is_self(owner_id)) with check (public.is_self(owner_id));
create policy works_delete on public.works for delete to authenticated using (public.is_self(owner_id));

create policy media_read on public.media for select to anon, authenticated
  using (public.space_is_visible(owner_id) and public.can_see_confidential(owner_id, confidentiality));
create policy media_insert on public.media for insert to authenticated with check (public.is_self(owner_id));
create policy media_update on public.media for update to authenticated
  using (public.is_self(owner_id)) with check (public.is_self(owner_id));
create policy media_delete on public.media for delete to authenticated using (public.is_self(owner_id));

-- Drafts: the owner and staff read them. Writes go through save_space_draft and friends.
grant select on public.space_drafts to authenticated;
create policy drafts_read on public.space_drafts for select to authenticated
  using (public.is_self(person_id) or public.is_staff());

grant select on public.answer_themes to anon, authenticated;
create policy answer_themes_read on public.answer_themes for select to anon, authenticated using (true);

-- Your own roles, so the app can build its ViewerContext. Admins see everyone's.
grant select on public.user_roles to authenticated;
create policy roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role('admin'));

grant select on public.invites to authenticated;
create policy invites_read on public.invites for select to authenticated using (public.is_staff());

-- The audit trail: staff see all of it, a person sees what happened to their own panel.
grant select on public.audit_events to authenticated;
create policy audit_read on public.audit_events for select to authenticated
  using (public.is_staff() or public.is_self(subject_id));

-- admin_bootstrap: no grants at all.

-- Functions the app calls, and the helpers policies call (they run as the caller, so the caller
-- needs execute). The helpers only ever answer questions about the caller or public facts.
grant execute on function
  public.current_person_id(), public.has_role(public.app_role), public.is_member(), public.is_staff(),
  public.is_self(text), public.space_is_visible(text), public.can_see_confidential(text, public.confidentiality),
  public.list_people(), public.get_person_by_slug(text), public.get_space(text), public.get_draft(text)
to anon, authenticated;

grant execute on function
  public.save_space_draft(text, jsonb), public.discard_draft(text),
  public.submit_draft(text), public.publish_draft(text, text), public.request_changes(text, text),
  public.list_pending_reviews(), public.can_transition(text, public.space_state, public.space_state),
  public.set_space_state(text, public.space_state, text), public.update_my_profile(jsonb),
  public.create_invite(text, text, public.app_role), public.claim_invite(), public.bootstrap_admin(),
  public.grant_role(text, public.app_role), public.revoke_role(text, public.app_role),
  public.revoke_access(text, text)
to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Storage. One private bucket. Paths are {ownerId}/{mediaId}/{file}. Files are served through
-- signed links, and a link can only be made for a file the caller could read as a media row.
-- ---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;

create function public.storage_object_visible(_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.media m
    where m.owner_id = split_part(_name, '/', 1) and m.id = split_part(_name, '/', 2)
      and public.space_is_visible(m.owner_id) and public.can_see_confidential(m.owner_id, m.confidentiality)
  ) or public.is_self(split_part(_name, '/', 1)) or public.is_staff()
$$;
grant execute on function public.storage_object_visible(text) to anon, authenticated;

create policy media_files_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'media' and public.storage_object_visible(name));
create policy media_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_self(split_part(name, '/', 1)));
create policy media_files_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_self(split_part(name, '/', 1)))
  with check (bucket_id = 'media' and public.is_self(split_part(name, '/', 1)));
create policy media_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_self(split_part(name, '/', 1)));
