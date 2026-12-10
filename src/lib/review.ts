/**
 * When does an update need a curator? (ARCHITECTURE.md decisions log, December 2026.)
 *
 * A person's first publish is always checked. After that an update goes live straight away unless it
 * adds images or video a curator hasn't seen, adds a project a curator hasn't seen, or makes a checked
 * project or image more visible than when it was checked. The database runs the same rule
 * (review_reasons in supabase/migrations), and a parity test checks the two agree.
 *
 * "Checked" means a curator published a panel that used it. The record of what was checked, the
 * baseline, is also what visitors are held to: works and media saved since the last check stay hidden
 * from everyone but the owner and staff until a curator has seen them.
 */
import type { Confidentiality, Media, Space, Work } from "@/lib/schema";
import { mediaIdsOf } from "@/lib/schema/space";
import { rank } from "@/lib/schema/publish";

/** What a curator has checked, and how visible each item was when they did. */
export type Baseline = { works: Map<string, Confidentiality>; media: Map<string, Confidentiality> };

export const emptyBaseline = (): Baseline => ({ works: new Map(), media: new Map() });

export type ReviewReasonCode = "first" | "not_live" | "changes_requested" | "new_media" | "new_work" | "more_visible";
export type ReviewReason = { code: ReviewReasonCode; id?: string };

/** The works and media a space shows: its blocks, the works those blocks point at, and the background. */
export function itemsOf(space: Space, works: Work[]): { works: string[]; media: string[] } {
  const byId = new Map(works.map((w) => [w.id, w]));
  const workIds: string[] = [];
  const mediaIds: string[] = [];
  const add = (list: string[], id: string) => {
    if (!list.includes(id)) list.push(id);
  };
  for (const b of space.blocks) {
    for (const id of mediaIdsOf(b)) add(mediaIds, id);
    if (b.type === "work") {
      add(workIds, b.workId);
      for (const id of byId.get(b.workId)?.mediaIds ?? []) add(mediaIds, id);
    }
  }
  if (space.theme.background.mediaId) add(mediaIds, space.theme.background.mediaId);
  return { works: workIds, media: mediaIds };
}

/** Why this draft needs a curator. Empty means it can go live now. */
export function reviewReasons(input: {
  live: Space | null;
  draft: Space;
  works: Work[];
  media: Media[];
  baseline: Baseline;
}): ReviewReason[] {
  const { live, draft, works, media, baseline } = input;
  if (!live?.publishedAt) return [{ code: "first" }];
  const out: ReviewReason[] = [];
  if (live.state !== "published") out.push({ code: "not_live" });
  if (draft.state === "changes_requested") out.push({ code: "changes_requested" });
  const items = itemsOf(draft, works);
  const conf = (list: { id: string; confidentiality: Confidentiality }[], id: string) =>
    list.find((x) => x.id === id)?.confidentiality;
  for (const id of items.works) {
    const checked = baseline.works.get(id);
    const now = conf(works, id);
    if (checked === undefined) out.push({ code: "new_work", id });
    else if (now !== undefined && rank(now) < rank(checked)) out.push({ code: "more_visible", id });
  }
  for (const id of items.media) {
    const checked = baseline.media.get(id);
    const now = conf(media, id);
    if (checked === undefined) out.push({ code: "new_media", id });
    else if (now !== undefined && rank(now) < rank(checked)) out.push({ code: "more_visible", id });
  }
  return out;
}

/** After a curator publishes: everything the panel shows is now checked, at its current visibility. */
export function recordChecked(baseline: Baseline, space: Space, works: Work[], media: Media[]): void {
  const items = itemsOf(space, works);
  for (const id of items.works) {
    const w = works.find((x) => x.id === id);
    if (w) baseline.works.set(id, w.confidentiality);
  }
  for (const id of items.media) {
    const m = media.find((x) => x.id === id);
    if (m) baseline.media.set(id, m.confidentiality);
  }
}

/** The visibility a visitor is held to: the stricter of now and when it was checked. */
export function checkedVisibility(now: Confidentiality, checked: Confidentiality): Confidentiality {
  return rank(now) >= rank(checked) ? now : checked;
}

/** One plain line for the editor bar. Most specific reason first. */
export function reviewSummary(reasons: ReviewReason[]): string | null {
  const has = (c: ReviewReasonCode) => reasons.some((r) => r.code === c);
  if (!reasons.length) return null;
  if (has("first")) return "A curator checks your first publish.";
  if (has("not_live")) return "Your panel is down, so a curator checks it before it goes back up.";
  if (has("changes_requested")) return "A curator asked for changes, so they'll check it again.";
  const parts: string[] = [];
  if (has("new_media")) parts.push("new images or video");
  if (has("new_work")) parts.push("a new project");
  if (has("more_visible")) parts.push("something more visible");
  return `A curator checks ${parts.join(" and ")} first.`;
}
