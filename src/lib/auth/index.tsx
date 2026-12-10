import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ANONYMOUS, decodeViewer, encodeViewer, type ViewerContext } from "./viewer";

export * from "./viewer";

const KEY = "slalomcx.persona";

/** Test personas are dev only and compiled out of production builds (ARCHITECTURE.md). */
export const personasEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_PERSONAS === "true";

type Ctx = { viewer: ViewerContext; setViewer: (v: ViewerContext) => void };
const ViewerCtx = createContext<Ctx>({ viewer: ANONYMOUS, setViewer: () => {} });

function initial(): ViewerContext {
  if (!personasEnabled || typeof localStorage === "undefined") return ANONYMOUS;
  return decodeViewer(localStorage.getItem(KEY) ?? undefined);
}

/** Phase 2 replaces the persona source with the Lovable Cloud session plus the roles lookup. */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const [viewer, set] = useState<ViewerContext>(initial);
  const setViewer = useCallback((v: ViewerContext) => {
    if (!personasEnabled) return;
    localStorage.setItem(KEY, encodeViewer(v));
    set(v);
  }, []);
  const value = useMemo(() => ({ viewer, setViewer }), [viewer, setViewer]);
  return <ViewerCtx.Provider value={value}>{children}</ViewerCtx.Provider>;
}

export function useViewer(): Ctx {
  return useContext(ViewerCtx);
}
