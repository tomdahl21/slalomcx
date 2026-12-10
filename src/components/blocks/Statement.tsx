import { useEffect, useRef } from "react";
import { approach, pointer, subscribe, useMotion } from "@/lib/motion";
import { usePanel } from "@/components/floor/context";

/**
 * Large type, the strongest block on most panels. Words lean away from the cursor and,
 * when nobody's moving, ripple slowly so the panel never looks frozen.
 */
export function Statement({
  text,
  size = "auto",
  strength = 1,
}: {
  text: string;
  size?: "auto" | "hero";
  strength?: number;
}) {
  const { active } = usePanel();
  const { enabled, idle } = useMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(/\s+/);
  const idleRef = useRef(idle);
  useEffect(() => {
    idleRef.current = idle;
  }, [idle]);

  useEffect(() => {
    if (!active || !enabled) return;
    const spans = Array.from(ref.current?.querySelectorAll<HTMLSpanElement>("[data-w]") ?? []);
    const cur = spans.map(() => ({ x: 0, y: 0, r: 0 }));
    let centers: { x: number; y: number }[] = [];
    let measuredAt = 0;
    return subscribe((t, dt) => {
      if (t - measuredAt > 500) {
        // offsetLeft and friends ignore transforms, so measuring never fights the animation
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        centers = spans.map((s) => ({
          x: box.left + s.offsetLeft + s.offsetWidth / 2,
          y: box.top + s.offsetTop + s.offsetHeight / 2,
        }));
        measuredAt = t;
      }
      const k = t / 1000;
      spans.forEach((s, i) => {
        const c = centers[i];
        if (!c) return;
        const dx = c.x - pointer.x;
        const dy = c.y - pointer.y;
        const d = Math.hypot(dx, dy);
        const reach = 220;
        let tx = 0;
        let ty = 0;
        let tr = 0;
        if (pointer.active && d < reach && !idleRef.current) {
          const f = (1 - d / reach) ** 2 * 18 * strength;
          tx = (dx / (d || 1)) * f;
          ty = (dy / (d || 1)) * f;
          tr = (dx / reach) * 6 * strength;
        } else {
          ty = Math.sin(k * 1.3 + i * 0.55) * 2.5;
          tr = Math.sin(k * 0.9 + i * 0.8) * 0.6;
        }
        const w = cur[i];
        w.x = approach(w.x, tx, dt, 9);
        w.y = approach(w.y, ty, dt, 9);
        w.r = approach(w.r, tr, dt, 9);
        s.style.transform = `translate3d(${w.x.toFixed(2)}px, ${w.y.toFixed(2)}px, 0) rotate(${w.r.toFixed(2)}deg)`;
      });
    });
  }, [active, enabled, text, strength]);

  const len = text.length;
  const fs =
    size === "hero"
      ? "clamp(34px, 7.4cqw, 150px)"
      : len < 45
        ? "clamp(28px, 5.2cqw, 110px)"
        : len < 90
          ? "clamp(24px, 3.8cqw, 76px)"
          : "clamp(20px, 2.9cqw, 56px)";
  return (
    <p ref={ref} className="statement" style={{ fontSize: fs }}>
      {words.map((w, i) => (
        <span key={i} data-w className="inline-block will-change-transform">
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </p>
  );
}
