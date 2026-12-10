import type { Media } from "./media";
import type { Space } from "./space";
import { mediaIdsOf } from "./space";
import type { Work } from "./work";

export type PublishIssue = { blockId?: string; mediaId?: string; message: string };

/**
 * Checks that need the whole space, its works and its media. A space can't be published
 * (or sent for review) while any of these return issues.
 */
export function publishIssues(space: Space, works: Work[], media: Media[]): PublishIssue[] {
  const issues: PublishIssue[] = [];
  const worksById = new Map(works.map((w) => [w.id, w]));
  const mediaById = new Map(media.map((m) => [m.id, m]));

  const checkMedia = (id: string, blockId: string, ctx: { confidentiality?: Work["confidentiality"] }) => {
    const m = mediaById.get(id);
    if (!m) return issues.push({ blockId, mediaId: id, message: `media ${id} is missing` });
    if (m.ownerId !== space.personId) issues.push({ blockId, mediaId: id, message: "media belongs to someone else" });
    if (m.status !== "ready") issues.push({ blockId, mediaId: id, message: `media is ${m.status}` });
    if (m.kind === "image" && !m.alt && !m.decorative) {
      issues.push({ blockId, mediaId: id, message: "this image needs alt text, or mark it decorative" });
    }
    if (m.kind === "video" && m.hasSpeech && !(m.captions && m.captions.length > 0)) {
      issues.push({ blockId, mediaId: id, message: "this video has speech, so it needs captions or a transcript" });
    }
    const blockLevel = ctx.confidentiality ?? "public";
    if (rank(m.confidentiality) > rank(blockLevel)) {
      issues.push({ blockId, mediaId: id, message: `${m.confidentiality} media can't sit in a ${blockLevel} block` });
    }
  };

  for (const b of space.blocks) {
    for (const id of mediaIdsOf(b)) checkMedia(id, b.id, {});
    if (b.type === "work") {
      const w = worksById.get(b.workId);
      if (!w) {
        issues.push({ blockId: b.id, message: `work ${b.workId} is missing` });
        continue;
      }
      if (w.ownerId !== space.personId) issues.push({ blockId: b.id, message: "work belongs to someone else" });
      for (const id of w.mediaIds) checkMedia(id, b.id, { confidentiality: w.confidentiality });
    }
    if (b.type === "colleagueNote" && !b.approved) {
      issues.push({ blockId: b.id, message: "the colleague hasn't approved this note yet" });
    }
  }
  return issues;
}

/** public < anonymized < internal */
export function rank(c: Work["confidentiality"]): number {
  return c === "public" ? 0 : c === "anonymized" ? 1 : 2;
}
