import { createContext, useContext, type RefObject } from "react";

export type PanelCtx = {
  active: boolean;
  colors: { bg: string; fg: string; accent: string };
  panelRef: RefObject<HTMLElement | null>;
};

export const PanelContext = createContext<PanelCtx>({
  active: false,
  colors: { bg: "#F6F5F2", fg: "#0B0B0C", accent: "#0C62FB" },
  panelRef: { current: null },
});

export const usePanel = () => useContext(PanelContext);

export type FloorNav = {
  goTo: (index: number) => void;
  goToPerson: (personId: string) => void;
  canReach: (personId: string) => boolean;
  nameOf: (personId: string) => string | undefined;
};

export const FloorNavContext = createContext<FloorNav>({
  goTo: () => {},
  goToPerson: () => {},
  canReach: () => false,
  nameOf: () => undefined,
});
export const useFloorNav = () => useContext(FloorNavContext);
