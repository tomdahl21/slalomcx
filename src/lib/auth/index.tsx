import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { backend, takeAuthLanding } from "@/lib/backend";
import { createAuthController, type AuthController, type AuthState } from "./account";
import { ANONYMOUS, decodeViewer, encodeViewer, type ViewerContext } from "./viewer";

export * from "./viewer";

const KEY = "slalomcx.persona";

/** Test personas are dev only and compiled out of production builds (ARCHITECTURE.md). */
export const personasEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_PERSONAS === "true";

/**
 * Where the viewer comes from. Personas win in dev, so the demo keeps working with a backend connected.
 * "cloud" is Lovable Cloud sign-in. "none" is a build with neither: everyone is a visitor.
 */
export const authMode: "personas" | "cloud" | "none" = personasEnabled ? "personas" : backend ? "cloud" : "none";

type Ctx = {
  viewer: ViewerContext;
  setViewer: (v: ViewerContext) => void;
  /** Sign-in state and actions. Null unless authMode is "cloud". */
  auth: AuthState | null;
  account: AuthController | null;
};
const ViewerCtx = createContext<Ctx>({ viewer: ANONYMOUS, setViewer: () => {}, auth: null, account: null });

function initial(): ViewerContext {
  if (!personasEnabled || typeof localStorage === "undefined") return ANONYMOUS;
  return decodeViewer(localStorage.getItem(KEY) ?? undefined);
}

const controller: AuthController | null =
  authMode === "cloud" && backend ? createAuthController(backend, takeAuthLanding()) : null;
const noop = () => () => {};
const LOADING: AuthState = { status: "loading" };

export function ViewerProvider({ children }: { children: ReactNode }) {
  const [persona, set] = useState<ViewerContext>(initial);
  const setViewer = useCallback((v: ViewerContext) => {
    if (!personasEnabled) return;
    localStorage.setItem(KEY, encodeViewer(v));
    set(v);
  }, []);
  useEffect(() => controller?.start(), []);
  const auth = useSyncExternalStore(controller?.subscribe ?? noop, () => controller?.get() ?? LOADING);
  const viewer = controller ? (auth.status === "signed-in" ? auth.viewer : ANONYMOUS) : persona;
  const value = useMemo(
    () => ({ viewer, setViewer, auth: controller ? auth : null, account: controller }),
    [viewer, setViewer, auth],
  );
  return <ViewerCtx.Provider value={value}>{children}</ViewerCtx.Provider>;
}

export function useViewer(): Ctx {
  return useContext(ViewerCtx);
}
