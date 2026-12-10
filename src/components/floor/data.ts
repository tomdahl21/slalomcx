import { useEffect, useState } from "react";
import { isSelf, isStaff, type ViewerContext } from "@/lib/auth";
import type { Media, Space, Work } from "@/lib/schema";
import { getRepository, type PersonView } from "@/lib/repo";
import { dailyOrder, dayKey } from "@/lib/order";
import { blankSpace, mediaIdsOf } from "@/lib/schema/space";

export type PanelData = {
  person: PersonView;
  space: Space;
  works: Work[];
  media: Map<string, Media>;
  /**
   * Set only on your own panel when what you see isn't what visitors see: your latest draft, or a panel
   * that isn't live. `live` says whether visitors see an earlier published version meanwhile.
   */
  pending?: { state: Space["state"]; live: boolean };
};

/** Everything the Floor needs for this viewer, through the Repository only. */
export function useFloorData(viewer: ViewerContext, version = 0): PanelData[] | null | "failed" {
  const [panels, setPanels] = useState<PanelData[] | null | "failed">(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const repo = getRepository();
      const people = dailyOrder(await repo.listPeople({ asViewer: viewer }), dayKey(new Date()));
      const out: PanelData[] = [];
      for (const person of people) {
        // You see your own latest version, marked when it isn't live, so an update never seems to vanish.
        // Someone with nothing published still sees their own panel, so they have somewhere to start.
        // Staff see a never-published draft once it's waiting for them.
        const live = await repo.getSpace(person.id, { asViewer: viewer });
        let space = live;
        let pending: PanelData["pending"];
        if (isSelf(viewer, person.id)) {
          const draft = await repo.getDraft(person.id, { asViewer: viewer });
          space = draft ?? live ?? blankSpace(person.id, new Date());
          const isLive = live?.state === "published";
          if (draft || !isLive) pending = { state: space.state, live: isLive };
        } else if (!space && isStaff(viewer)) {
          space = await repo.getDraft(person.id, { asViewer: viewer });
        }
        if (!space) continue;
        const works = await repo.listWorks(person.id, { asViewer: viewer });
        const ids = [
          ...space.blocks.flatMap(mediaIdsOf),
          ...works.flatMap((w) => w.mediaIds),
          ...(space.theme.background.mediaId ? [space.theme.background.mediaId] : []),
          ...(person.photoMediaId ? [person.photoMediaId] : []),
        ];
        const media = new Map((await repo.getMedia(ids, { asViewer: viewer })).map((m) => [m.id, m]));
        out.push({ person, space, works, media, ...(pending ? { pending } : {}) });
      }
      if (!cancelled) setPanels(out);
    })().catch((err) => {
      // The backend is down, paused or unreachable. Say so rather than show an empty Floor.
      if (import.meta.env.DEV) console.error(err);
      if (!cancelled) setPanels("failed");
    });
    return () => {
      cancelled = true;
    };
  }, [viewer, version]);
  return panels;
}
