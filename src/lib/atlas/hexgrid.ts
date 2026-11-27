// The Atlas honeycomb (Sprint 80). Pointy-top hexagons in "odd-r" offset
// coordinates: odd rows are shifted half a cell to the right. Pure functions,
// no DOM — the view, the panel and "Arrange for me" all build on these.

export type Cell = { c: number; r: number };
export type Pt = { x: number; y: number };

/** Circumradius of one hexagon in world units. */
export const R = 34;
/** Horizontal distance between neighbouring centres. */
export const HW = Math.sqrt(3) * R;
/** Vertical distance between rows. */
export const RH = 1.5 * R;

export const cellKey = (c: number, r: number) => `${c},${r}`;

export function center(c: number, r: number): Pt {
  return { x: HW * (c + 0.5 * (r & 1)), y: RH * r };
}

function toCube(c: number, r: number) {
  return { x: c - (r - (r & 1)) / 2, z: r };
}
function fromCube(x: number, z: number): Cell {
  return { c: x + (z - (z & 1)) / 2, r: z };
}

/** The cell under a world point (cube rounding). */
export function cellAt(px: number, py: number): Cell {
  const q = ((Math.sqrt(3) / 3) * px - py / 3) / R;
  const rr = ((2 / 3) * py) / R;
  const cx = q, cz = rr, cy = -cx - cz;
  let rx = Math.round(cx), rz = Math.round(cz);
  const ry = Math.round(cy);
  const dx = Math.abs(rx - cx), dy = Math.abs(ry - cy), dz = Math.abs(rz - cz);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy <= dz) rz = -rx - ry;
  return fromCube(rx, rz);
}

export function neighbours(c: number, r: number): Cell[] {
  const d =
    r & 1
      ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
      : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  return d.map(([dc, dr]) => ({ c: c + dc, r: r + dr }));
}

/** SVG `points` for a hexagon of circumradius `s` centred on 0,0. */
export function hexPoints(s: number): string {
  const p: string[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 180) * (60 * k - 90);
    p.push(`${(s * Math.cos(a)).toFixed(2)},${(s * Math.sin(a)).toFixed(2)}`);
  }
  return p.join(" ");
}

/** Occupancy: "c,r" → item key. */
export type Occupancy = Map<string, string>;

/** Free cells touching any placed hexagon (ignoring the ones being moved). */
export function dockSlots(
  placed: Iterable<[string, Cell]>,
  occ: Occupancy,
  ignore?: Set<string>,
): Cell[] {
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const [key, p] of placed) {
    if (ignore?.has(key)) continue;
    for (const n of neighbours(p.c, p.r)) {
      const id = cellKey(n.c, n.r);
      const who = occ.get(id);
      if ((!who || ignore?.has(who)) && !seen.has(id)) {
        seen.add(id);
        out.push(n);
      }
    }
  }
  return out;
}

/**
 * Where a single dragged hexagon lands: the cell under the pointer, unless it
 * would float alone and a docking slot is within ~1.35 cells — then it docks.
 */
export function magnetTarget(
  w: Pt,
  placed: Iterable<[string, Cell]>,
  occ: Occupancy,
  ignore: Set<string>,
): Cell {
  const raw = cellAt(w.x, w.y);
  const who = occ.get(cellKey(raw.c, raw.r));
  if (who && !ignore.has(who)) return raw; // a swap
  const touching = neighbours(raw.c, raw.r).some((n) => {
    const k = occ.get(cellKey(n.c, n.r));
    return !!k && !ignore.has(k);
  });
  if (touching) return raw;
  let best: Cell | null = null;
  let bd = HW * 1.35;
  for (const n of dockSlots(placed, occ, ignore)) {
    const c = center(n.c, n.r);
    const d = Math.hypot(c.x - w.x, c.y - w.y);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best ?? raw;
}

/** The nearest free cell to `cell` (breadth-first over neighbours). */
export function freeNear(cell: Cell, occ: Occupancy): Cell {
  if (!occ.has(cellKey(cell.c, cell.r))) return cell;
  const seen = new Set([cellKey(cell.c, cell.r)]);
  const queue = [cell];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of neighbours(cur.c, cur.r)) {
      const k = cellKey(n.c, n.r);
      if (seen.has(k)) continue;
      seen.add(k);
      if (!occ.has(k)) return n;
      queue.push(n);
    }
  }
  return cell;
}

/** Every key connected to `key` through touching hexagons. */
export function clusterOf(key: string, pos: Map<string, Cell>, occ: Occupancy): string[] {
  const seen = new Set([key]);
  const out = [key];
  const q = [key];
  while (q.length) {
    const p = pos.get(q.shift()!)!;
    for (const n of neighbours(p.c, p.r)) {
      const other = occ.get(cellKey(n.c, n.r));
      // skip cells reserved by items hidden from the map (no position known)
      if (other && !seen.has(other) && pos.has(other)) {
        seen.add(other);
        out.push(other);
        q.push(other);
      }
    }
  }
  return out;
}

/**
 * Shift every member by the same cube offset that takes `anchor` to `to`, so a
 * cluster keeps its shape on any row parity. `ok` is false when a target cell
 * holds something outside the cluster.
 */
export function shiftCluster(
  members: string[],
  anchor: string,
  to: Cell,
  pos: Map<string, Cell>,
  occ: Occupancy,
): { cells: Cell[]; ok: boolean } {
  const a = pos.get(anchor)!;
  const ac = toCube(a.c, a.r), tc = toCube(to.c, to.r);
  const dx = tc.x - ac.x, dz = tc.z - ac.z;
  const set = new Set(members);
  let ok = true;
  const cells = members.map((k) => {
    const p = pos.get(k)!;
    const cu = toCube(p.c, p.r);
    const n = fromCube(cu.x + dx, cu.z + dz);
    const who = occ.get(cellKey(n.c, n.r));
    if (who && !set.has(who)) ok = false;
    return n;
  });
  return { cells, ok };
}

/**
 * A band of `n` cells, `cols` wide, starting at (col0,row0), filled in a wavy
 * order so consecutive groups meet along a soft, uneven edge (like the
 * "Pattern of my life" poster). Returns cells in fill order.
 */
export function bandCells(n: number, col0: number, row0: number, cols: number, phase: number): Cell[] {
  const rows = Math.max(1, Math.ceil(n / cols));
  const cells: (Cell & { k: number })[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      cells.push({ c: col0 + c, r: row0 + r, k: c * 0.9 + Math.sin(r * 1.3 + phase) * 1.6 + r * 0.25 });
  cells.sort((a, b) => a.k - b.k);
  return cells.slice(0, n).map(({ c, r }) => ({ c, r }));
}
