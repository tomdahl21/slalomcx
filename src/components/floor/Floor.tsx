import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PALETTES } from "@/lib/theme/palettes";
import { isDark } from "@/lib/theme/contrast";
import { mix, roomColor } from "@/lib/color";
import { useMediaQuery, useMotion } from "@/lib/motion";
import { Frame } from "@/components/frame/Frame";
import { MapOverlay } from "@/components/map/MapOverlay";
import { FloorNavContext, type FloorNav } from "./context";
import type { PanelData } from "./data";
import { Landing } from "./Landing";
import { Panel, PanelPlaceholder } from "./Panel";
import { useEditor } from "@/components/editor/EditorContext";
import { Inspector } from "@/components/editor/Inspector";
import { Guide } from "@/components/editor/Guide";
import { AddTray, EditEntry, EditorBar, ReviewDrawer } from "@/components/editor/Chrome";

const LANDING_BG = "#F6F5F2";

/**
 * The Floor. Native scroll with CSS scroll-snap (no scroll hijacking). Everything that moves is
 * driven by scroll position: panel tilt, block parallax and the room color between two themes.
 * Only the current panel and its neighbors are mounted.
 */
export function Floor({ panels, initialSlug }: { panels: PanelData[]; initialSlug?: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const vertical = useMediaQuery("(max-width: 640px)");
  const { enabled, idle } = useMotion();
  const count = panels.length + 1;
  const initialIndex = Math.max(0, initialSlug ? panels.findIndex((p) => p.person.slug === initialSlug) + 1 : 0);
  const [active, setActive] = useState(initialIndex);
  const [mapOpen, setMapOpen] = useState(false);
  const [frameDark, setFrameDark] = useState(false);
  const ed = useEditor();
  // While someone edits or reviews a panel, the Floor stays put: no paging, no dragging, no map.
  const locked = ed.mode !== null;
  const editingId = locked ? ed.personId : null;
  useEffect(() => {
    const root = document.documentElement;
    if (ed.mode) root.dataset.editing = ed.mode;
    else delete root.dataset.editing;
    return () => {
      delete root.dataset.editing;
    };
  }, [ed.mode]);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // A draft theme recolors the room too, so the editor sees what visitors will.
  const draftPalette = ed.data?.space.theme.palette;
  const bgs = useMemo(
    () => [
      LANDING_BG,
      ...panels.map(
        (p) => PALETTES[p.person.id === editingId && draftPalette ? draftPalette : p.space.theme.palette].bg,
      ),
    ],
    [panels, editingId, draftPalette],
  );
  const rooms = useMemo(() => bgs.map(roomColor), [bgs]);

  const targetFor = useCallback(
    (i: number) => {
      const sc = scroller.current!;
      const el = slots.current[i]!;
      return vertical
        ? el.offsetTop - (sc.clientHeight - el.offsetHeight) / 2
        : el.offsetLeft - (sc.clientWidth - el.offsetWidth) / 2;
    },
    [vertical],
  );

  const goTo = useCallback(
    (i: number, instant = false) => {
      const sc = scroller.current;
      const idx = Math.max(0, Math.min(count - 1, i));
      if (!sc || !slots.current[idx]) return;
      const pos = targetFor(idx);
      sc.scrollTo({ [vertical ? "top" : "left"]: pos, behavior: instant || !enabled ? "auto" : "smooth" });
    },
    [count, enabled, targetFor, vertical],
  );

  // Scroll position drives everything.
  const update = useCallback(() => {
    const sc = scroller.current;
    if (!sc) return;
    const view = vertical ? sc.scrollTop + sc.clientHeight / 2 : sc.scrollLeft + sc.clientWidth / 2;
    const centers = slots.current.map((el) =>
      el ? (vertical ? el.offsetTop + el.offsetHeight / 2 : el.offsetLeft + el.offsetWidth / 2) : 0,
    );
    const step = centers.length > 1 ? centers[1] - centers[0] : 1;
    const f = Math.max(0, Math.min(count - 1, (view - centers[0]) / step));
    slots.current.forEach((el, i) => {
      if (!el) return;
      const p = (centers[i] - view) / step;
      if (Math.abs(p) > 2.5) return;
      el.style.setProperty("--p", p.toFixed(4));
      el.style.setProperty("--pa", Math.min(1, Math.abs(p)).toFixed(4));
    });
    const a = Math.floor(f);
    const b = Math.min(count - 1, a + 1);
    const room = mix(rooms[a], rooms[b], f - a);
    sc.style.setProperty("--room", room);
    document.documentElement.style.setProperty("--room", room);
    const dark = isDark(room);
    setFrameDark((d) => (d === dark ? d : dark));
    const next = Math.round(f);
    if (next !== activeRef.current) {
      activeRef.current = next;
      setActive(next);
    }
  }, [count, rooms, vertical]);

  useLayoutEffect(() => {
    goTo(initialIndex, true);
    update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vertical]);

  useEffect(() => {
    const raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, [update]);

  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    let raf = 0;
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), update()));
    };
    sc.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      sc.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [update]);

  // URL and title follow the panel you're on.
  useEffect(() => {
    const p = active > 0 ? panels[active - 1] : undefined;
    const url = p ? `/people/${p.person.slug}` : "/";
    if (window.location.pathname !== url) window.history.replaceState(null, "", url);
    document.title = p ? `${p.person.displayName} · Open Studio` : "Open Studio";
  }, [active, panels]);

  // A vertical mouse wheel moves sideways between people once the panel has nothing left to scroll.
  // Trackpads already send horizontal deltas and are left alone.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || vertical || locked) return;
    let acc = 0;
    let lockUntil = 0;
    let reset = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      let el = e.target as HTMLElement | null;
      while (el && el !== sc) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
          const canUp = el.scrollTop > 0;
          if ((e.deltaY > 0 && canDown) || (e.deltaY < 0 && canUp)) return;
        }
        el = el.parentElement;
      }
      e.preventDefault();
      const now = performance.now();
      if (now < lockUntil) return;
      acc += e.deltaY;
      window.clearTimeout(reset);
      reset = window.setTimeout(() => (acc = 0), 180);
      if (Math.abs(acc) > 50) {
        goTo(activeRef.current + Math.sign(acc));
        acc = 0;
        lockUntil = now + 650;
      }
    };
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => sc.removeEventListener("wheel", onWheel);
  }, [goTo, locked, vertical]);

  // Drag to travel, with a mouse. Touch and pens use native scrolling.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || vertical || locked) return;
    let d: { x: number; start: number; from: number; moved: boolean; samples: { x: number; t: number }[] } | null =
      null;
    let suppressClick = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (t.closest("[data-interactive], button, a, input, select, textarea, [role=slider]")) return;
      d = {
        x: e.clientX,
        start: sc.scrollLeft,
        from: activeRef.current,
        moved: false,
        samples: [{ x: e.clientX, t: performance.now() }],
      };
    };
    const move = (e: PointerEvent) => {
      if (!d) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 6) {
        d.moved = true;
        sc.classList.add("is-dragging");
        sc.style.scrollSnapType = "none";
      }
      if (!d.moved) return;
      // rubber band past the ends
      let target = d.start - dx;
      const max = sc.scrollWidth - sc.clientWidth;
      if (target < 0) target = target / 3;
      if (target > max) target = max + (target - max) / 3;
      sc.scrollLeft = target;
      d.samples.push({ x: e.clientX, t: performance.now() });
      if (d.samples.length > 6) d.samples.shift();
    };
    const up = () => {
      if (!d) return;
      const drag = d;
      d = null;
      if (!drag.moved) return;
      suppressClick = true;
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const v = (last.x - first.x) / Math.max(1, last.t - first.t); // px per ms
      const dx = last.x - drag.x;
      const dir = v < -0.35 || dx < -sc.clientWidth * 0.18 ? 1 : v > 0.35 || dx > sc.clientWidth * 0.18 ? -1 : 0;
      sc.classList.remove("is-dragging");
      const restore = () => {
        sc.style.scrollSnapType = "";
        sc.removeEventListener("scrollend", restore);
      };
      sc.addEventListener("scrollend", restore);
      window.setTimeout(restore, 1200);
      goTo(drag.from + dir);
    };
    const click = (e: MouseEvent) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick = false;
      }
    };
    sc.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    sc.addEventListener("click", click, true);
    return () => {
      sc.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      sc.removeEventListener("click", click, true);
    };
  }, [goTo, locked, vertical]);

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Undo and redo while editing. Inside a text field the browser's own undo wins.
      if (
        ed.mode === "edit" &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "z" &&
        !t.closest("input, textarea, select")
      ) {
        e.preventDefault();
        if (e.shiftKey) ed.redo();
        else ed.undo();
        return;
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest("input, select, textarea, [contenteditable=true]")) return;
      if (locked) {
        if (e.key !== "Escape") return;
        if (ed.mode === "preview") ed.setMode("edit");
        else ed.select(null);
        e.preventDefault();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        setMapOpen((o) => !o);
        return;
      }
      if (mapOpen) return;
      const next = ["ArrowRight", "PageDown", ...(vertical ? ["ArrowDown"] : [])];
      const prev = ["ArrowLeft", "PageUp", ...(vertical ? ["ArrowUp"] : [])];
      if (next.includes(e.key)) goTo(activeRef.current + 1);
      else if (prev.includes(e.key)) goTo(activeRef.current - 1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(count - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, ed, goTo, locked, mapOpen, vertical]);

  const indexOf = useCallback((personId: string) => panels.findIndex((p) => p.person.id === personId), [panels]);
  const nav: FloorNav = useMemo(
    () => ({
      goTo: (i) => goTo(i),
      goToPerson: (id) => {
        const i = indexOf(id);
        if (i >= 0) goTo(i + 1);
      },
      canReach: (id) => indexOf(id) >= 0,
      nameOf: (id) => panels.find((p) => p.person.id === id)?.person.displayName,
    }),
    [goTo, indexOf, panels],
  );

  const live = active > 0 ? panels[active - 1] : undefined;
  const current = live && live.person.id === editingId && ed.data ? ed.data : live;
  return (
    <FloorNavContext.Provider value={nav}>
      <div
        ref={scroller}
        className={`floor ${vertical ? "is-vertical" : ""} ${locked ? "is-locked" : ""} ${ed.mode === "edit" || ed.mode === "review" ? "has-drawer" : ""}`}
        tabIndex={-1}
        aria-roledescription="gallery of people"
        aria-label="People in the customer experience practice"
      >
        {Array.from({ length: count }, (_, i) => {
          const near = Math.abs(i - active) <= 1;
          const isActive = i === active;
          const live = i > 0 ? panels[i - 1] : undefined;
          const own = !!live && live.person.id === editingId && !!ed.data;
          const p = own ? ed.data! : live;
          return (
            <section
              key={p?.person.id ?? "landing"}
              ref={(el) => {
                slots.current[i] = el;
              }}
              className="slot"
              data-active={isActive}
              aria-label={p ? `${p.person.displayName}, ${p.person.role}` : "Start"}
              aria-roledescription="panel"
              aria-hidden={!near || undefined}
              inert={!isActive}
              onClick={!isActive ? () => goTo(i) : undefined}
            >
              {i === 0 ? (
                <Landing panels={panels} active={isActive} />
              ) : near ? (
                <Panel
                  data={p!}
                  active={isActive}
                  editing={own && ed.mode === "edit"}
                  onDropFiles={own && ed.mode === "edit" ? (f) => ed.addImages(f) : undefined}
                />
              ) : (
                <PanelPlaceholder data={p!} />
              )}
            </section>
          );
        })}
      </div>
      <Frame
        current={current}
        index={active}
        total={panels.length}
        dark={frameDark}
        idle={idle && enabled}
        nextName={panels[active]?.person.displayName}
        prevName={active > 1 ? panels[active - 2].person.displayName : active === 1 ? "the start" : undefined}
        onPrev={() => goTo(active - 1)}
        onNext={() => goTo(active + 1)}
        onHome={() => goTo(0)}
        onMap={() => setMapOpen(true)}
        locked={locked}
        extra={<EditEntry current={current} />}
        controls={locked ? <EditorBar /> : undefined}
        bottom={
          ed.mode === "edit" ? (
            ed.guide === null ? (
              <AddTray />
            ) : (
              <span className="frame-meta frame-dim">Your panel fills in as you go.</span>
            )
          ) : undefined
        }
      />
      {ed.mode === "edit" && (ed.guide !== null ? <Guide /> : <Inspector />)}
      {ed.mode === "review" && <ReviewDrawer />}
      <p className="sr-only" aria-live="polite">
        {current ? `${current.person.displayName}, ${current.person.role}` : "Start"}
      </p>
      {mapOpen && (
        <MapOverlay
          panels={panels}
          activeIndex={active - 1}
          onClose={() => setMapOpen(false)}
          onPick={(i) => {
            setMapOpen(false);
            goTo(i + 1);
          }}
        />
      )}
    </FloorNavContext.Provider>
  );
}
