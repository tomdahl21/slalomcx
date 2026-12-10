import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Media } from "@/lib/schema";
import { subscribe, useMotion } from "@/lib/motion";
import { usePanel } from "@/components/floor/context";
import { Artwork } from "@/components/media/Artwork";
import { swatchFor } from "@/components/media/palette";

/**
 * Bench physics: a thing on someone's desk that visitors can pick up and throw. It bounces off the
 * panel edges and settles. Nothing is saved. Arrow keys nudge it; under reduced motion it stays put.
 */
export function ObjectBlock({ media, alt }: { media?: Media; alt: string }) {
  const { active, colors, panelRef } = usePanel();
  const { enabled } = useMotion();
  const el = useRef<HTMLDivElement>(null);
  const s = useRef({ x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, dragging: false, px: 0, py: 0, lt: 0 });

  const bounds = () => {
    const p = panelRef.current?.getBoundingClientRect();
    const o = el.current?.getBoundingClientRect();
    if (!p || !o) return null;
    const { x, y } = s.current;
    const left = o.left - x;
    const top = o.top - y;
    return {
      minX: p.left + 8 - left,
      maxX: p.right - 8 - o.width - left,
      minY: p.top + 8 - top,
      maxY: p.bottom - 8 - o.height - top,
    };
  };

  useEffect(() => {
    if (!active || !enabled) return;
    return subscribe((t, dt) => {
      const st = s.current;
      const node = el.current;
      if (!node) return;
      const k = dt / 16.67;
      if (!st.dragging) {
        st.vx *= Math.pow(0.94, k);
        st.vy *= Math.pow(0.94, k);
        st.vr *= Math.pow(0.9, k);
        st.x += st.vx * k;
        st.y += st.vy * k;
        st.r += st.vr * k;
        const b = bounds();
        if (b) {
          if (st.x < b.minX) {
            st.x = b.minX;
            st.vx = Math.abs(st.vx) * 0.6;
            st.vr += st.vy * 0.2;
          }
          if (st.x > b.maxX) {
            st.x = b.maxX;
            st.vx = -Math.abs(st.vx) * 0.6;
            st.vr -= st.vy * 0.2;
          }
          if (st.y < b.minY) {
            st.y = b.minY;
            st.vy = Math.abs(st.vy) * 0.6;
            st.vr -= st.vx * 0.2;
          }
          if (st.y > b.maxY) {
            st.y = b.maxY;
            st.vy = -Math.abs(st.vy) * 0.6;
            st.vr += st.vx * 0.2;
          }
        }
      }
      const sway = Math.sin(t / 1100) * 3; // it sits slightly alive even when nobody touches it
      node.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) rotate(${st.r + sway}deg)`;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, enabled]);

  const down = (e: PointerEvent) => {
    if (!enabled) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    Object.assign(s.current, { dragging: true, px: e.clientX, py: e.clientY, lt: performance.now(), vx: 0, vy: 0 });
  };
  const move = (e: PointerEvent) => {
    const st = s.current;
    if (!st.dragging) return;
    const now = performance.now();
    const dx = e.clientX - st.px;
    const dy = e.clientY - st.py;
    const k = Math.max(1, now - st.lt) / 16.67;
    st.x += dx;
    st.y += dy;
    st.vx = dx / k;
    st.vy = dy / k;
    st.vr = dx * 0.3;
    st.px = e.clientX;
    st.py = e.clientY;
    st.lt = now;
  };
  const up = () => {
    s.current.dragging = false;
  };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const st = s.current;
    const b = bounds();
    st.x = b ? Math.min(b.maxX, Math.max(b.minX, st.x + d[0])) : st.x + d[0];
    st.y = b ? Math.min(b.maxY, Math.max(b.minY, st.y + d[1])) : st.y + d[1];
    if (!enabled && el.current) el.current.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
  };

  return (
    <div className="grid h-full w-full place-items-center">
      <div
        ref={el}
        className="object-thing relative aspect-square w-[min(100%,220px)] cursor-grab touch-none overflow-hidden rounded-[40%_46%_42%_48%] focus-visible:outline-2 active:cursor-grabbing"
        tabIndex={0}
        role="img"
        aria-label={`${alt}. Drag to throw it, or use the arrow keys to move it.`}
        data-interactive
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        {media && <Artwork media={media} swatch={swatchFor(media, colors)} className="h-full w-full" />}
      </div>
    </div>
  );
}
