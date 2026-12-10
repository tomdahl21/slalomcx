-- When an update needs a curator, and what visitors are held to. Mirrors src/lib/review.ts, and the
-- parity test checks the two agree.
--
-- A person's first publish is always checked. After that, submit_draft publishes straight away unless
-- the draft adds images or video a curator hasn't seen, adds a project a curator hasn't seen, or makes
-- a checked item more visible than when it was checked.
--
-- Works and media save straight to their tables, so the same record of what was checked also limits
-- what visitors see: an item saved since the last check stays hidden from everyone but the owner and
-- staff until a curator publishes a panel that uses it.

create table public.reviewed_items (
  person_id public.app_id not null references public.people (id) on delete cascade,
  kind text not null check (kind in ('work', 'media')),
  item_id text not null,
  -- How visible it was when it was checked.
  confidentiality public.confidentiality not null,
  primary key (person_id, kind, item_id)
);
alter table public.reviewed_items enable row level security;
revoke all on public.reviewed_items from anon, authenticated;
-- No grants and no policies: only the functions below read or write it.

/** The works and media a space shows. Mirrors itemsOf. */
create function public.space_items(_person text, _theme jsonb, _blocks jsonb)
returns table (kind text, item_id text)
language sql stable security definer set search_path = public as $$
  select 'media', mid from jsonb_array_elements(_blocks) as b(v), unnest(public.block_media_ids(b.v)) as mid
  union
  select 'work', b.v ->> 'workId' from jsonb_array_elements(_blocks) as b(v) where b.v ->> 'type' = 'work'
  union
  select 'media', mid
  from jsonb_array_elements(_blocks) as b(v)
  join public.works w on w.id = b.v ->> 'workId' and w.owner_id = _person
  cross join unnest(w.media_ids) as mid
  where b.v ->> 'type' = 'work'
  union
  select 'media', _theme -> 'background' ->> 'mediaId' where _theme -> 'background' ->> 'mediaId' is not null
$$;

/** After a curator publishes: everything the panel shows is checked, at its current visibility. */
create function public.record_checked(_person text, _theme jsonb, _blocks jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.reviewed_items (person_id, kind, item_id, confidentiality)
  select _person, i.kind, i.item_id, coalesce(w.confidentiality, m.confidentiality)
  from public.space_items(_person, _theme, _blocks) i
  left join public.works w on i.kind = 'work' and w.id = i.item_id and w.owner_id = _person
  left join public.media m on i.kind = 'media' and m.id = i.item_id and m.owner_id = _person
  where coalesce(w.confidentiality, m.confidentiality) is not null
  on conflict (person_id, kind, item_id) do update set confidentiality = excluded.confidentiality
$$;

/** Why a draft needs a curator, as [{code, id}]. Empty means it can go live. Mirrors reviewReasons. */
create function public.review_reasons_for(_person text, _state public.space_state, _theme jsonb, _blocks jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  live public.spaces;
  reasons jsonb := '[]';
  r record;
begin
  select * into live from public.spaces where person_id = _person;
  if not found or live.published_at is null then return '[{"code": "first"}]'; end if;
  if live.state <> 'published' then reasons := reasons || '[{"code": "not_live"}]'; end if;
  if _state = 'changes_requested' then reasons := reasons || '[{"code": "changes_requested"}]'; end if;
  for r in
    select i.kind, i.item_id, coalesce(w.confidentiality, m.confidentiality) as now, ri.confidentiality as checked
    from public.space_items(_person, _theme, _blocks) i
    left join public.works w on i.kind = 'work' and w.id = i.item_id and w.owner_id = _person
    left join public.media m on i.kind = 'media' and m.id = i.item_id and m.owner_id = _person
    left join public.reviewed_items ri on ri.person_id = _person and ri.kind = i.kind and ri.item_id = i.item_id
  loop
    if r.checked is null then
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', case r.kind when 'work' then 'new_work' else 'new_media' end, 'id', r.item_id));
    elsif r.now is not null and public.conf_rank(r.now) < public.conf_rank(r.checked) then
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'more_visible', 'id', r.item_id));
    end if;
  end loop;
  return reasons;
end
$$;

create function public.review_reasons(_person text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d public.space_drafts;
begin
  perform public.require(public.is_self(_person) or public.is_staff(), 'You can only check your own panel.');
  select * into d from public.space_drafts where person_id = _person;
  if not found then return '[]'; end if;
  return public.review_reasons_for(_person, d.state, d.theme, d.blocks);
end
$$;

/**
 * Can the caller see this work or media item? Mirrors canSeeChecked. The owner and staff see
 * everything. Everyone else sees only checked items, at the stricter of their visibility now and when
 * checked. A person's current profile photo follows the plain rule: profile details go live without review.
 */
create function public.item_visible(_kind text, _id text, _owner text, _c public.confidentiality) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_self(_owner) or public.is_staff() or case
    when _kind = 'media' and exists (select 1 from public.people where id = _owner and photo_media_id = _id)
      then _c <> 'internal' or public.is_member()
    else coalesce((
      select (case when public.conf_rank(_c) >= public.conf_rank(r.confidentiality) then _c else r.confidentiality end)
          <> 'internal' or public.is_member()
      from public.reviewed_items r
      where r.person_id = _owner and r.kind = _kind and r.item_id = _id
    ), false)
  end
$$;

-- ---------------------------------------------------------------------------------------------
-- Submitting: straight to live when nothing needs a check. Returns 'published' or 'in_review'.
-- ---------------------------------------------------------------------------------------------

drop function public.submit_draft(text);
create function public.submit_draft(_person text) returns text
language plpgsql security definer set search_path = public as $$
declare
  d public.space_drafts;
begin
  perform public.require(public.is_self(_person), 'You can only send your own space.');
  select * into d from public.space_drafts where person_id = _person for update;
  if not found then raise exception 'There''s no draft to send.' using errcode = 'P0002'; end if;
  perform public.raise_if_blocked(_person, d.blocks);
  if jsonb_array_length(public.review_reasons_for(_person, d.state, d.theme, d.blocks)) = 0 then
    update public.spaces set
      version = d.version, state = 'published', theme = d.theme, placement = d.placement, blocks = d.blocks,
      updated_at = now(), published_at = now()
    where person_id = _person;
    delete from public.space_drafts where person_id = _person;
    perform public.audit('space', _person, 'draft:' || d.state || '->published', 'Nothing new to check.');
    return 'published';
  end if;
  update public.space_drafts set state = 'in_review', updated_at = now() where person_id = _person;
  perform public.audit('space', _person, 'draft:' || d.state || '->in_review');
  return 'in_review';
end
$$;

create or replace function public.publish_draft(_person text, _note text default null) returns void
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
  perform public.record_checked(_person, d.theme, d.blocks);
  perform public.audit('space', _person, 'draft:in_review->published', _note);
end
$$;

create or replace function public.set_space_state(_person text, _to public.space_state, _note text default null)
returns void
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
  -- Only staff can put a panel back up, so that counts as a check.
  if _to = 'published' then perform public.record_checked(_person, s.theme, s.blocks); end if;
  perform public.audit('space', _person, 'state:' || s.state || '->' || _to, _note);
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Reads: visitors are held to what was checked.
-- ---------------------------------------------------------------------------------------------

create or replace function public.get_space(_person text) returns jsonb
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
      where w.id = b ->> 'workId' and w.owner_id = _person
        and not public.item_visible('work', w.id, w.owner_id, w.confidentiality)
    ) then continue; end if;
    if b ->> 'type' = 'colleagueNote' and not (b -> 'approved')::boolean and not privileged then continue; end if;
    if b ->> 'type' = 'media' then
      -- Keep the owner's order: a pile or a lens depends on it.
      select coalesce(jsonb_agg(to_jsonb(x.mid) order by x.n), '[]') into kept
      from jsonb_array_elements_text(b -> 'mediaIds') with ordinality as x(mid, n)
      where not exists (
        select 1 from public.media m
        where m.id = x.mid and m.owner_id = _person
          and not public.item_visible('media', m.id, m.owner_id, m.confidentiality)
      );
      if jsonb_array_length(kept) = 0 then continue; end if;
      b := jsonb_set(b, '{mediaIds}', kept);
    end if;
    if b ->> 'type' in ('portrait', 'object', 'sketch') and exists (
      select 1 from public.media m
      where m.id = b ->> 'mediaId' and m.owner_id = _person
        and not public.item_visible('media', m.id, m.owner_id, m.confidentiality)
    ) then continue; end if;
    out_blocks := out_blocks || jsonb_build_array(b);
  end loop;
  return public.space_json(s.person_id, s.version, s.state, s.theme, s.placement, out_blocks, s.updated_at, s.published_at);
end
$$;

drop policy works_read on public.works;
create policy works_read on public.works for select to anon, authenticated
  using (public.space_is_visible(owner_id) and public.item_visible('work', id, owner_id, confidentiality));

drop policy media_read on public.media;
create policy media_read on public.media for select to anon, authenticated
  using (public.space_is_visible(owner_id) and public.item_visible('media', id, owner_id, confidentiality));

create or replace function public.storage_object_visible(_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.media m
    where m.owner_id = split_part(_name, '/', 1) and m.id = split_part(_name, '/', 2)
      and public.space_is_visible(m.owner_id) and public.item_visible('media', m.id, m.owner_id, m.confidentiality)
  ) or public.is_self(split_part(_name, '/', 1)) or public.is_staff()
$$;

-- New functions start with execute granted to everyone. Take it back, then grant what's needed.
revoke execute on function
  public.space_items(text, jsonb, jsonb), public.record_checked(text, jsonb, jsonb),
  public.review_reasons_for(text, public.space_state, jsonb, jsonb), public.review_reasons(text),
  public.item_visible(text, text, text, public.confidentiality), public.submit_draft(text)
from public, anon, authenticated;

-- Policies call item_visible as the caller. It only answers yes or no about one item.
grant execute on function public.item_visible(text, text, text, public.confidentiality) to anon, authenticated;
grant execute on function public.submit_draft(text), public.review_reasons(text) to authenticated;
