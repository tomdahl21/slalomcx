import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { spaceTokens } from "@/lib/theme/tokens";
import { PALETTES } from "@/lib/theme/palettes";
import { approach, pointer, subscribe, useMotion } from "@/lib/motion";
import { Artwork } from "@/components/media/Artwork";
import { swatchFor } from "@/components/media/palette";
import { SpaceRenderer } from "@/components/space/SpaceRenderer";
import { PanelContext } from "./context";
import type { PanelData } from "./data";

/** One person's panel: their space (Layer 0) on their theme. The frame lives outside it. */
export function Panel({
  data,
  active,
  editing = false,
  onDropFiles,
}: {
  data: PanelData;
  active: boolean;
  editing?: boolean;
  onDropFiles?: (files: File[]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { enabled } = useMotion();
  const { theme } = data.space;
  const tokens = spaceTokens(theme);
  const bg = tokens["--space-bg"];
  const fg = tokens["--space-fg"];
  const accent = tokens["--space-accent"];
  const colors = useMemo(() => ({ bg, fg, accent }), [bg, fg, accent]);
  const ctx = useMemo(() => ({ active, colors, panelRef: ref }), [active, colors]);
  const preset = theme.motion;

  // Pointer parallax and the cursor light. Only the active panel listens.
  useEffect(() => {
    if (!active || !enabled || editing) return;
    const s = { mx: 0, my: 0 };
    const strength = preset === "parallax" ? 1.4 : preset === "still" ? 0 : 0.7;
    return subscribe((_t, dt) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = pointer.active ? ((pointer.x - r.left) / r.width - 0.5) * 2 : 0;
      const ny = pointer.active ? ((pointer.y - r.top) / r.height - 0.5) * 2 : 0;
      s.mx = approach(s.mx, nx * strength, dt, 4);
      s.my = approach(s.my, ny * strength, dt, 4);
      el.style.setProperty("--mx", s.mx.toFixed(3));
      el.style.setProperty("--my", s.my.toFixed(3));
      el.style.setProperty("--cx", `${pointer.x - r.left}px`);
      el.style.setProperty("--cy", `${pointer.y - r.top}px`);
    });
  }, [active, enabled, editing, preset]);

  const bgMedia = theme.background.mediaId ? data.media.get(theme.background.mediaId) : undefined;
  return (
    <PanelContext.Provider value={ctx}>
      <div
        ref={ref}
        className={`panel ${editing ? "is-editing" : ""}`}
        style={tokens as CSSProperties}
        onDragOver={
          onDropFiles
            ? (e) => {
                if ([...e.dataTransfer.types].includes("Files")) {
                  e.preventDefault();
                  e.currentTarget.dataset.drop = "on";
                }
              }
            : undefined
        }
        onDragLeave={onDropFiles ? (e) => delete e.currentTarget.dataset.drop : undefined}
        onDrop={
          onDropFiles
            ? (e) => {
                e.preventDefault();
                delete e.currentTarget.dataset.drop;
                const files = [...e.dataTransfer.files].filter(
                  (f) => f.type.startsWith("image/") || /\.hei[cf]$/i.test(f.name),
                );
                if (files.length) onDropFiles(files);
              }
            : undefined
        }
        data-preset={preset}
        data-cursor={theme.cursor}
        data-bg={theme.background.mode}
      >
        <div className="panel-bg" aria-hidden>
          {theme.background.mode === "photo" && bgMedia && (
            <div className="panel-photo">
              <Artwork media={bgMedia} swatch={swatchFor(bgMedia, colors)} className="h-full w-full" />
            </div>
          )}
          {preset !== "still" && (
            <>
              <div className="blob blob-a" />
              <div className="blob blob-b" />
            </>
          )}
          {(theme.background.mode === "grain" || theme.background.mode === "photo") && <div className="grain" />}
          {theme.background.mode === "gradient" && <div className="soft-gradient" />}
        </div>
        <div className="panel-scroll">
          <SpaceRenderer data={data} editing={editing} />
        </div>
        {theme.cursor === "spotlight" && <div className="spotlight" aria-hidden />}
        <div className="panel-veil" aria-hidden />
        {editing && (
          <p className="panel-drop" aria-hidden>
            Drop to add
          </p>
        )}
      </div>
    </PanelContext.Provider>
  );
}

/** What far-away panels show: the person's color and name, nothing mounted. */
export function PanelPlaceholder({ data }: { data: PanelData }) {
  const p = PALETTES[data.space.theme.palette];
  return (
    <div className="panel" style={{ background: p.bg, color: p.fg }}>
      <p className="absolute bottom-[6%] left-[5%] text-[6cqw] leading-none font-black tracking-tight opacity-15">
        {data.person.displayName}
      </p>
    </div>
  );
}
