/**
 * Domain records to database rows and back. One place, so the seed SQL, the Supabase repository
 * and the policy tests can't disagree about column names.
 */
import { Media, Work, type Person, type Space } from "@/lib/schema";

export type MediaRow = {
  id: string;
  owner_id: string;
  kind: Media["kind"];
  status: Media["status"];
  failure_reason: string | null;
  original_key: string;
  renditions: Media["renditions"];
  poster: string | null;
  scrub_url: string | null;
  frames: string[] | null;
  duration_sec: number | null;
  focal: Media["focal"] | null;
  blur_data_url: string | null;
  dominant_colors: string[] | null;
  alt: string | null;
  decorative: boolean | null;
  has_speech: boolean | null;
  captions: Media["captions"] | null;
  confidentiality: Media["confidentiality"];
  bytes: number;
  created_at: string;
};

export function mediaToRow(m: Media): MediaRow {
  return {
    id: m.id,
    owner_id: m.ownerId,
    kind: m.kind,
    status: m.status,
    failure_reason: m.failureReason ?? null,
    original_key: m.originalKey,
    renditions: m.renditions,
    poster: m.poster ?? null,
    scrub_url: m.scrubUrl ?? null,
    frames: m.frames ?? null,
    duration_sec: m.durationSec ?? null,
    focal: m.focal ?? null,
    blur_data_url: m.blurDataUrl ?? null,
    dominant_colors: m.dominantColors ?? null,
    alt: m.alt ?? null,
    decorative: m.decorative ?? null,
    has_speech: m.hasSpeech ?? null,
    captions: m.captions ?? null,
    confidentiality: m.confidentiality,
    bytes: m.bytes,
    created_at: m.createdAt,
  };
}

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function rowToMedia(r: MediaRow): Media {
  return Media.parse(
    strip({
      id: r.id,
      ownerId: r.owner_id,
      kind: r.kind,
      status: r.status,
      failureReason: opt(r.failure_reason),
      originalKey: r.original_key,
      renditions: r.renditions,
      poster: opt(r.poster),
      scrubUrl: opt(r.scrub_url),
      frames: opt(r.frames),
      durationSec: r.duration_sec === null ? undefined : Number(r.duration_sec),
      focal: opt(r.focal),
      blurDataUrl: opt(r.blur_data_url),
      dominantColors: opt(r.dominant_colors),
      alt: opt(r.alt),
      decorative: opt(r.decorative),
      hasSpeech: opt(r.has_speech),
      captions: opt(r.captions),
      confidentiality: r.confidentiality,
      bytes: Number(r.bytes),
      createdAt: new Date(r.created_at).toISOString(),
    }),
  );
}

export type WorkRow = {
  id: string;
  owner_id: string;
  title: string;
  year: number;
  role: string;
  outcome: string;
  why_proud: string;
  media_ids: string[];
  confidentiality: Work["confidentiality"];
  client_label: string | null;
  collaborators: string[];
};

export function workToRow(w: Work): WorkRow {
  return {
    id: w.id,
    owner_id: w.ownerId,
    title: w.title,
    year: w.year,
    role: w.role,
    outcome: w.outcome,
    why_proud: w.whyProud,
    media_ids: w.mediaIds,
    confidentiality: w.confidentiality,
    client_label: w.clientLabel ?? null,
    collaborators: w.collaborators,
  };
}

export function rowToWork(r: WorkRow): Work {
  return Work.parse(
    strip({
      id: r.id,
      ownerId: r.owner_id,
      title: r.title,
      year: r.year,
      role: r.role,
      outcome: r.outcome,
      whyProud: r.why_proud,
      mediaIds: r.media_ids,
      confidentiality: r.confidentiality,
      clientLabel: opt(r.client_label),
      collaborators: r.collaborators,
    }),
  );
}

export type PersonRow = {
  id: string;
  slug: string;
  status: Person["status"];
  display_name: string;
  role: string;
  office: string;
  start_year: number;
  end_year: number | null;
  capabilities: string[];
  photo_media_id: string | null;
  visibility: Person["visibility"];
};

export function personToRow(p: Person): PersonRow {
  return {
    id: p.id,
    slug: p.slug,
    status: p.status,
    display_name: p.displayName,
    role: p.role,
    office: p.office,
    start_year: p.startYear,
    end_year: p.endYear ?? null,
    capabilities: p.capabilities,
    photo_media_id: p.photoMediaId ?? null,
    visibility: p.visibility,
  };
}

export type SpaceRow = {
  person_id: string;
  version: number;
  state: Space["state"];
  theme: Space["theme"];
  placement: Space["placement"];
  blocks: Space["blocks"];
  updated_at: string;
  published_at: string | null;
};

export function spaceToRow(s: Space): SpaceRow {
  return {
    person_id: s.personId,
    version: s.version,
    state: s.state,
    theme: s.theme,
    placement: s.placement,
    blocks: s.blocks,
    updated_at: s.updatedAt,
    published_at: s.publishedAt ?? null,
  };
}

/** Drop undefined keys so strict schemas don't see them. */
function strip<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
