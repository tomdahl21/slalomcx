import { useEffect, useRef } from "react";
import type { Media } from "@/lib/schema";
import { approach, pointer, subscribe, useMotion } from "@/lib/motion";
import { mix } from "@/lib/color";
import { usePanel } from "@/components/floor/context";
import { swatchFor } from "@/components/media/palette";
import { initialsOf } from "@/lib/initials";
import { Artwork } from "@/components/media/Artwork";

/**
 * Stand-in portrait: no real photos in seed data (CLAUDE.md). A card with the person's initials
 * over generated texture, tilting toward the cursor with a moving glare.
 */
export function Portrait({ media, name, alt }: { media?: Media; name: string; alt: string }) {
  const { active, colors } = usePanel();
  const { enabled } = useMotion();
  const card = useRef<HTMLDivElement>(null);
  const glare = useRef<HTMLDivElement>(null);
  const initials = initialsOf(name);

  useEffect(() => {
    if (!active || !enabled) return;
    const s = { rx: 0, ry: 0 };
    return subscribe((t, dt) => {
      const el = card.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const near =
        pointer.active && Math.abs(pointer.x - cx) < r.width * 1.6 && Math.abs(pointer.y - cy) < r.height * 1.4;
      const k = t / 1000;
      const ty = near ? ((pointer.x - cx) / r.width) * 16 : Math.sin(k * 0.7) * 4;
      const tx = near ? (-(pointer.y - cy) / r.height) * 12 : Math.cos(k * 0.5) * 3;
      s.ry = approach(s.ry, ty, dt, 7);
      s.rx = approach(s.rx, tx, dt, 7);
      el.style.transform = `perspective(900px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
      if (glare.current) glare.current.style.transform = `translate(${s.ry * 4}%, ${-s.rx * 4}%)`;
    });
  }, [active, enabled]);

  const swatch = media ? swatchFor(media, colors) : null;
  return (
    <figure className="group relative grid h-full w-full place-items-center" aria-label={alt}>
      <div
        ref={card}
        className="portrait-card relative aspect-[4/5] h-full max-h-full max-w-full overflow-hidden rounded-[22px] will-change-transform"
        style={{ background: mix(colors.bg, colors.accent, 0.35) }}
      >
        {media && swatch && (
          <Artwork media={media} swatch={swatch} className="absolute inset-0 h-full w-full opacity-70" />
        )}
        <span
          aria-hidden
          className="absolute inset-0 grid place-items-center font-black leading-none tracking-tight"
          style={{
            color: colors.fg,
            fontSize: "clamp(40px, 9cqw, 180px)",
            fontFamily: "var(--space-font-display)",
            mixBlendMode: "multiply",
          }}
        >
          {initials}
        </span>
        <div
          ref={glare}
          aria-hidden
          className="pointer-events-none absolute -inset-1/4"
          style={{ background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.35), transparent 45%)" }}
        />
      </div>
      <figcaption className="sr-only">{alt}</figcaption>
    </figure>
  );
}
