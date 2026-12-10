-- Inviting people from the app (ARCHITECTURE.md, decisions log: "Invites from the app").
--
-- A curator or admin enters a name, an address and a few details. invite_person creates the person
-- and their invite together. The app then asks Supabase Auth to email a one-time sign-in link to that
-- address, using the publishable key. There is no service key, so the app can't use Auth's admin invite.
--
-- That needs sign-ups switched on in Auth. hook_before_user_created keeps it invitation only: Auth runs
-- it before creating any account and refuses addresses with no open invite. Signing in still grants
-- nothing by itself; claim_invite does, once the address is confirmed.

-- Capability ids, as in src/content/capabilities.ts. A unit test keeps the two lists the same.
create function public.capability_ids() returns text[]
language sql immutable as $$
  select array['research', 'service-design', 'product-design', 'content-design', 'brand', 'cx-strategy',
    'accessibility', 'design-systems', 'prototyping', 'design-ops']
$$;

/** A slug from a name: lower case ascii letters and digits joined by single hyphens. */
create function public.slug_from(_text text) returns text
language sql immutable as $$
  select rtrim(left(btrim(regexp_replace(lower(coalesce(_text, '')), '[^a-z0-9]+', '-', 'g'), '-'), 60), '-')
$$;

/**
 * Creates a person and their invite. Staff only. Returns the invite as the app reads it.
 * `_slug` is the app's suggestion (it handles accents better); it's checked and made unique here.
 */
create function public.invite_person(
  _email text, _name text, _title text, _office text, _start_year int, _capabilities text[], _slug text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  addr text := lower(btrim(coalesce(_email, '')));
  base text;
  candidate text;
  n int := 1;
  pid text := 'p-' || substr(md5(gen_random_uuid()::text), 1, 10);
  inv public.invites;
begin
  perform public.require(public.is_staff(), 'Only a curator can invite people.');
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email address doesn''t look right.' using errcode = '22023';
  end if;
  if exists (select 1 from public.invites where email = addr and claimed_at is null) then
    raise exception 'That address already has an invite waiting.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.people p join auth.users u on u.id = p.user_id where lower(u.email) = addr
  ) then
    raise exception 'That address already has a panel.' using errcode = '22023';
  end if;
  if _capabilities is null or not (_capabilities <@ public.capability_ids()) then
    raise exception 'Choose what they do from the list.' using errcode = '22023';
  end if;

  base := coalesce(nullif(public.slug_from(coalesce(_slug, _name)), ''), pid);
  candidate := base;
  while exists (select 1 from public.people where slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;

  insert into public.people (id, slug, status, display_name, role, office, start_year, capabilities)
  values (pid, candidate, 'current', btrim(_name), btrim(_title), btrim(_office), _start_year,
    (select array_agg(distinct c order by c) from unnest(_capabilities) c));
  insert into public.invites (email, person_id, role, created_by)
  values (addr, pid, 'member', auth.uid()) returning * into inv;
  perform public.audit('invite', pid, 'invite:created');

  return jsonb_build_object('id', inv.id, 'email', inv.email, 'personId', pid, 'displayName', btrim(_name),
    'slug', candidate, 'createdAt', to_jsonb(inv.created_at));
end
$$;

/** Every invite, newest first. Staff only: anyone else gets nothing. */
create function public.list_invites() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', i.id, 'email', i.email, 'personId', i.person_id, 'displayName', p.display_name, 'slug', p.slug,
    'createdAt', to_jsonb(i.created_at), 'claimedAt', to_jsonb(i.claimed_at)))
  from public.invites i join public.people p on p.id = i.person_id
  where public.is_staff()
  order by i.created_at desc, i.id
$$;

/**
 * Takes back an invite nobody has used. The person it created goes too, unless someone signed in as
 * them, they're seed data, or another invite points at them.
 */
create function public.cancel_invite(_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites;
begin
  perform public.require(public.is_staff(), 'Only a curator can cancel an invite.');
  select * into inv from public.invites where id = _id for update;
  if not found then raise exception 'That invite doesn''t exist.' using errcode = 'P0002'; end if;
  if inv.claimed_at is not null then
    raise exception 'They''ve already signed in, so the invite can''t be cancelled.' using errcode = '22023';
  end if;
  delete from public.invites where id = _id;
  delete from public.people p
  where p.id = inv.person_id and p.user_id is null and not p.is_test
    and not exists (select 1 from public.invites where person_id = p.id);
  perform public.audit('invite', inv.person_id, 'invite:cancelled');
end
$$;

/**
 * Supabase Auth's "before user created" hook. Switch it on in Authentication, Hooks (docs/SETUP.md).
 * Only addresses with an open invite, or the bootstrap admin's, get an account.
 */
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  addr text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if addr <> '' and (
    exists (select 1 from public.invites where email = addr and claimed_at is null)
    or exists (select 1 from public.admin_bootstrap where email = addr)
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'This address doesn''t have an invite. Ask a curator to invite it.'));
end
$$;

revoke execute on function
  public.invite_person(text, text, text, text, int, text[], text), public.list_invites(),
  public.cancel_invite(uuid), public.hook_before_user_created(jsonb),
  public.capability_ids(), public.slug_from(text)
from public, anon, authenticated;

grant execute on function
  public.invite_person(text, text, text, text, int, text[], text), public.list_invites(), public.cancel_invite(uuid)
to authenticated;

-- Auth calls the hook as supabase_auth_admin. Reading the tables happens as the function's owner.
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
