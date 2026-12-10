-- Reads and writes that need more than a row policy. Every function here checks its caller.
--
-- Errors the app maps (src/lib/repo/supabase.ts):
--   42501  permission       -> PermissionError
--   P0002  not found        -> NotFoundError
--   P0001  'publish_blocked' with the issues as JSON in DETAIL -> PublishBlockedError
--   22023  invalid document, the problems in DETAIL

-- ---------------------------------------------------------------------------------------------
-- Shapes the app reads. JSON in the app's own field names, so the repository just validates it.
-- ---------------------------------------------------------------------------------------------

/** A person as the caller may see them. Mirrors viewPerson: hidden fields are absent, not blank. */
create function public.person_view(_p public.people) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  full_view boolean := public.is_self(_p.id) or public.is_staff();
  v jsonb;
begin
  v := jsonb_build_object(
    'id', _p.id, 'slug', _p.slug, 'status', _p.status, 'displayName', _p.display_name, 'role', _p.role,
    'capabilities', to_jsonb(_p.capabilities), 'visibility', _p.visibility);
  if full_view or (_p.visibility ->> 'office')::boolean then v := v || jsonb_build_object('office', _p.office); end if;
  if full_view or (_p.visibility ->> 'years')::boolean then
    v := v || jsonb_build_object('startYear', _p.start_year);
    if _p.end_year is not null then v := v || jsonb_build_object('endYear', _p.end_year); end if;
  end if;
  if (full_view or (_p.visibility ->> 'photo')::boolean) and _p.photo_media_id is not null then
    v := v || jsonb_build_object('photoMediaId', _p.photo_media_id);
  end if;
  if full_view then
    v := v || coalesce((select jsonb_build_object('spaceState', state) from public.spaces where person_id = _p.id), '{}');
  end if;
  return v;
end
$$;

create function public.list_people() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select public.person_view(p) from public.people p where public.space_is_visible(p.id) order by p.id
$$;

create function public.get_person_by_slug(_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.person_view(p) from public.people p where p.slug = _slug and public.space_is_visible(p.id)
$$;

create function public.space_json(_person text, _version int, _state public.space_state, _theme jsonb,
  _placement text, _blocks jsonb, _updated timestamptz, _published timestamptz) returns jsonb
language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'personId', _person, 'version', _version, 'state', _state, 'theme', _theme, 'placement', _placement,
    'blocks', _blocks, 'updatedAt', to_jsonb(_updated), 'publishedAt', to_jsonb(_published)))
$$;

/**
 * The live space for the caller. Blocks the caller may not see are taken out here, on the server:
 * work blocks for works they can't see, media they can't see, unapproved colleague notes.
 */
create function public.get_space(_person text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s public.spaces;
  privileged boolean := public.is_self(_person) or public.is_staff();
  out_blocks jsonb := '[]';
  b jsonb;
  kept jsonb;
begin
  select * into s from public.spaces where person_id = _person;
  if not found or not (privileged or s.state = 'published') then return null; end if;
  for b in select * from jsonb_array_elements(s.blocks) loop
    if b ->> 'type' = 'work' and exists (
      select 1 from public.works w
      where w.id = b ->> 'workId' and w.owner_id = _person and not public.can_see_confidential(w.owner_id, w.confidentiality)
    ) then continue; end if;
    if b ->> 'type' = 'colleagueNote' and not (b -> 'approved')::boolean and not privileged then continue; end if;
    if b ->> 'type' = 'media' then
      -- Keep the owner's order: a pile or a lens depends on it.
      select coalesce(jsonb_agg(to_jsonb(x.mid) order by x.n), '[]') into kept
      from jsonb_array_elements_text(b -> 'mediaIds') with ordinality as x(mid, n)
      where not exists (
        select 1 from public.media m
        where m.id = x.mid and m.owner_id = _person and not public.can_see_confidential(m.owner_id, m.confidentiality)
      );
      if jsonb_array_length(kept) = 0 then continue; end if;
      b := jsonb_set(b, '{mediaIds}', kept);
    end if;
    if b ->> 'type' in ('portrait', 'object', 'sketch') and exists (
      select 1 from public.media m
      where m.id = b ->> 'mediaId' and m.owner_id = _person and not public.can_see_confidential(m.owner_id, m.confidentiality)
    ) then continue; end if;
    out_blocks := out_blocks || jsonb_build_array(b);
  end loop;
  return public.space_json(s.person_id, s.version, s.state, s.theme, s.placement, out_blocks, s.updated_at, s.published_at);
end
$$;

create function public.get_draft(_person text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.space_json(d.person_id, d.version, d.state, d.theme, d.placement, d.blocks, d.updated_at, null)
  from public.space_drafts d
  where d.person_id = _person and (public.is_self(_person) or public.is_staff())
$$;

-- ---------------------------------------------------------------------------------------------
-- Drafts and review
-- ---------------------------------------------------------------------------------------------

create function public.require(_ok boolean, _message text) returns void
language plpgsql immutable as $$
begin
  if not coalesce(_ok, false) then raise exception '%', _message using errcode = '42501'; end if;
end
$$;

create function public.save_space_draft(_person text, _space jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  problems text[];
  existing public.space_state;
begin
  perform public.require(public.is_self(_person), 'You can only edit your own space.');
  perform public.require(_space ->> 'personId' = _person, 'That space belongs to someone else.');
  problems := public.space_doc_problems((_space ->> 'version')::int, _space -> 'theme', _space ->> 'placement', _space -> 'blocks');
  if cardinality(problems) > 0 then
    raise exception 'That space isn''t valid.' using errcode = '22023', detail = to_jsonb(problems)::text;
  end if;
  select state into existing from public.space_drafts where person_id = _person;
  -- Editing never changes the published panel. A draft in review stays in review.
  insert into public.space_drafts (person_id, version, state, theme, placement, blocks, updated_at)
  values (_person, (_space ->> 'version')::int,
    case when existing in ('in_review', 'changes_requested') then existing else 'draft' end,
    _space -> 'theme', _space ->> 'placement', _space -> 'blocks', now())
  on conflict (person_id) do update set
    version = excluded.version, state = excluded.state, theme = excluded.theme,
    placement = excluded.placement, blocks = excluded.blocks, updated_at = excluded.updated_at;
end
$$;

create function public.discard_draft(_person text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require(public.is_self(_person), 'You can only edit your own space.');
  delete from public.space_drafts where person_id = _person;
end
$$;

create function public.raise_if_blocked(_person text, _blocks jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare
  issues jsonb;
begin
  select coalesce(jsonb_agg(i), '[]') into issues from public.publish_issues(_person, _blocks) as i;
  if jsonb_array_length(issues) > 0 then
    raise exception 'publish_blocked' using errcode = 'P0001', detail = issues::text;
  end if;
end
$$;

create function public.submit_draft(_person text) returns void
language plpgsql security definer set search_path = public as $$
declare
  d public.space_drafts;
begin
  perform public.require(public.is_self(_person), 'You can only send your own space.');
  select * into d from public.space_drafts where person_id = _person for update;
  if not found then raise exception 'There''s no draft to send.' using errcode = 'P0002'; end if;
  perform public.raise_if_blocked(_person, d.blocks);
  update public.space_drafts set state = 'in_review', updated_at = now() where person_id = _person;
  perform public.audit('space', _person, 'draft:' || d.state || '->in_review');
end
$$;

create function public.cannot_review_own(_person text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require(public.is_staff(), 'Only a curator can do that.');
  perform public.require(_person is distinct from public.current_person_id(), 'A curator can''t review their own panel.');
end
$$;

create function public.publish_draft(_person text, _note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  d public.space_drafts;
begin
  perform public.cannot_review_own(_person);
  select * into d from public.space_drafts where person_id = _person for update;
  perform public.require(found and d.state = 'in_review', 'There''s nothing waiting for review.');
  perform public.raise_if_blocked(_person, d.blocks);
  insert into public.spaces (person_id, version, state, theme, placement, blocks, updated_at, published_at)
  values (_person, d.version, 'published', d.theme, d.placement, d.blocks, now(), now())
  on conflict (person_id) do update set
    version = excluded.version, state = 'published', theme = excluded.theme, placement = excluded.placement,
    blocks = excluded.blocks, updated_at = now(), published_at = now();
  delete from public.space_drafts where person_id = _person;
  perform public.audit('space', _person, 'draft:in_review->published', _note);
end
$$;

create function public.request_changes(_person text, _note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  d public.space_drafts;
begin
  perform public.cannot_review_own(_person);
  perform public.require(length(btrim(coalesce(_note, ''))) > 0, 'Say what to change.');
  select * into d from public.space_drafts where person_id = _person for update;
  perform public.require(found and d.state = 'in_review', 'There''s nothing waiting for review.');
  update public.space_drafts set state = 'changes_requested' where person_id = _person;
  perform public.audit('space', _person, 'draft:in_review->changes_requested', _note);
end
$$;

create function public.list_pending_reviews() returns setof text
language sql stable security definer set search_path = public as $$
  select person_id from public.space_drafts
  where state = 'in_review' and public.is_staff() and person_id is distinct from public.current_person_id()
  order by updated_at
$$;

/** Mirrors canTransition in src/lib/permissions. A policy test checks every combination agrees. */
create function public.can_transition(_owner text, _from public.space_state, _to public.space_state) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member()
    and _from is distinct from _to
    and not (_to = 'published' and _owner = public.current_person_id())
    and not (_to = 'published' and _from not in ('in_review', 'taken_down'))
    and not (_to = 'changes_requested' and _from <> 'in_review')
    and (
      public.is_staff()
      or (_owner = public.current_person_id() and _to in ('in_review', 'draft', 'taken_down'))
    )
$$;

/** State changes on the live panel: takedowns, restores, the owner pulling their panel. */
create function public.set_space_state(_person text, _to public.space_state, _note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.spaces;
begin
  select * into s from public.spaces where person_id = _person for update;
  if not found then raise exception 'Not found.' using errcode = 'P0002'; end if;
  perform public.require(public.can_transition(_person, s.state, _to), 'You can''t make that change.');
  update public.spaces
  set state = _to, updated_at = now(), published_at = case when _to = 'published' then now() else published_at end
  where person_id = _person;
  perform public.audit('space', _person, 'state:' || s.state || '->' || _to, _note);
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Profile
-- ---------------------------------------------------------------------------------------------

/** What a person may change about themselves. Status, slug and capabilities stay with admins. */
create function public.update_my_profile(_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me text := public.current_person_id();
  k text;
  p public.people;
begin
  perform public.require(public.is_member(), 'You can only change your own details.');
  for k in select jsonb_object_keys(_patch) loop
    perform public.require(k = any (array['displayName', 'role', 'office', 'startYear', 'visibility', 'photoMediaId']),
      'You can''t change ' || k || '.');
  end loop;
  if _patch ? 'photoMediaId' and jsonb_typeof(_patch -> 'photoMediaId') = 'string' then
    perform public.require(
      exists (select 1 from public.media where id = _patch ->> 'photoMediaId' and owner_id = me),
      'That photo belongs to someone else.');
  end if;
  update public.people set
    display_name = coalesce(_patch ->> 'displayName', display_name),
    role = coalesce(_patch ->> 'role', role),
    office = coalesce(_patch ->> 'office', office),
    start_year = coalesce((_patch ->> 'startYear')::int, start_year),
    visibility = coalesce(_patch -> 'visibility', visibility),
    photo_media_id = case when _patch ? 'photoMediaId' then _patch ->> 'photoMediaId' else photo_media_id end
  where id = me
  returning * into p;
  return public.person_view(p);
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Invites and roles
-- ---------------------------------------------------------------------------------------------

/** The caller's address, only if they've confirmed it. */
create function public.confirmed_email() returns text
language sql stable security definer set search_path = public as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;

create function public.create_invite(_email text, _person text, _role public.app_role default 'member') returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  perform public.require(public.is_staff(), 'Only a curator can invite people.');
  insert into public.invites (email, person_id, role, created_by)
  values (lower(btrim(_email)), _person, _role, auth.uid()) returning invites.id into new_id;
  perform public.audit('invite', _person, 'invite:created');
  return new_id;
end
$$;

/**
 * First sign-in. Matches an open invite to the caller's confirmed email, links them to their person
 * and grants the invite's role. Returns the person id, or null if there's nothing to claim.
 */
create function public.claim_invite() returns text
language plpgsql security definer set search_path = public as $$
declare
  my_email text := public.confirmed_email();
  inv public.invites;
  linked uuid;
begin
  if my_email is null then return null; end if;
  select * into inv from public.invites i where i.email = my_email and i.claimed_at is null for update;
  if not found then return null; end if;
  select user_id into linked from public.people where id = inv.person_id for update;
  perform public.require(linked is null or linked = auth.uid(), 'This person is already linked to another account.');
  update public.people set user_id = auth.uid() where id = inv.person_id;
  insert into public.user_roles (user_id, role) values (auth.uid(), inv.role) on conflict do nothing;
  update public.invites set claimed_at = now(), claimed_by = auth.uid() where id = inv.id;
  perform public.audit('invite', inv.person_id, 'invite:claimed');
  return inv.person_id;
end
$$;

/** Makes the caller the first admin, once, if their confirmed email is in admin_bootstrap. */
create function public.bootstrap_admin() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.user_roles where role = 'admin') then return false; end if;
  if not exists (select 1 from public.admin_bootstrap where email = public.confirmed_email()) then return false; end if;
  insert into public.user_roles (user_id, role) values (auth.uid(), 'admin'), (auth.uid(), 'member') on conflict do nothing;
  perform public.audit('role', auth.uid()::text, 'role:bootstrap-admin');
  return true;
end
$$;

create function public.grant_role(_person text, _role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  perform public.require(public.has_role('admin'), 'Only an admin can change roles.');
  select user_id into uid from public.people where id = _person;
  if uid is null then raise exception 'That person hasn''t signed in yet.' using errcode = 'P0002'; end if;
  insert into public.user_roles (user_id, role) values (uid, _role) on conflict do nothing;
  perform public.audit('role', _person, 'role:+' || _role);
end
$$;

create function public.revoke_role(_person text, _role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  perform public.require(public.has_role('admin'), 'Only an admin can change roles.');
  perform public.require(not (_role = 'admin' and _person = public.current_person_id()), 'An admin can''t remove their own admin role.');
  select user_id into uid from public.people where id = _person;
  delete from public.user_roles where user_id = uid and role = _role;
  perform public.audit('role', _person, 'role:-' || _role);
end
$$;

/** The quick way out (ARCHITECTURE.md): remove every right a person has and take their panel down. */
create function public.revoke_access(_person text, _note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  perform public.require(public.has_role('admin'), 'Only an admin can remove access.');
  perform public.require(_person is distinct from public.current_person_id(), 'An admin can''t remove their own access.');
  select user_id into uid from public.people where id = _person;
  if uid is not null then delete from public.user_roles where user_id = uid; end if;
  update public.spaces set state = 'taken_down', updated_at = now() where person_id = _person;
  perform public.audit('person', _person, 'access:revoked', _note);
end
$$;
