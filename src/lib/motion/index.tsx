import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { setTickerPaused } from "./ticker";

export { subscribe, approach } from "./ticker";
export { pointer } from "./pointer";

const KEY = "slalomcx.motion";
const IDLE_MS = 4000;

type MotionCtx = {
  /** False under prefers-reduced-motion or when the visitor pauses motion. Still versions must feel finished. */
  enabled: boolean;
  reduced: boolean;
  userPaused: boolean;
  setUserPaused: (p: boolean) => void;
  /** True after a few seconds with no input. Attract behaviors (auto shuffle, lens wander) run then. */
  idle: boolean;
};

const Ctx = createContext<MotionCtx>({
  enabled: false,
  reduced: true,
  userPaused: false,
  setUserPaused: () => {},
  idle: false,
});

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [userPaused, setPausedState] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "paused",
  );
  const [idle, setIdle] = useState(false);
  const enabled = !reduced && !userPaused;

  const setUserPaused = useCallback((p: boolean) => {
    localStorage.setItem(KEY, p ? "paused" : "on");
    setPausedState(p);
  }, []);

  useEffect(() => setTickerPaused(!enabled), [enabled]);
  useEffect(() => {
    document.documentElement.dataset.motion = enabled ? "on" : "off";
  }, [enabled]);

  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, wake, { passive: true, capture: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
    };
  }, []);

  const value = useMemo(
    () => ({ enabled, reduced, userPaused, setUserPaused, idle }),
    [enabled, reduced, userPaused, setUserPaused, idle],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMotion(): MotionCtx {
  return useContext(Ctx);
}
