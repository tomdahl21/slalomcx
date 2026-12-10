/**
 * One requestAnimationFrame loop for the whole site. Interactions subscribe while their panel is
 * active and unsubscribe when it isn't, so neighbors cost nothing. The loop stops when nobody is
 * subscribed or the tab is hidden.
 */
type Tick = (t: number, dt: number) => void;

const subs = new Set<Tick>();
let raf = 0;
let last = 0;
let paused = false;

function frame(now: number) {
  const dt = last ? Math.min(64, now - last) : 16;
  last = now;
  for (const fn of subs) fn(now, dt);
  raf = subs.size && !paused ? requestAnimationFrame(frame) : 0;
}

function start() {
  if (!raf && subs.size && !paused && typeof document !== "undefined" && !document.hidden) {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

export function subscribe(fn: Tick): () => void {
  subs.add(fn);
  start();
  return () => {
    subs.delete(fn);
    if (!subs.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}

export function setTickerPaused(p: boolean) {
  paused = p;
  if (p && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  } else start();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else start();
  });
}

/** Critically damped approach, frame-rate independent. */
export function approach(current: number, target: number, dt: number, speed = 10): number {
  return current + (target - current) * (1 - Math.exp((-speed * dt) / 1000));
}
