import { useEffect, useMemo, useRef, useState } from "react";
import { approach, pointer, subscribe, useMediaQuery, useMotion } from "@/lib/motion";
import { PALETTES } from "@/lib/theme/palettes";
import { seeded, hash } from "@/lib/color";
import { initialsOf } from "@/lib/initials";
import { useFloorNav } from "./context";
import type { PanelData } from "./data";

/**
 * The landing: the question, and a loose field of marks, one per person. Moving near a mark brings
 * the name forward. When nobody's moving, marks drift and call out a name now and then.
 */
export function Landing({ panels, active }: { panels: PanelData[]; active: boolean }) {
  const nav = useFloorNav();
  const { enabled, idle } = useMotion();
  const narrow = useMediaQuery("(max-width: 640px)");
  const field = useRef<HTMLDivElement>(null);
  const markEls = useRef<(HTMLButtonElement | null)[]>([]);
  const [ping, setPing] = useState<number | null>(null);

  const spots = useMemo(() => {
    const r = seeded(hash("landing-field"));
    // Space marks by real distance so every one stays an easy target (WCAG 2.5.8), even on a phone.
    const w = typeof window === "undefined" ? 1440 : window.innerWidth;
    const h = typeof window === "undefined" ? 900 : window.innerHeight;
    const out: { x: number; y: number; s: number }[] = [];
    for (let gap = narrow ? 58 : 72; out.length < panels.length && gap > 30; gap -= 4) {
      out.length = 0;
      for (let guard = 0; out.length < panels.length && guard < 6000; guard++) {
        const x = narrow ? 0.12 + r() * 0.76 : 0.06 + r() * 0.88;
        const y = narrow ? 0.09 + r() * 0.5 : 0.06 + r() * 0.88;
        // keep clear of the question (bottom left) and the hint (bottom right)
        if (!narrow && ((x < 0.66 && y > 0.36) || (x > 0.68 && y > 0.84))) continue;
        if (out.some((o) => Math.hypot((o.x - x) * w, (o.y - y) * h) < gap)) continue;
        out.push({ x, y, s: narrow ? 0.85 + r() * 0.2 : 0.8 + r() * 0.5 });
      }
    }
    return out;
  }, [panels.length, narrow]);

  useEffect(() => {
    if (!active || !enabled) return;
    const cur = spots.map(() => ({ x: 0, y: 0, k: 1 }));
    return subscribe((t, dt) => {
      const box = field.current?.getBoundingClientRect();
      if (!box) return;
      const k = t / 1000;
      markEls.current.forEach((el, i) => {
        const sp = spots[i];
        if (!el || !sp) return;
        const bx = box.left + sp.x * box.width;
        const by = box.top + sp.y * box.height;
        const seed = (i * 97) % 13;
        let tx = Math.sin(k * (0.25 + seed / 40) + i) * 18;
        let ty = Math.cos(k * (0.2 + seed / 50) + i * 1.7) * 14;
        let tk = 1;
        if (pointer.active) {
          const dx = bx + tx - pointer.x;
          const dy = by + ty - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 160) {
            const f = 1 - d / 160;
            tk = 1 + f * 0.9;
            tx += (dx / (d || 1)) * f * 26;
            ty += (dy / (d || 1)) * f * 26;
          }
        }
        const c = cur[i];
        c.x = approach(c.x, tx, dt, 5);
        c.y = approach(c.y, ty, dt, 5);
        c.k = approach(c.k, tk, dt, 8);
        el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) scale(${(c.k * sp.s).toFixed(3)})`;
        el.style.setProperty("--near", Math.max(0, (c.k - 1) / 0.9).toFixed(2));
      });
    });
  }, [active, enabled, spots]);

  const calling = active && enabled && idle;
  useEffect(() => {
    if (!calling) return;
    const r = seeded(Date.now() & 0xffff);
    const id = window.setInterval(() => setPing(Math.floor(r() * panels.length)), 2400);
    return () => window.clearInterval(id);
  }, [calling, panels.length]);
  const pinged = calling ? ping : null;

  return (
    <div
      className="panel landing"
      style={{
        ["--space-bg" as string]: "#F6F5F2",
        ["--space-fg" as string]: "#0B0B0C",
        ["--space-accent" as string]: "#0C62FB",
      }}
    >
      <div className="panel-bg" aria-hidden>
        <div className="blob blob-a" />
        <div className="blob blob-b" />
      </div>
      <div ref={field} className="absolute inset-0">
        {panels.map((p, i) => {
          const sp = spots[i];
          if (!sp) return null;
          const pal = PALETTES[p.space.theme.palette];
          const accent = p.space.theme.accent ?? pal.accent;
          return (
            <button
              key={p.person.id}
              ref={(el) => {
                markEls.current[i] = el;
              }}
              type="button"
              className={`mark ${pinged === i ? "is-ping" : ""}`}
              style={{
                left: `${sp.x * 100}%`,
                top: `${sp.y * 100}%`,
                background: pal.bg,
                color: pal.fg,
                borderColor: accent,
              }}
              onClick={() => nav.goTo(i + 1)}
              aria-label={`${p.person.displayName}, ${p.person.role}`}
              data-interactive
            >
              <span aria-hidden className="mark-initials">
                {initialsOf(p.person.displayName)}
              </span>
              <span aria-hidden className="mark-name">
                {p.person.displayName}
              </span>
            </button>
          );
        })}
      </div>
      <div className="pointer-events-none absolute right-[5%] bottom-[7%] left-[5%] flex flex-col gap-[2cqh] sm:right-auto sm:max-w-[62%]">
        <h1 className="landing-q">Why is customer experience design special at Slalom?</h1>
        <p className="font-accent text-[clamp(18px,2.2cqw,34px)] italic">Ask the people who do it.</p>
      </div>
      <p className="landing-hint">
        {narrow ? "Swipe up to meet everyone" : "Drag, scroll or press → to meet everyone"}
      </p>
    </div>
  );
}
