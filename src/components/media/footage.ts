import { hash, seeded } from "@/lib/color";
import type { Swatch } from "./palette";

/**
 * Draws one frame of generated stand-in "video" at time t (seconds). Used by Scrub and by looping
 * video until real sample footage exists. Pure function of (seed, t), so scrubbing is exact.
 */
export function drawFootage(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, id: string, s: Swatch) {
  const seed = hash(id);
  const r = seeded(seed);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, s.c3);
  g.addColorStop(1, s.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // moving ribbons: traffic, water, people crossing a room
  const lanes = 5 + Math.floor(r() * 4);
  for (let i = 0; i < lanes; i++) {
    const speed = 0.04 + r() * 0.12;
    const y = (h * (i + 0.5)) / lanes;
    const amp = h * (0.03 + r() * 0.05);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const yy = y + Math.sin(x / (w * 0.18) + t * (0.6 + speed * 6) + i) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = i % 3 === 0 ? s.accent : i % 3 === 1 ? s.c1 : s.c2;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(2, h * (0.015 + r() * 0.03));
    ctx.stroke();
    // a light travelling along each lane
    const lx = ((t * speed * 1.6 + r()) % 1) * w;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = s.accent;
    ctx.beginPath();
    ctx.arc(lx, y + Math.sin(lx / (w * 0.18) + t * (0.6 + speed * 6) + i) * amp, Math.max(3, h * 0.02), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // vignette
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}
