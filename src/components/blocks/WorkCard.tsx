import { useState } from "react";
import type { Media, Work } from "@/lib/schema";
import { useViewer, isSignedIn } from "@/lib/auth";
import { MediaView } from "@/components/media/treatments";
import { useFloorNav } from "@/components/floor/context";

/** A project. Front: what it was. Turn it over: why they're proud, and who they did it with. */
export function WorkCard({ work, media }: { work: Work; media: Media[] }) {
  const [flipped, setFlipped] = useState(false);
  const nav = useFloorNav();
  const { viewer } = useViewer();
  const items = work.mediaIds.map((id) => media.find((m) => m.id === id)).filter((m): m is Media => !!m);
  const collaborators = work.collaborators.filter(nav.canReach);
  const label =
    work.confidentiality === "anonymized"
      ? work.clientLabel
      : work.confidentiality === "internal" && isSignedIn(viewer)
        ? "Slalom only"
        : undefined;

  return (
    <article className={`work-card group h-full w-full ${flipped ? "is-flipped" : ""}`} aria-label={work.title}>
      <div className="work-inner relative h-full w-full">
        <div
          className="work-face absolute inset-0 flex flex-col overflow-hidden rounded-[18px]"
          aria-hidden={flipped}
          inert={flipped}
        >
          {items.length > 0 && (
            <div className="relative min-h-0 flex-[1.4] overflow-hidden rounded-t-[18px]">
              <MediaView
                items={items}
                treatment={items.length > 1 ? "pile" : items[0].kind === "video" ? "scrub" : "plain"}
              />
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col gap-1 p-[clamp(12px,1.6cqw,24px)]">
            <p className="space-meta flex flex-wrap gap-x-2">
              <span>{work.year}</span>
              <span>{work.role}</span>
              {label && <span className="space-tag">{label}</span>}
            </p>
            <h3 className="space-display text-[clamp(18px,1.9cqw,34px)] leading-[1.05]">{work.title}</h3>
            <p className="line-clamp-3 text-[clamp(13px,1cqw,16px)] leading-snug opacity-90">{work.outcome}</p>
            <button
              type="button"
              className="space-link mt-auto self-start text-[12px] font-medium"
              onClick={() => setFlipped(true)}
              data-interactive
            >
              Why I&apos;m proud of it →
            </button>
          </div>
        </div>
        <div
          className="work-face work-back absolute inset-0 flex flex-col gap-3 overflow-auto rounded-[18px] p-[clamp(16px,2cqw,32px)]"
          aria-hidden={!flipped}
          inert={!flipped}
        >
          <p className="space-meta">{work.title}</p>
          <p className="font-accent text-[clamp(18px,1.8cqw,30px)] leading-snug italic">{work.whyProud}</p>
          {collaborators.length > 0 && (
            <div className="mt-auto flex flex-col gap-2">
              <p className="space-meta">Worked with</p>
              <div className="flex flex-wrap gap-2">
                {collaborators.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="space-chip text-[12px] font-medium"
                    onClick={() => nav.goToPerson(id)}
                    data-interactive
                  >
                    {nav.nameOf(id)} →
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className="space-link self-start text-[12px] font-medium"
            onClick={() => setFlipped(false)}
            data-interactive
          >
            ← Back
          </button>
        </div>
      </div>
    </article>
  );
}
