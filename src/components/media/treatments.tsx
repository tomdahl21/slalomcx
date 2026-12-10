import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Media } from "@/lib/schema";
import { approach, pointer, subscribe, useMotion } from "@/lib/motion";
import { hash } from "@/lib/color";
import { usePanel } from "@/components/floor/context";
import { Artwork } from "./Artwork";
import { drawFootage } from "./footage";
import { swatchFor } from "./palette";

type TreatmentProps = { items: Media[]; caption?: string };

/** Keys handled inside a treatment shouldn't also move the Floor. */
const own = (e: KeyboardEvent) => e.stopPropagation();

function useSwatches(items: Media[]) {
  const { colors } = usePanel();
  return items.map((m) => swatchFor(m, colors));
}

function MediaItem({ m, className }: { m: Media; className?: string }) {
  const [s] = useSwatches([m]);
  if (m.kind === "video") return <Footage m={m} className={className} />;
  return <Artwork media={m} swatch={s} className={className} />;
}

/** Plain: the image, with a slow drift while its panel is active. */
export function Plain({ items, caption }: TreatmentProps) {
  const { active } = usePanel();
  const m = items[0];
  return (
    <figure className="group relative h-full w-full overflow-hidden rounded-[inherit]">
      <div className={`h-full w-full ${active ? "kenburns" : ""}`}>
        <MediaItem m={m} className="h-full w-full" />
      </div>
      <Caption text={caption ?? m.alt} />
    </figure>
  );
}

/** Pile: a stack you throw cards off. Shuffles itself when nobody is touching anything. */
export function Pile({ items, caption }: TreatmentProps) {
  const { active } = usePanel();
  const { enabled, idle } = useMotion();
  const [order, setOrder] = useState(() => items.map((_, i) => i));
  const [fling, setFling] = useState<{ x: number; y: number; r: number } | null>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; t: number; id: number } | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const n = items.length;

  const cycle = (dir: 1 | -1, throwTo?: { x: number; y: number }) => {
    if (dir === 1 && enabled) {
      const t = throwTo ?? { x: 1, y: -0.2 };
      const len = Math.hypot(t.x, t.y) || 1;
      setFling({ x: (t.x / len) * 520, y: (t.y / len) * 380, r: t.x * 24 });
      window.setTimeout(() => {
        setOrder((o) => [...o.slice(1), o[0]]);
        setFling(null);
      }, 340);
    } else {
      setOrder((o) => (dir === 1 ? [...o.slice(1), o[0]] : [o[o.length - 1], ...o.slice(0, -1)]));
    }
  };

  useEffect(() => {
    if (!active || !enabled || !idle || hover) return;
    const id = window.setInterval(() => cycle(1), 3200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, enabled, idle, hover]);

  const onDown = (e: PointerEvent) => {
    if (!enabled) return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now(), id: e.pointerId };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !topRef.current) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    topRef.current.style.transform = `translate(${d.dx}px, ${d.dy}px) rotate(${d.dx * 0.06}deg)`;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !topRef.current) return;
    const dist = Math.hypot(d.dx, d.dy);
    const fast = dist / Math.max(1, performance.now() - d.t) > 0.6;
    topRef.current.style.transform = "";
    if (dist < 6) cycle(1);
    else if (dist > 90 || fast) cycle(1, { x: d.dx, y: d.dy });
  };

  const top = items[order[0]];
  return (
    <figure
      className="group relative h-full w-full select-none"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      aria-roledescription="pile of images"
    >
      <div className="absolute inset-x-[6%] top-[5%] bottom-[15%]">
        {order
          .slice()
          .reverse()
          .map((idx, k) => {
            const depth = n - 1 - k; // 0 is the top card
            const m = items[idx];
            const rot = ((hash(m.id) % 13) - 6) * (depth === 0 ? 0.35 : 1);
            const isTop = depth === 0;
            const style =
              isTop && fling
                ? {
                    transform: `translate(${fling.x}px, ${fling.y}px) rotate(${fling.r}deg)`,
                    opacity: 0,
                    transition: "transform 340ms cubic-bezier(.3,.7,.4,1), opacity 340ms",
                  }
                : {
                    transform: `translate(${depth * 6}px, ${depth * -5}px) rotate(${rot}deg) scale(${1 - depth * 0.035})`,
                  };
            return (
              <div
                key={m.id}
                ref={isTop ? topRef : undefined}
                className={`pile-card absolute inset-0 overflow-hidden rounded-xl ${isTop ? "cursor-grab active:cursor-grabbing" : ""}`}
                style={{ ...style, zIndex: n - depth }}
                data-interactive={isTop || undefined}
                onPointerDown={isTop ? onDown : undefined}
                onPointerMove={isTop ? onMove : undefined}
                onPointerUp={isTop ? onUp : undefined}
                onPointerCancel={isTop ? onUp : undefined}
                aria-hidden={!isTop}
              >
                <MediaItem m={m} className="h-full w-full" />
              </div>
            );
          })}
      </div>
      <div
        className="absolute right-[6%] bottom-[2.5%] z-[60] flex items-center gap-1 text-[11px] font-medium"
        onKeyDown={own}
      >
        <button type="button" className="space-chip" onClick={() => cycle(-1)} aria-label="Previous image">
          ←
        </button>
        <span className="space-chip tabular-nums" aria-live="polite">
          {order[0] + 1} / {n}
          <span className="sr-only">: {top.alt}</span>
        </span>
        <button type="button" className="space-chip" onClick={() => cycle(1)} aria-label="Next image">
          →
        </button>
      </div>
      <Caption text={caption ?? top.alt} />
    </figure>
  );
}

/** Lens: a second image under the first, revealed where you point. Wanders by itself when idle. */
export function Lens({ items, caption }: TreatmentProps) {
  const { active } = usePanel();
  const { enabled } = useMotion();
  const ref = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);
  const state = useRef({ x: 0.5, y: 0.5, r: 0.18, kx: 0.5, ky: 0.5 });
  const [a, b] = items;

  useEffect(() => {
    if (!active || !enabled || revealed) return;
    return subscribe((t, dt) => {
      const el = ref.current;
      const top = topRef.current;
      if (!el || !top) return;
      const rect = el.getBoundingClientRect();
      const inside =
        pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom;
      const s = state.current;
      let tx: number, ty: number, tr: number;
      if (inside) {
        tx = (pointer.x - rect.left) / rect.width;
        ty = (pointer.y - rect.top) / rect.height;
        tr = 0.24;
      } else {
        // a slow lissajous walk, so the image keeps breathing when nobody is pointing at it
        const k = t / 1000;
        tx = 0.5 + Math.sin(k * 0.55) * 0.3;
        ty = 0.5 + Math.sin(k * 0.8 + 1) * 0.25;
        tr = 0.15 + Math.sin(k * 0.9) * 0.03;
      }
      s.x = approach(s.x, tx, dt, inside ? 14 : 3);
      s.y = approach(s.y, ty, dt, inside ? 14 : 3);
      s.r = approach(s.r, tr, dt, 6);
      const rpx = s.r * Math.max(rect.width, rect.height);
      top.style.clipPath = `circle(${rpx}px at ${s.x * rect.width}px ${s.y * rect.height}px)`;
    });
  }, [active, enabled, revealed]);

  const still = !enabled;
  return (
    <figure className="group relative h-full w-full select-none overflow-hidden rounded-[inherit]">
      <div ref={ref} className="absolute inset-0" data-interactive>
        <MediaItem m={a} className="absolute inset-0 h-full w-full" />
        <div
          ref={topRef}
          className="absolute inset-0"
          style={
            revealed
              ? { clipPath: "none" }
              : still
                ? { clipPath: "inset(0 0 0 100%)" }
                : { clipPath: "circle(0px at 50% 50%)" }
          }
        >
          <MediaItem m={b} className="h-full w-full" />
        </div>
      </div>
      <button
        type="button"
        className="space-chip absolute top-3 right-3 z-10 text-[11px] font-medium"
        aria-pressed={revealed}
        onClick={() => setRevealed((v) => !v)}
        onKeyDown={own}
      >
        {revealed ? "Show first" : "Show second"}
      </button>
      <Caption text={caption ?? `${a.alt}. Underneath: ${b.alt}`} />
    </figure>
  );
}

/** Scrub: move across it to move through time. Plays slowly by itself when you leave it alone. */
export function Scrub({ items, caption }: TreatmentProps) {
  const m = items.find((x) => x.kind === "video") ?? items[0];
  const { active, colors } = usePanel();
  const { enabled } = useMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const dur = m.durationSec ?? 12;
  const [t, setT] = useState(dur * 0.3);
  const st = useRef({ t: dur * 0.3, target: dur * 0.3, hovering: false });
  const swatch = swatchFor(m, colors);

  const paint = (time: number) => {
    const c = canvas.current;
    if (!c) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFootage(ctx, w, h, time, m.id, swatch);
    if (bar.current) bar.current.style.transform = `scaleX(${time / dur})`;
  };

  useEffect(() => {
    paint(st.current.t);
    if (!active || !enabled) return;
    let last = 0;
    return subscribe((_now, dt) => {
      const s = st.current;
      if (!s.hovering) s.target = (s.target + dt / 1000 / 2.5) % dur; // quarter speed
      s.t = s.hovering ? approach(s.t, s.target, dt, 12) : s.target;
      paint(s.t);
      last += dt;
      if (last > 250) {
        last = 0;
        setT(s.t);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, enabled, m.id]);

  const fromPointer = (e: PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    st.current.target = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
    if (!enabled) {
      st.current.t = st.current.target;
      paint(st.current.t);
      setT(st.current.t);
    }
  };
  const step = (d: number) => {
    const s = st.current;
    s.target = Math.max(0, Math.min(dur, s.t + d));
    s.t = s.target;
    paint(s.t);
    setT(s.t);
  };

  return (
    <figure className="group relative h-full w-full overflow-hidden rounded-[inherit]">
      <div
        ref={wrap}
        className="absolute inset-0 cursor-ew-resize focus-visible:outline-offset-[-4px]"
        data-interactive
        tabIndex={0}
        role="slider"
        aria-label={`Scrub through: ${m.alt}`}
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(t)}
        aria-valuetext={`${Math.round(t)} of ${Math.round(dur)} seconds`}
        onPointerEnter={(e) => {
          st.current.hovering = true;
          fromPointer(e);
        }}
        onPointerMove={fromPointer}
        onPointerLeave={() => (st.current.hovering = false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") step(dur / 24);
          else if (e.key === "ArrowLeft" || e.key === "ArrowDown") step(-dur / 24);
          else return;
          e.preventDefault();
          own(e);
        }}
      >
        <canvas ref={canvas} className="h-full w-full" aria-hidden />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/20">
        <div
          ref={bar}
          className="h-full origin-left"
          style={{ background: "var(--space-accent)", transform: `scaleX(${t / dur})` }}
        />
      </div>
      <span className="space-chip pointer-events-none absolute top-3 left-3 text-[11px] font-medium tabular-nums">
        {fmt(t)} / {fmt(dur)}
      </span>
      <Caption text={caption ?? m.alt} />
    </figure>
  );
}

/** A looping muted clip. Plays only in the active panel (MEDIA.md playback rules). */
export function Footage({ m, className }: { m: Media; className?: string }) {
  const { active, colors } = usePanel();
  const { enabled } = useMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const swatch = swatchFor(m, colors);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = (time: number) => {
      const w = c.clientWidth || 300;
      const h = c.clientHeight || 200;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFootage(ctx, w, h, time, m.id, swatch);
    };
    draw(4);
    if (!active || !enabled) return;
    return subscribe((now) => draw(now / 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, enabled, m.id]);
  return <canvas ref={ref} className={className} role="img" aria-label={`Video: ${m.alt}`} />;
}

function Caption({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <figcaption
      className="pointer-events-none absolute inset-x-3 bottom-3 z-[55] translate-y-1 rounded-md px-2 py-1 font-accent text-[13px] italic opacity-0 transition duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
      style={{ background: "color-mix(in srgb, var(--space-bg) 88%, transparent)", color: "var(--space-fg)" }}
    >
      {text}
    </figcaption>
  );
}

function fmt(s: number) {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

export function MediaView({ items, treatment, caption }: { items: Media[]; treatment: string; caption?: string }) {
  if (items.length === 0) return null;
  if (treatment === "pile" && items.length > 1) return <Pile items={items} caption={caption} />;
  if (treatment === "lens" && items.length === 2) return <Lens items={items} caption={caption} />;
  if (treatment === "scrub") return <Scrub items={items} caption={caption} />;
  if (items.length > 1) return <Pile items={items} caption={caption} />;
  return <Plain items={items} caption={caption} />;
}

export { MediaItem };
