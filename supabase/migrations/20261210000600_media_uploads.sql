-- Uploads (MEDIA.md). Files go straight to the private 'media' bucket at {ownerId}/{mediaId}/{file},
-- and a media row records them as paths, written storage://media/<path>, never as links.
--
-- What a curator checked has to stay what visitors see. So once a media row is past 'uploading', its
-- files and the paths that point at them can't change, and files can only be added to a row that's
-- still uploading. Replacing an image makes a new media row, which is new to review.

/** Paths a media row may point at: inside its own folder, written storage://media/{owner}/{id}/... */
create function public.media_path_ok(_owner text, _id text, _url text) returns boolean
language sql immutable as $$
  select _url is null or starts_with(_url, 'storage://media/' || _owner || '/' || _id || '/')
$$;

create function public.media_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  u text;
begin
  -- Only app users. Seeds and admin scripts in the SQL editor run without a signed-in user.
  if auth.uid() is null then return new; end if;

  if not starts_with(new.original_key, new.owner_id || '/' || new.id || '/') then
    raise exception 'Media files belong in the owner''s own folder.' using errcode = '42501';
  end if;
  for u in
    select r ->> 'url' from jsonb_array_elements(new.renditions) r
    union all select new.poster union all select new.scrub_url
    union all select jsonb_array_elements_text(coalesce(new.frames, '[]'))
    union all select c ->> 'url' from jsonb_array_elements(coalesce(new.captions, '[]')) c
  loop
    if not public.media_path_ok(new.owner_id, new.id, u) then
      raise exception 'Media files belong in the owner''s own folder.' using errcode = '42501';
    end if;
  end loop;

  if tg_op = 'UPDATE' and old.status <> 'uploading' then
    if new.status = 'uploading' then
      raise exception 'A finished upload can''t start again. Add the file as new media.' using errcode = '42501';
    end if;
    if (new.owner_id, new.kind, new.original_key, new.renditions, new.poster, new.scrub_url, new.frames,
        new.duration_sec, new.blur_data_url, new.bytes)
       is distinct from
       (old.owner_id, old.kind, old.original_key, old.renditions, old.poster, old.scrub_url, old.frames,
        old.duration_sec, old.blur_data_url, old.bytes) then
      raise exception 'The files of finished media can''t change. Add the new file as new media.' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;

create trigger media_guard before insert or update on public.media
  for each row execute function public.media_guard();

-- Storage: add files only to your own media that's still uploading. Captions can be added later.
-- No updates at all, so a file can't be swapped once it's there.
drop policy media_files_insert on storage.objects;
drop policy media_files_update on storage.objects;

create function public.can_add_media_file(_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_self(split_part(_name, '/', 1)) and exists (
    select 1 from public.media m
    where m.owner_id = split_part(_name, '/', 1) and m.id = split_part(_name, '/', 2)
      and (m.status = 'uploading' or split_part(_name, '/', 3) like 'captions-%')
  )
$$;

create policy media_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.can_add_media_file(name));

-- The bucket's own limits, a backstop behind the app's. Video sizes are allowed for later.
update storage.buckets set
  file_size_limit = 524288000,
  allowed_mime_types = array[
    'image/webp', 'image/jpeg', 'image/png', 'image/avif', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime', 'text/vtt'
  ]
where id = 'media';

revoke execute on function public.media_path_ok(text, text, text), public.media_guard(),
  public.can_add_media_file(text) from public, anon, authenticated;
grant execute on function public.can_add_media_file(text) to authenticated;
