import { useId } from "react";
import type { Media } from "@/lib/schema";
import { hash, seeded } from "@/lib/color";
import type { Swatch } from "./palette";
import { useMaybeEditor } from "@/components/editor/EditorContext";
import { useResolvedUrls } from "@/lib/media/signed";
import "@/lib/media/cloud";

/**
 * Stand-in for a real image until the Phase 0b sample set and the Phase 2 upload pipeline exist.
 * Deterministic from the media id. The alt text is the accessible name, so screen readers hear what
 * the real image will show.
 */
export function Artwork({
  media,
  swatch,
  className,
  fit = "cover",
  showUpload = true,
}: {
  media: Media;
  swatch: Swatch;
  className?: string;
  fit?: "cover" | "contain";
  /** Upload progress over the image. Off for thumbnails, which have no room for it. */
  showUpload?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const ed = useMaybeEditor();
  const resolved = useResolvedUrls(media.renditions.map((r) => r.url));
  if (media.renditions.length) {
    // A real upload. The focal point decides what stays in frame when it's cropped.
    const preview = ed?.previews[media.id];
    const upload = ed?.uploads[media.id];
    const ready = media.renditions.map((r, i) => ({ r, url: resolved[i] })).filter((x) => x.url);
    const main = ready.filter((x) => Number(x.r.label) <= 1600).at(-1) ?? ready.at(-1);
    const src = preview ?? main?.url ?? media.blurDataUrl;
    const srcSet =
      !preview && ready.length > 1 && ready.every((x) => x.r.width)
        ? ready.map((x) => `${x.url} ${x.r.width}w`).join(", ")
        : undefined;
    const img = src ? (
      <img
        src={src}
        srcSet={srcSet}
        sizes={srcSet ? "(max-width: 640px) 100vw, 60vw" : undefined}
        alt={media.decorative ? "" : (media.alt ?? "")}
        className={`${className ?? ""}${!preview && !main ? " media-blur" : ""}`}
        draggable={false}
        style={{
          objectFit: fit,
          objectPosition: `${(media.focal?.x ?? 0.5) * 100}% ${(media.focal?.y ?? 0.5) * 100}%`,
          backgroundColor: media.dominantColors?.[0],
        }}
      />
    ) : (
      <span className={className} style={{ display: "block", backgroundColor: media.dominantColors?.[0] }} />
    );
    if (!upload || !ed || !showUpload) return img;
    // Uploading, shown in place. The editor keeps working while it runs.
    return (
      <span className={`${className ?? ""} media-uploading`}>
        {img}
        <span className="media-progress">
          {upload.failed ? (
            // Words only: in edit mode the block's handle sits over the image. Try again is in the side panel.
            <span className="media-progress-failed">The upload stopped. Select the image to try again.</span>
          ) : (
            <span
              role="progressbar"
              aria-label="Uploading"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(upload.progress * 100)}
              className="media-progress-bar"
              style={{ ["--p" as string]: upload.progress }}
            />
          )}
        </span>
      </span>
    );
  }
  const h = hash(media.id);
  const r = seeded(h);
  const kind = h % 6;
  const label = media.decorative ? undefined : media.alt;
  const fx = media.focal?.x ?? 0.5;
  const fy = media.focal?.y ?? 0.5;
  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      preserveAspectRatio={fit === "cover" ? `xMidYMid slice` : "xMidYMid meet"}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2={r() > 0.5 ? 1 : 0} y2="1">
          <stop offset="0" stopColor={swatch.c3} />
          <stop offset="1" stopColor={swatch.bg} />
        </linearGradient>
        <filter id={`n${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={h % 97} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.22 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <rect width="100" height="100" fill={`url(#g${uid})`} />
      {kind === 0 && (
        // horizon: sun over banded ground
        <g>
          <circle cx={20 + r() * 60} cy={22 + r() * 18} r={9 + r() * 12} fill={swatch.accent} />
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x="0"
              y={56 + i * 8}
              width="100"
              height={8}
              fill={i % 2 ? swatch.c1 : swatch.c2}
              opacity={0.35 + i * 0.1}
            />
          ))}
        </g>
      )}
      {kind === 1 && (
        // blocks: a stack of rectangles, like a shelf or a wall of sticky notes
        <g>
          {Array.from({ length: 9 }, (_, i) => (
            <rect
              key={i}
              x={8 + (i % 3) * 29 + r() * 4}
              y={10 + Math.floor(i / 3) * 28 + r() * 4}
              width={22 + r() * 6}
              height={20 + r() * 5}
              fill={[swatch.accent, swatch.c1, swatch.c2][(i + h) % 3]}
              opacity={0.75 + r() * 0.25}
              transform={`rotate(${(r() - 0.5) * 8} 50 50)`}
            />
          ))}
        </g>
      )}
      {kind === 2 && (
        // blobs: soft shapes, like a shallow-focus photo
        <g opacity="0.9">
          {Array.from({ length: 5 }, (_, i) => (
            <circle
              key={i}
              cx={fx * 100 + (r() - 0.5) * 70}
              cy={fy * 100 + (r() - 0.5) * 70}
              r={14 + r() * 26}
              fill={[swatch.accent, swatch.c1, swatch.c2, swatch.c3][i % 4]}
              opacity={0.55}
            />
          ))}
        </g>
      )}
      {kind === 3 && (
        // arcs: concentric, like a stairwell from above
        <g fill="none" strokeWidth="5">
          {Array.from({ length: 7 }, (_, i) => (
            <circle
              key={i}
              cx={fx * 100}
              cy={110}
              r={18 + i * 12}
              stroke={i % 2 ? swatch.accent : swatch.c2}
              opacity={0.8 - i * 0.07}
            />
          ))}
        </g>
      )}
      {kind === 4 && (
        // contours: like a map or a fingerprint
        <g fill="none" stroke={swatch.c2} strokeWidth="1.2">
          {Array.from({ length: 14 }, (_, i) => {
            const y = 8 + i * 7;
            const a = 3 + r() * 6;
            return (
              <path
                key={i}
                d={`M0 ${y} C 25 ${y - a}, 50 ${y + a}, 75 ${y - a / 2} S 100 ${y}, 100 ${y}`}
                stroke={i === 6 ? swatch.accent : swatch.c2}
                strokeWidth={i === 6 ? 3 : 1.2}
              />
            );
          })}
        </g>
      )}
      {kind === 5 && (
        // frame within a frame: a doorway or a window
        <g>
          <rect x={18 + r() * 10} y={12} width={44 + r() * 14} height={78} fill={swatch.c1} />
          <rect x={30 + r() * 10} y={30} width={22} height={60} fill={swatch.accent} />
          <rect x="0" y="88" width="100" height="12" fill={swatch.c2} opacity="0.7" />
        </g>
      )}
      <rect width="100" height="100" filter={`url(#n${uid})`} fill="#000" />
    </svg>
  );
}
