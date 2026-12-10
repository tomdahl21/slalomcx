import { useEffect, useRef, useState } from "react";
import { CAPABILITIES, type CapabilityId } from "@/content/capabilities";
import { PALETTES } from "@/lib/theme/palettes";
import { initialsOf } from "@/lib/initials";
import { Artwork } from "@/components/media/Artwork";
import { swatchFor } from "@/components/media/palette";
import type { Media } from "@/lib/schema";
import type { PanelData } from "@/components/floor/data";

/** Everyone at once. Filters dim people who don't match instead of removing them, so the room never changes size. */
export function MapOverlay({
  panels,
  activeIndex,
  onClose,
  onPick,
}: {
  panels: PanelData[];
  activeIndex: number;
  onClose: () => void;
  onPick: (i: number) => void;
}) {
  const [cap, setCap] = useState<CapabilityId | null>(null);
  const [alumni, setAlumni] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && dialog.current) {
        const f = dialog.current.querySelectorAll<HTMLElement>("button");
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const matches = (p: PanelData) =>
    (!cap || p.person.capabilities.includes(cap)) && (!alumni || p.person.status === "alumni");
  const count = panels.filter(matches).length;

  return (
    <div ref={dialog} className="map" role="dialog" aria-modal="true" aria-label="Everyone">
      <div className="map-head">
        <div className="flex flex-wrap items-center gap-2">
          <span className="frame-meta mr-1">Show me people who do</span>
          {CAPABILITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="map-chip"
              aria-pressed={cap === c.id}
              onClick={() => setCap(cap === c.id ? null : c.id)}
            >
              {c.label}
            </button>
          ))}
          <button type="button" className="map-chip" aria-pressed={alumni} onClick={() => setAlumni(!alumni)}>
            Alumni
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span className="frame-meta tabular-nums" aria-live="polite">
            {count} of {panels.length}
          </span>
          <button type="button" className="map-chip" onClick={onClose}>
            Close <span className="frame-dim">(Esc)</span>
          </button>
        </div>
      </div>
      <ul className="map-grid">
        {panels.map((p, i) => {
          const pal = PALETTES[p.space.theme.palette];
          const on = matches(p);
          return (
            <li key={p.person.id} style={{ ["--i" as string]: i }} className="map-item">
              <button
                type="button"
                className={`map-tile ${on ? "" : "is-dim"} ${i === activeIndex ? "is-here" : ""}`}
                style={{
                  background: pal.bg,
                  color: pal.fg,
                  ["--accent" as string]: p.space.theme.accent ?? pal.accent,
                }}
                onClick={() => onPick(i)}
                aria-label={`${p.person.displayName}, ${p.person.role}${on ? "" : ", doesn't match the filter"}`}
              >
                {coverOf(p) ? (
                  <Cover p={p} colors={{ bg: pal.bg, fg: pal.fg, accent: p.space.theme.accent ?? pal.accent }} />
                ) : (
                  <span aria-hidden className="map-initials">
                    {initialsOf(p.person.displayName)}
                  </span>
                )}
                <span className="map-name">{p.person.displayName}</span>
                <span className="map-role">{p.person.role}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The first piece of media on someone's panel, so the Map shows their work, not only their initials. */
function coverOf(p: PanelData): Media | undefined {
  return [...p.media.values()].find((m: Media) => m.kind === "image" && m.id !== p.person.photoMediaId);
}

function Cover({ p, colors }: { p: PanelData; colors: { bg: string; fg: string; accent: string } }) {
  const first = coverOf(p);
  if (!first) return null;
  return (
    <span aria-hidden className="map-cover">
      <Artwork media={first} swatch={swatchFor(first, colors)} className="h-full w-full" />
    </span>
  );
}
