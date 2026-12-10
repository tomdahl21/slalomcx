-- Open Studio: core tables and the helpers policies are built on.
--
-- Rules this schema keeps (ARCHITECTURE.md, Identity and permissions):
--   * Signing in grants nothing. Rights come from an invite matched to a confirmed email, which
--     creates rows in user_roles. Roles never live on a row a user can edit.
--   * There is no service role key. Anything that has to step around row-level security is a
--     security definer function in this schema that checks the caller itself.
--   * internal works and media never reach anyone without a role.
--
-- Ids are the app's own text ids (p01, w-..., m-...) so the JSON repository, the seed and the
-- database agree. Auth users are linked to people when an invite is claimed.

create type public.app_role as enum ('member', 'trusted', 'curator', 'confidentiality_reviewer', 'admin');
create type public.space_state as enum ('draft', 'in_review', 'changes_requested', 'published', 'taken_down');
create type public.confidentiality as enum ('public', 'anonymized', 'internal');

create domain public.app_id as text check (value ~ '^[a-z0-9][a-z0-9-]{0,63}$');

-- ---------------------------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------------------------

create table public.people (
  id public.app_id primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  status text not null check (status in ('current', 'alumni')),
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  role text not null check (length(btrim(role)) between 1 and 160),
  office text not null check (length(btrim(office)) between 1 and 80),
  start_year int not null check (start_year between 2001 and 2100),
  end_year int check (end_year between 2001 and 2100),
  capabilities text[] not null check (cardinality(capabilities) between 1 and 8),
  photo_media_id public.app_id,
  visibility jsonb not null default '{"photo": true, "office": true, "years": true}',
  -- Set when this person's invite is claimed. Never set by the person.
  user_id uuid unique references auth.users (id) on delete set null,
  -- Fictional seed people and persona accounts. Removed by a migration before launch.
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  check ((status = 'alumni') = (end_year is not null)),
  check (end_year is null or end_year >= start_year),
  check (
    jsonb_typeof(visibility -> 'photo') = 'boolean'
    and jsonb_typeof(visibility -> 'office') = 'boolean'
    and jsonb_typeof(visibility -> 'years') = 'boolean'
  )
);

-- ---------------------------------------------------------------------------------------------
-- Roles and invites
-- ---------------------------------------------------------------------------------------------

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  person_id public.app_id not null references public.people (id) on delete cascade,
  role public.app_role not null default 'member' check (role in ('member', 'trusted')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  claimed_by uuid references auth.users (id) on delete set null
);
-- One open invite per address.
create unique index invites_one_open_per_email on public.invites (email) where claimed_at is null;

-- Who may make themselves the first admin. Empty in the repo: the owner adds their own address in
-- the Supabase SQL editor, claims admin once with bootstrap_admin(), and the row can then be deleted.
create table public.admin_bootstrap (email text primary key check (email = lower(btrim(email))));

-- ---------------------------------------------------------------------------------------------
-- Media, works, spaces
-- ---------------------------------------------------------------------------------------------

create table public.media (
  id public.app_id primary key,
  owner_id public.app_id not null references public.people (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'audio')),
  status text not null check (status in ('uploading', 'processing', 'ready', 'failed')),
  failure_reason text,
  original_key text not null check (length(original_key) > 0),
  renditions jsonb not null default '[]' check (jsonb_typeof(renditions) = 'array'),
  poster text,
  scrub_url text,
  frames jsonb check (frames is null or jsonb_typeof(frames) = 'array'),
  duration_sec numeric check (duration_sec is null or duration_sec > 0),
  focal jsonb,
  blur_data_url text,
  dominant_colors jsonb check (dominant_colors is null or jsonb_typeof(dominant_colors) = 'array'),
  alt text check (alt is null or length(btrim(alt)) between 1 and 400),
  decorative boolean,
  has_speech boolean,
  captions jsonb check (captions is null or jsonb_typeof(captions) = 'array'),
  confidentiality public.confidentiality not null,
  bytes bigint not null default 0 check (bytes >= 0),
  created_at timestamptz not null default now(),
  check (status <> 'failed' or failure_reason is not null),
  check (kind = 'video' or (poster is null and scrub_url is null and frames is null))
);
create index media_owner on public.media (owner_id);

alter table public.people
  add constraint people_photo_fk foreign key (photo_media_id) references public.media (id) on delete set null;

create table public.works (
  id public.app_id primary key,
  owner_id public.app_id not null references public.people (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  year int not null check (year between 2001 and 2100),
  role text not null check (length(btrim(role)) between 1 and 120),
  outcome text not null check (length(btrim(outcome)) between 1 and 600),
  why_proud text not null check (length(btrim(why_proud)) between 1 and 800),
  media_ids text[] not null default '{}' check (cardinality(media_ids) <= 12),
  confidentiality public.confidentiality not null,
  client_label text check (client_label is null or length(btrim(client_label)) between 1 and 80),
  collaborators text[] not null default '{}',
  check (confidentiality <> 'anonymized' or client_label is not null),
  check (not (owner_id = any (collaborators)))
);
create index works_owner on public.works (owner_id);

-- The published panel. Drafts live apart (space_drafts) so visitors keep seeing this while the
-- owner edits and a curator reviews. Validation is added in the functions migration.
create table public.spaces (
  person_id public.app_id primary key references public.people (id) on delete cascade,
  version int not null,
  state public.space_state not null,
  theme jsonb not null,
  placement text not null check (placement in ('stack', 'free')),
  blocks jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (state <> 'published' or published_at is not null)
);

create table public.space_drafts (
  person_id public.app_id primary key references public.people (id) on delete cascade,
  version int not null,
  state public.space_state not null default 'draft' check (state in ('draft', 'in_review', 'changes_requested')),
  theme jsonb not null,
  placement text not null check (placement in ('stack', 'free')),
  blocks jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table public.answer_themes (
  id public.app_id primary key,
  name text not null check (length(btrim(name)) between 1 and 80)
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id text not null,
  subject_type text not null,
  subject_id text not null,
  action text not null,
  at timestamptz not null default now(),
  note text check (note is null or length(note) <= 1000)
);
create index audit_subject on public.audit_events (subject_id, at);

-- ---------------------------------------------------------------------------------------------
-- Helpers. Security definer so policies can call them without recursing into each other's RLS.
-- Each reads only what it needs about the caller.
-- ---------------------------------------------------------------------------------------------

create function public.current_person_id() returns text
language sql stable security definer set search_path = public as $$
  select id from public.people where user_id = auth.uid() and auth.uid() is not null
$$;

create function public.has_role(_role public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = _role)
$$;

/** Invited: holds any role. An account without an invite is treated like a visitor. */
create function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid())
    and public.current_person_id() is not null
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('curator') or public.has_role('admin')
$$;

create function public.is_self(_person text) returns boolean
language sql stable security definer set search_path = public as $$
  select _person is not null and _person = public.current_person_id() and public.is_member()
$$;

/** Mirrors canSeeSpace and the JSON repository's rule for people with no space yet. */
create function public.space_is_visible(_person text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_self(_person) or public.is_staff()
    or exists (select 1 from public.spaces where person_id = _person and state = 'published')
$$;

/** Mirrors canSeeWork and canSeeMedia: internal only reaches invited, signed-in people. */
create function public.can_see_confidential(_owner text, _c public.confidentiality) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_self(_owner) or public.is_staff() or _c <> 'internal' or public.is_member()
$$;

create function public.audit(_subject_type text, _subject text, _action text, _note text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_events (actor_id, subject_type, subject_id, action, note)
  values (coalesce(public.current_person_id(), auth.uid()::text, 'system'), _subject_type, _subject, _action, _note)
$$;
