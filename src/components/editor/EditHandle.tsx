import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Block } from "@/lib/schema";
import { useEditor } from "./EditorContext";
import { blockLabel } from "./labels";

/** How the renderer is laying blocks out right now. Free moves only make sense on the real grid. */
export type LayoutKind = "bench" | "hero" | "free" | "column";

const focusHandle = (id: string) =>
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`.panel.is-editing [data-id="${CSS.escape(id)}"] .edit-hit`)?.focus(),
  );

/** One grid cell in pixels, read from the grid itself so it's right at any width. */
function cellOf(grid: HTMLElement) {
  const cs = getComputedStyle(grid);
  const colGap = parseFloat(cs.columnGap) || 0;
  const rowGap = parseFloat(cs.rowGap) || 0;
  const inner = grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const row = parseFloat(cs.gridTemplateRows.split(" ")[0]) || 40;
  return { col: (inner + colGap) / 12, row: row + rowGap };
}

/**
 * Sits over a block while editing. Click (or Enter) picks it. With a mouse or pen you can drag it:
 * in a stack it moves to where you drop it, on the free grid it snaps to the nearest cell, and the
 * corner handle resizes it. Every drag has a keyboard path: Alt and arrows in a stack, arrows on the
 * grid, Shift and arrows to resize. Touch uses the buttons, so it never fights with scrolling.
 */
export function EditHandle({ b, layout }: { b: Block; layout: LayoutKind }) {
  const ed = useEditor();
  const dragged = useRef(false);
  if (!ed.data) return null;
  const blocks = ed.data.space.blocks;
  const i = blocks.findIndex((x) => x.id === b.id);
  const selected = ed.selected === b.id;
  const flagged = ed.issues.some((x) => x.blockId === b.id);
  const label = blockLabel(b);
  const free = layout === "free" && !!b.pos;
  const reorderable = ed.data.space.placement === "stack";

  const drag = (e: ReactPointerEvent<HTMLElement>, mode: "move" | "resize") => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    if (mode === "move" && !free && !reorderable) return;
    const handle = e.currentTarget;
    const shell = handle.closest<HTMLElement>(".block-shell")!;
    const grid = shell.parentElement!;
    const start = { x: e.clientX, y: e.clientY };
    const cell = free ? cellOf(grid) : null;
    let moved = false;
    let target = i;
    let marked: HTMLElement | null = null;

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) {
        moved = true;
        shell.classList.add("is-dragging");
      }
      if (mode === "resize" && cell && b.pos) {
        const w = Math.max(1, Math.min(12 - b.pos.col, b.pos.w + Math.round(dx / cell.col)));
        const h = Math.max(1, Math.min(24 - b.pos.row, b.pos.h + Math.round(dy / cell.row)));
        shell.style.gridColumn = `${b.pos.col + 1} / span ${w}`;
        shell.style.gridRow = `${b.pos.row + 1} / span ${h}`;
        return;
      }
      shell.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      if (!free) {
        const over = [...grid.querySelectorAll<HTMLElement>(":scope > .block-shell")].find((el) => {
          if (el === shell) return false;
          const r = el.getBoundingClientRect();
          return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
        });
        if (marked && marked !== over) delete marked.dataset.dropTarget;
        marked = over ?? null;
        if (over) {
          over.dataset.dropTarget = "on";
          target = blocks.findIndex((x) => x.id === over.dataset.id);
        }
      }
    };

    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (marked) delete marked.dataset.dropTarget;
      shell.classList.remove("is-dragging");
      shell.style.transform = "";
      if (!moved) return;
      dragged.current = true;
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (cell && b.pos) {
        if (mode === "resize") {
          shell.style.gridColumn = "";
          shell.style.gridRow = "";
          ed.setPos(b.id, {
            ...b.pos,
            w: Math.max(1, b.pos.w + Math.round(dx / cell.col)),
            h: Math.max(1, b.pos.h + Math.round(dy / cell.row)),
          });
        } else {
          ed.setPos(b.id, {
            ...b.pos,
            col: b.pos.col + Math.round(dx / cell.col),
            row: b.pos.row + Math.round(dy / cell.row),
          });
        }
      } else if (target !== i) ed.moveBlockTo(b.id, target);
      ed.select(b.id);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onKey = (e: KeyboardEvent) => {
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const d = arrows[e.key];
    if (e.key === "Delete" || e.key === "Backspace") {
      if (b.type === "colleagueNote") return;
      e.preventDefault();
      ed.removeBlock(b.id);
      return;
    }
    if (!d) return;
    if (free && b.pos) {
      e.preventDefault();
      const p = b.pos;
      ed.setPos(
        b.id,
        e.shiftKey ? { ...p, w: p.w + d[0], h: p.h + d[1] } : { ...p, col: p.col + d[0], row: p.row + d[1] },
      );
      ed.select(b.id);
    } else if (reorderable && e.altKey) {
      e.preventDefault();
      ed.moveBlock(b.id, (d[0] || d[1]) < 0 ? -1 : 1);
      focusHandle(b.id);
    }
  };

  const hint = free
    ? "Arrow keys move it, Shift and arrows resize it."
    : reorderable
      ? "Alt and arrow keys move it."
      : undefined;

  return (
    <>
      <button
        type="button"
        className={`edit-hit ${selected ? "is-selected" : ""} ${flagged ? "is-flagged" : ""} ${free || reorderable ? "is-movable" : ""}`}
        aria-label={`Edit ${label.toLowerCase()}`}
        aria-pressed={selected}
        aria-description={hint}
        onPointerDown={(e) => drag(e, "move")}
        onKeyDown={onKey}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          ed.select(selected ? null : b.id);
        }}
      >
        <span className="edit-tag">{label}</span>
      </button>
      {selected && free && (
        <span
          className="edit-resize"
          aria-hidden
          title="Drag to resize"
          onPointerDown={(e) => {
            e.stopPropagation();
            drag(e, "resize");
          }}
        />
      )}
      {selected && (
        <div className="edit-tools" role="toolbar" aria-label={`${label} block`}>
          {reorderable && (
            <>
              <button
                type="button"
                disabled={i <= 0}
                onClick={() => {
                  ed.moveBlock(b.id, -1);
                  focusHandle(b.id);
                }}
                aria-label="Move earlier"
              >
                ←
              </button>
              <button
                type="button"
                disabled={i >= blocks.length - 1}
                onClick={() => {
                  ed.moveBlock(b.id, 1);
                  focusHandle(b.id);
                }}
                aria-label="Move later"
              >
                →
              </button>
            </>
          )}
          {b.type !== "colleagueNote" && (
            <button type="button" onClick={() => ed.removeBlock(b.id)}>
              Remove
            </button>
          )}
        </div>
      )}
    </>
  );
}
