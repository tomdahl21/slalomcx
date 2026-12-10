-- Test-only stand-ins for what Supabase provides and PGlite doesn't: the anon and authenticated
-- roles, auth.users and auth.uid(), and the storage tables. Never applied to a real project.
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
grant usage on schema public to anon, authenticated;

create schema auth;
create table auth.users (id uuid primary key, email text not null, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
