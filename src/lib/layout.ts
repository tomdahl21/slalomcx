import { GRID_COLS, GRID_ROWS, type Block, type Pos } from "@/lib/schema/block";

/** Starting size of each block type on the free grid. Rows are short (7% of the panel height). */
export function freeSize(b: Block): { w: number; h: number } {
  switch (b.type) {
    case "statement":
      return { w: 7, h: 3 };
    case "portrait":
      return { w: 4, h: 6 };
    case "media":
      return { w: 6, h: 6 };
    case "work":
      return { w: 5, h: 7 };
    case "whyHere":
      return { w: 5, h: 5 };
    case "object":
      return { w: 3, h: 4 };
    case "askMe":
    case "colleagueNote":
      return { w: 4, h: 3 };
    default:
      return { w: 4, h: 2 };
  }
}

const overlaps = (a: Pos, b: Pos) =>
  a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;

/** The first free spot, reading left to right then down, or null if the grid is full. */
export function findSpot(taken: Pos[], w: number, h: number): Pos | null {
  for (let row = 0; row + h <= GRID_ROWS; row++) {
    for (let col = 0; col + w <= GRID_COLS; col++) {
      const p = { col, row, w, h };
      if (!taken.some((t) => overlaps(t, p))) return p;
    }
  }
  return null;
}

/** Same, shrinking the block until it fits. Free placement always finds room for a 2×2. */
export function placeNew(blocks: Block[], b: Block): Pos | null {
  const taken = blocks.flatMap((x) => (x.pos ? [x.pos] : []));
  let { w, h } = freeSize(b);
  for (;;) {
    const p = findSpot(taken, w, h);
    if (p) return p;
    if (w <= 2 && h <= 2) return null;
    w = Math.max(2, w - 1);
    h = Math.max(2, h - 1);
  }
}

/**
 * Stack to free: shelves, left to right, so reading order (and so the mobile order) stays the same.
 * Returns null when the blocks won't fit on the grid.
 */
export function toFree(blocks: Block[]): Block[] | null {
  const out: Block[] = [];
  let col = 0;
  let top = 0;
  let shelf = 0;
  for (const b of blocks) {
    const { w, h } = freeSize(b);
    if (col + w > GRID_COLS) {
      top += shelf;
      col = 0;
      shelf = 0;
    }
    if (top + h > GRID_ROWS) return null;
    out.push({ ...b, pos: { col, row: top, w, h } });
    col += w;
    shelf = Math.max(shelf, h);
  }
  return out;
}

/** Free to stack: reading order, top-left to bottom-right, the same order mobile uses. */
export function toStack(blocks: Block[]): Block[] {
  return readingOrder(blocks).map(({ pos: _p, ...b }) => {
    void _p;
    return b as Block;
  });
}

export function readingOrder(blocks: Block[]): Block[] {
  return [...blocks].sort((a, b) => (a.pos?.row ?? 0) - (b.pos?.row ?? 0) || (a.pos?.col ?? 0) - (b.pos?.col ?? 0));
}

/** Keep a position on the grid. */
export function clampPos(p: Pos): Pos {
  const w = Math.max(1, Math.min(GRID_COLS, p.w));
  const h = Math.max(1, Math.min(GRID_ROWS, p.h));
  return {
    ...p,
    w,
    h,
    col: Math.max(0, Math.min(GRID_COLS - w, p.col)),
    row: Math.max(0, Math.min(GRID_ROWS - h, p.row)),
  };
}

/** Move an item from one index to another. */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}
