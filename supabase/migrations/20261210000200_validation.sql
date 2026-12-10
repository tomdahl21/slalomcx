-- Space validation in the database. The app validates with Zod before every write. This checks
-- again, because a client can't be trusted: blocks are data, never HTML or scripts, links go only
-- to allowed sites, and a theme that fails contrast can't be stored.
--
-- The lists here mirror src/lib/schema and src/lib/theme. tests/unit/sql/parity.test.ts fails if
-- they drift apart.

create function public.palette_bg(_palette text) returns text
language sql immutable as $$
  select case _palette
    when 'paper' then '#F6F5F2' when 'ink' then '#0B0B0C' when 'chalk' then '#FFFFFF'
    when 'harbor' then '#0F2A3D' when 'moss' then '#E9EDE3' when 'clay' then '#F3E6DA'
    when 'plum' then '#2A1730' when 'signal' then '#FFE14D' when 'fog' then '#DDE1E6'
    when 'ember' then '#1E1310' when 'lagoon' then '#D7F0EC' when 'newsprint' then '#ECE8DF'
  end
$$;

create function public.hex_luminance(_hex text) returns double precision
language plpgsql immutable as $$
declare
  c double precision;
  total double precision := 0;
  weights double precision[] := array[0.2126, 0.7152, 0.0722];
begin
  for i in 0..2 loop
    c := ('x' || substr(_hex, 2 + i * 2, 2))::bit(8)::int / 255.0;
    c := case when c <= 0.04045 then c / 12.92 else power((c + 0.055) / 1.055, 2.4) end;
    total := total + weights[i + 1] * c;
  end loop;
  return total;
end
$$;

create function public.contrast_ratio(_a text, _b text) returns double precision
language sql immutable as $$
  select (greatest(public.hex_luminance(_a), public.hex_luminance(_b)) + 0.05)
       / (least(public.hex_luminance(_a), public.hex_luminance(_b)) + 0.05)
$$;

/** Mirrors isAllowedUrl in src/lib/schema/allowlist.ts. */
create function public.is_allowed_url(_url text) returns boolean
language plpgsql immutable as $$
declare
  host text;
  domains text[] := array['linkedin.com', 'github.com', 'medium.com', 'substack.com', 'dribbble.com',
    'behance.net', 'read.cv', 'youtube.com', 'vimeo.com', 'loom.com', 'slalom.com'];
  d text;
begin
  if _url is null or _url !~* '^https://' then return false; end if;
  host := lower(substring(_url from '^https://([^/?#]*)'));
  if host is null or host = '' or position('@' in host) > 0 then return false; end if;
  host := regexp_replace(host, ':[0-9]+$', '');
  foreach d in array domains loop
    if host = d or right(host, length(d) + 1) = '.' || d then return true; end if;
  end loop;
  return false;
end
$$;

create function public.text_ok(_v jsonb, _max int) returns boolean
language sql immutable as $$
  select jsonb_typeof(_v) = 'string' and length(btrim(_v #>> '{}')) between 1 and _max
$$;

/**
 * Everything wrong with a space document, as plain messages. Empty means valid.
 * Mirrors the Space, Theme and Block schemas.
 */
create function public.space_doc_problems(_version int, _theme jsonb, _placement text, _blocks jsonb)
returns text[]
language plpgsql immutable as $$
declare
  problems text[] := '{}';
  b jsonb;
  t text;
  allowed text[];
  k text;
  ids text[] := '{}';
  media_count int := 0;
  p jsonb;
  item jsonb;
begin
  if _version is distinct from 1 then problems := array_append(problems, ('unknown space version')::text); end if;

  -- Theme
  if jsonb_typeof(_theme) <> 'object' then
    return array_append(problems, ('theme must be an object')::text);
  end if;
  for k in select jsonb_object_keys(_theme) loop
    if k <> all (array['palette', 'accent', 'typePairing', 'background', 'motion', 'cursor']) then
      problems := array_append(problems, (('theme has an unknown field ' || k))::text);
    end if;
  end loop;
  if public.palette_bg(_theme ->> 'palette') is null then problems := array_append(problems, ('unknown palette')::text); end if;
  if coalesce(_theme ->> 'typePairing', '') <> all (array['avenir-lora', 'lora-avenir', 'avenir-solo', 'lora-solo', 'mono-avenir', 'avenir-mono']) then
    problems := array_append(problems, ('unknown type pairing')::text);
  end if;
  if coalesce(_theme ->> 'motion', '') <> all (array['still', 'drift', 'magnetic', 'parallax']) then
    problems := array_append(problems, ('unknown motion preset')::text);
  end if;
  if coalesce(_theme ->> 'cursor', '') <> all (array['default', 'trail', 'spotlight']) then
    problems := array_append(problems, ('unknown cursor')::text);
  end if;
  if jsonb_typeof(_theme -> 'background') <> 'object'
     or coalesce(_theme #>> '{background,mode}', '') <> all (array['flat', 'grain', 'gradient', 'photo', 'shader']) then
    problems := array_append(problems, ('unknown background')::text);
  elsif _theme #>> '{background,mode}' = 'photo' and _theme #> '{background,mediaId}' is null then
    problems := array_append(problems, ('photo backgrounds need an image')::text);
  elsif _theme #>> '{background,mode}' = 'shader' and _theme #> '{background,preset}' is null then
    problems := array_append(problems, ('shader backgrounds need a preset')::text);
  end if;
  if _theme ? 'accent' then
    if coalesce(_theme ->> 'accent', '') !~ '^#[0-9a-fA-F]{6}$' then
      problems := array_append(problems, ('accent must be a six-digit hex color')::text);
    elsif public.palette_bg(_theme ->> 'palette') is not null
      and public.contrast_ratio(_theme ->> 'accent', public.palette_bg(_theme ->> 'palette')) < 4.5 then
      problems := array_append(problems, ('accent fails contrast against the background')::text);
    end if;
  end if;

  -- Placement and blocks
  if _placement is null or _placement not in ('stack', 'free') then problems := array_append(problems, ('unknown placement')::text); end if;
  if jsonb_typeof(_blocks) <> 'array' then return array_append(problems, ('blocks must be a list')::text); end if;
  if jsonb_array_length(_blocks) > 40 then problems := array_append(problems, ('too many blocks')::text); end if;

  for b in select * from jsonb_array_elements(_blocks) loop
    if jsonb_typeof(b) <> 'object' then
      problems := array_append(problems, ('a block is not an object')::text);
      continue;
    end if;
    t := b ->> 'type';
    if coalesce(b ->> 'id', '') !~ '^[a-z0-9][a-z0-9-]{0,63}$' then problems := array_append(problems, ('a block has a bad id')::text); end if;
    if (b ->> 'id') = any (ids) then problems := array_append(problems, (('block id ' || (b ->> 'id') || ' repeats'))::text); end if;
    ids := ids || (b ->> 'id');

    allowed := case t
      when 'statement' then array['text']
      when 'work' then array['workId']
      when 'portrait' then array['mediaId', 'alt']
      when 'media' then array['mediaIds', 'treatment', 'caption']
      when 'object' then array['mediaId', 'alt']
      when 'askMe' then array['chips']
      when 'currently' then array['text']
      when 'colleagueNote' then array['fromPersonId', 'text', 'approved']
      when 'whyHere' then array['promptId', 'text', 'answerThemeIds']
      when 'sketch' then array['mediaId']
      when 'elsewhere' then array['links']
    end;
    if allowed is null then
      problems := array_append(problems, (('unknown block type ' || coalesce(t, 'none')))::text);
      continue;
    end if;
    -- Only known fields. This is what keeps HTML, scripts and embeds out.
    for k in select jsonb_object_keys(b) loop
      if k <> all (allowed || array['id', 'type', 'pos']) then
        problems := array_append(problems, ((t || ' block has an unknown field ' || k))::text);
      end if;
    end loop;

    case t
      when 'statement' then
        if not public.text_ok(b -> 'text', 140) then problems := array_append(problems, ('statement text must be 1 to 140 characters')::text); end if;
      when 'currently' then
        if not public.text_ok(b -> 'text', 120) then problems := array_append(problems, ('currently must be 1 to 120 characters')::text); end if;
      when 'work' then
        if coalesce(b ->> 'workId', '') !~ '^[a-z0-9][a-z0-9-]{0,63}$' then problems := array_append(problems, ('work block needs a work')::text); end if;
      when 'portrait', 'object' then
        if coalesce(b ->> 'mediaId', '') !~ '^[a-z0-9][a-z0-9-]{0,63}$' then problems := array_append(problems, ((t || ' needs an image'))::text); end if;
        if not public.text_ok(b -> 'alt', 400) then problems := array_append(problems, ((t || ' needs alt text'))::text); end if;
        media_count := media_count + 1;
      when 'sketch' then
        media_count := media_count + 1;
      when 'media' then
        if jsonb_typeof(b -> 'mediaIds') <> 'array' or jsonb_array_length(b -> 'mediaIds') not between 1 and 40 then
          problems := array_append(problems, ('media block needs 1 to 40 items')::text);
        else
          media_count := media_count + jsonb_array_length(b -> 'mediaIds');
          if b #>> '{treatment,id}' = 'lens' and jsonb_array_length(b -> 'mediaIds') <> 2 then
            problems := array_append(problems, ('Lens needs exactly two images')::text);
          end if;
          if b #>> '{treatment,id}' = 'pile' and jsonb_array_length(b -> 'mediaIds') < 2 then
            problems := array_append(problems, ('Pile needs at least two items')::text);
          end if;
        end if;
        if coalesce(b #>> '{treatment,id}', '') <> all (array['plain', 'lens', 'scrub', 'pile', 'hotspots', 'contactSheet', 'ripple', 'peel', 'timeline', 'depth']) then
          problems := array_append(problems, ('unknown treatment')::text);
        end if;
        if b ? 'caption' and not public.text_ok(b -> 'caption', 280) then problems := array_append(problems, ('caption must be 1 to 280 characters')::text); end if;
      when 'askMe' then
        if jsonb_typeof(b -> 'chips') <> 'array' or jsonb_array_length(b -> 'chips') not between 3 and 6 then
          problems := array_append(problems, ('ask me about needs 3 to 6 topics')::text);
        else
          for item in select * from jsonb_array_elements(b -> 'chips') loop
            if not public.text_ok(item, 40) then problems := array_append(problems, ('each topic must be 1 to 40 characters')::text); end if;
          end loop;
        end if;
      when 'colleagueNote' then
        if not public.text_ok(b -> 'text', 280) then problems := array_append(problems, ('note must be 1 to 280 characters')::text); end if;
        if jsonb_typeof(b -> 'approved') <> 'boolean' then problems := array_append(problems, ('note needs an approved flag')::text); end if;
      when 'whyHere' then
        if coalesce(b ->> 'promptId', '') <> all (array['defend', 'a-day', 'who-helped', 'not-in-title', 'almost-no', 'hard-here', 'the-offer', 'better-at', 'make-something', 'own']) then
          problems := array_append(problems, ('unknown prompt')::text);
        end if;
        if not public.text_ok(b -> 'text', 1200) then problems := array_append(problems, ('answer must be 1 to 1200 characters')::text); end if;
      when 'elsewhere' then
        if jsonb_typeof(b -> 'links') <> 'array' or jsonb_array_length(b -> 'links') not between 1 and 6 then
          problems := array_append(problems, ('links need 1 to 6 items')::text);
        else
          for item in select * from jsonb_array_elements(b -> 'links') loop
            if not public.text_ok(item -> 'label', 40) then problems := array_append(problems, ('each link needs a label')::text); end if;
            if not public.is_allowed_url(item ->> 'url') then problems := array_append(problems, ('links must be https and on the allowed list')::text); end if;
          end loop;
        end if;
    end case;

    p := b -> 'pos';
    if p is not null then
      if jsonb_typeof(p) <> 'object'
        or jsonb_typeof(p -> 'col') <> 'number' or jsonb_typeof(p -> 'row') <> 'number'
        or jsonb_typeof(p -> 'w') <> 'number' or jsonb_typeof(p -> 'h') <> 'number'
        or (p ->> 'col')::numeric < 0 or (p ->> 'row')::numeric < 0
        or (p ->> 'w')::numeric < 1 or (p ->> 'h')::numeric < 1
        or (p ->> 'col')::numeric + (p ->> 'w')::numeric > 12
        or (p ->> 'row')::numeric + (p ->> 'h')::numeric > 24 then
        problems := array_append(problems, ('a block is off the grid')::text);
      end if;
    elsif _placement = 'free' then
      problems := array_append(problems, ('free placement needs a position on every block')::text);
    end if;
  end loop;

  if media_count > 40 then problems := array_append(problems, ('too many media items')::text); end if;
  return problems;
end
$$;

alter table public.spaces
  add constraint spaces_valid check (cardinality(public.space_doc_problems(version, theme, placement, blocks)) = 0);
alter table public.space_drafts
  add constraint drafts_valid check (cardinality(public.space_doc_problems(version, theme, placement, blocks)) = 0);

/** Media ids a block points at directly. Mirrors mediaIdsOf. */
create function public.block_media_ids(_b jsonb) returns text[]
language sql immutable as $$
  select case _b ->> 'type'
    when 'media' then array(select jsonb_array_elements_text(_b -> 'mediaIds'))
    when 'portrait' then array[_b ->> 'mediaId']
    when 'object' then array[_b ->> 'mediaId']
    when 'sketch' then array[_b ->> 'mediaId']
    else '{}'::text[]
  end
$$;

create function public.conf_rank(_c public.confidentiality) returns int
language sql immutable as $$ select case _c when 'public' then 0 when 'anonymized' then 1 else 2 end $$;

/**
 * Why a space can't be published yet, as {blockId, mediaId, message}. Mirrors publishIssues in
 * src/lib/schema/publish.ts, and uses the same messages so the editor can show either.
 */
create function public.publish_issues(_person text, _blocks jsonb) returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b jsonb;
  mid text;
  w public.works;
begin
  for b in select * from jsonb_array_elements(_blocks) loop
    for mid in select unnest(public.block_media_ids(b)) loop
      return query select public.media_issue(_person, mid, b ->> 'id', 'public');
    end loop;
    if b ->> 'type' = 'work' then
      select * into w from public.works where id = b ->> 'workId';
      if not found then
        return next jsonb_build_object('blockId', b ->> 'id', 'message', 'work ' || (b ->> 'workId') || ' is missing');
        continue;
      end if;
      if w.owner_id <> _person then
        return next jsonb_build_object('blockId', b ->> 'id', 'message', 'work belongs to someone else');
      end if;
      foreach mid in array w.media_ids loop
        return query select public.media_issue(_person, mid, b ->> 'id', w.confidentiality);
      end loop;
    end if;
    if b ->> 'type' = 'colleagueNote' and not (b -> 'approved')::boolean then
      return next jsonb_build_object('blockId', b ->> 'id', 'message', 'the colleague hasn''t approved this note yet');
    end if;
  end loop;
end
$$;

create function public.media_issue(_person text, _media text, _block text, _level public.confidentiality)
returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m public.media;
  base jsonb := jsonb_build_object('blockId', _block, 'mediaId', _media);
begin
  select * into m from public.media where id = _media;
  if not found then
    return next base || jsonb_build_object('message', 'media ' || _media || ' is missing');
    return;
  end if;
  if m.owner_id <> _person then return next base || '{"message": "media belongs to someone else"}'; end if;
  if m.status <> 'ready' then return next base || jsonb_build_object('message', 'media is ' || m.status); end if;
  if m.kind = 'image' and m.alt is null and not coalesce(m.decorative, false) then
    return next base || '{"message": "this image needs alt text, or mark it decorative"}';
  end if;
  if m.kind = 'video' and coalesce(m.has_speech, false) and coalesce(jsonb_array_length(m.captions), 0) = 0 then
    return next base || '{"message": "this video has speech, so it needs captions or a transcript"}';
  end if;
  if public.conf_rank(m.confidentiality) > public.conf_rank(_level) then
    return next base || jsonb_build_object('message', m.confidentiality || ' media can''t sit in a ' || _level || ' block');
  end if;
end
$$;
