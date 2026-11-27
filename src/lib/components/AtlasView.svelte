<script lang="ts">
  // The Atlas (Sprint 80): a hexagon map of notes, blueprints and boards.
  // One hexagon = one entity, colour = its group, a shimmer = highlighted.
  // SVG hexagons under a camera <g> (viewport-sized svg, never a giant layer),
  // an HTML layer for headers + short notes, pointer events for every drag
  // (HTML5 DnD is unreliable in WKWebView). Geometry: $lib/atlas/hexgrid.ts.
  import { onMount } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import { parseSqlUtc } from "$lib/tasktime";
  import type { AtlasCell, AtlasKind, AtlasText, AtlasTextKind } from "$lib/ipc";
  import {
    R, HW, center, cellAt, cellKey, hexPoints, dockSlots, magnetTarget, freeNear,
    clusterOf, shiftCluster, bandCells, neighbours, type Cell, type Occupancy,
  } from "$lib/atlas/hexgrid";
  import AtlasPanel, { type AtlasItem, type ReadingInfo } from "$lib/components/AtlasPanel.svelte";

  const PTS = hexPoints(R * 0.975);
  const RING = hexPoints(R * 0.975 + 2.6);
  const SLOT = hexPoints(R * 0.92);
  const UNGROUPED = "#b9b7b0";
  const KIND_LABEL: Record<AtlasKind, string> = { note: "Note", blueprint: "Blueprint", board: "Board" };
  const REDUCED = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- entities (archived ones stay off the map but keep their cell) ----------
  function shortDate(s: string) {
    const d = parseSqlUtc(s);
    return d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
  }
  const items = $derived.by<AtlasItem[]>(() => [
    ...app.notes.filter((n) => !n.archived).map((n) => ({
      key: `note:${n.id}`, kind: "note" as const, id: n.id, title: n.title || "Untitled", meta: `edited ${shortDate(n.updatedAt)}`,
    })),
    ...app.blueprints.filter((b) => !b.archived).map((b) => ({
      key: `blueprint:${b.id}`, kind: "blueprint" as const, id: b.id, title: b.title || "Untitled", meta: `${b.nodeCount} nodes`,
    })),
    ...app.feedbackBoards.filter((b) => !b.archived).map((b) => ({
      key: `board:${b.id}`, kind: "board" as const, id: b.id, title: b.title || "Untitled", meta: `${b.cardCount} cards`,
    })),
  ]);
  const byKey = $derived(new Map(items.map((i) => [i.key, i])));
  const atlas = $derived(app.atlas);
  const groups = $derived(atlas?.groups ?? []);
  const groupById = $derived(new Map(groups.map((g) => [g.id, g])));
  const hlRaw = $derived(atlas?.meta.hlColor ?? "accent");
  const hlFill = $derived(hlRaw === "accent" ? "var(--accent)" : hlRaw);

  type Placed = { item: AtlasItem; cell: AtlasCell };
  const placed = $derived.by<Placed[]>(() => {
    const out: Placed[] = [];
    for (const cell of atlas?.cells ?? []) {
      const item = byKey.get(`${cell.kind}:${cell.entityId}`);
      if (item) out.push({ item, cell });
    }
    // highlighted last so their shimmer sits above the neighbours
    return out.sort((a, b) => Number(a.cell.highlighted) - Number(b.cell.highlighted));
  });
  const cellByKey = $derived(new Map(placed.map((p) => [p.item.key, p.cell])));
  const pos = $derived(new Map(placed.map((p) => [p.item.key, { c: p.cell.col, r: p.cell.row } as Cell])));
  // occupancy covers EVERY stored cell, including archived items that are
  // hidden from the map — their spot stays reserved (the DB keeps one per cell)
  const occ = $derived<Occupancy>(
    new Map((atlas?.cells ?? []).map((c) => [cellKey(c.col, c.row), `${c.kind}:${c.entityId}`])),
  );
  const unplaced = $derived(items.filter((i) => !cellByKey.has(i.key)));

  function colorOf(cell: AtlasCell) {
    if (cell.highlighted) return hlFill;
    return (cell.groupId !== null && groupById.get(cell.groupId)?.color) || UNGROUPED;
  }
  function inkOn(color: string) {
    if (!color.startsWith("#")) return "#ffffff";
    const n = parseInt(color.slice(1), 16);
    const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.55 ? "#1d1d1f" : "#ffffff";
  }
  function wrap(t: string, n: number, lines: number) {
    const out: string[] = [];
    let cur = "";
    for (const w of t.split(/\s+/)) {
      if ((cur + " " + w).trim().length <= n) cur = (cur + " " + w).trim();
      else { if (cur) out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, n - 1) + "…"; }
    return out.map((l) => (l.length > n + 2 ? l.slice(0, n) + "…" : l));
  }

  // ---------- camera ----------
  let mapEl = $state<HTMLDivElement>();
  let textLayer = $state<HTMLDivElement>();
  let cam = $state({ x: 40, y: 30, s: 1 });
  let vw = $state(800), vh = $state(600);
  const MINS = 0.25, MAXS = 3.2, TITLE_AT = 1.35;
  const titles = $derived(cam.s >= TITLE_AT);
  let flight = 0;
  let camSaveT: ReturnType<typeof setTimeout> | undefined;
  function persistCam() {
    clearTimeout(camSaveT);
    camSaveT = setTimeout(() => { try { localStorage.setItem("atlasCam", JSON.stringify(cam)); } catch {} }, 300);
  }
  function stopFlight() { if (flight) { cancelAnimationFrame(flight); flight = 0; } }
  function flyTo(t: { x: number; y: number; s: number }, ms = 900) {
    stopFlight();
    if (REDUCED) { cam = t; persistCam(); return; }
    const f = { ...cam }, t0 = performance.now();
    const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms), e = ease(u);
      cam = {
        x: f.x + (t.x - f.x) * e,
        y: f.y + (t.y - f.y) * e,
        s: Math.exp(Math.log(f.s) + (Math.log(t.s) - Math.log(f.s)) * e), // even-feeling zoom
      };
      if (u < 1) flight = requestAnimationFrame(step);
      else { flight = 0; persistCam(); }
    };
    flight = requestAnimationFrame(step);
  }
  function zoomAt(f: number, sx: number, sy: number) {
    stopFlight();
    const ns = Math.max(MINS, Math.min(MAXS, cam.s * f));
    const k = ns / cam.s;
    cam = { x: sx - (sx - cam.x) * k, y: sy - (sy - cam.y) * k, s: ns };
    persistCam();
  }
  function toWorld(cx: number, cy: number) {
    const r = mapEl!.getBoundingClientRect();
    return { x: (cx - r.left - cam.x) / cam.s, y: (cy - r.top - cam.y) / cam.s };
  }
  function overMap(cx: number, cy: number) {
    const r = mapEl!.getBoundingClientRect();
    return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
  }
  function overPanel(cx: number, cy: number) {
    const el = document.elementFromPoint(cx, cy);
    return !!el?.closest(".atlas-panel");
  }
  function bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of placed) {
      const c = center(p.cell.col, p.cell.row);
      x0 = Math.min(x0, c.x - HW / 2); x1 = Math.max(x1, c.x + HW / 2);
      y0 = Math.min(y0, c.y - R); y1 = Math.max(y1, c.y + R);
    }
    for (const el of Array.from(textLayer?.children ?? []) as HTMLElement[]) {
      const t = atlas?.texts.find((x) => String(x.id) === el.dataset.id);
      if (!t) continue;
      x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y);
      x1 = Math.max(x1, t.x + el.offsetWidth); y1 = Math.max(y1, t.y + el.offsetHeight);
    }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }
  function fitCam() {
    const b = bounds();
    if (!b) return { x: vw / 2 - 200, y: 80, s: 1 };
    const pad = 40;
    const s = Math.max(MINS, Math.min(1.6, (vw - 70 - pad) / Math.max(1, b.x1 - b.x0)));
    return { s, x: pad - b.x0 * s, y: pad - b.y0 * s };
  }
  function camFor(x0: number, y0: number, x1: number, y1: number, maxS = 1.8) {
    const s = Math.max(MINS, Math.min(maxS, (vw - 90) / Math.max(1, x1 - x0), (vh - 110) / Math.max(1, y1 - y0)));
    return { s, x: vw / 2 - ((x0 + x1) / 2) * s, y: (vh - 40) / 2 - ((y0 + y1) / 2) * s };
  }

  // vertical position marker
  const vbar = $derived.by(() => {
    void placed; void atlas?.texts;
    const b = bounds() ?? { x0: 0, y0: 0, x1: 600, y1: 400 };
    const vy0 = -cam.y / cam.s, vy1 = (vh - cam.y) / cam.s;
    const top = Math.min(b.y0 - 200, vy0), bot = Math.max(b.y1 + 400, vy1), span = bot - top;
    const bh = Math.max(1, vh - 28);
    const th = Math.max(24, ((vy1 - vy0) / span) * bh);
    return { top, span, bh, th, tt: Math.min(bh - th, Math.max(0, ((vy0 - top) / span) * bh)) };
  });
  function jumpBar(e: PointerEvent) {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const wy = vbar.top + ((e.clientY - r.top) / vbar.bh) * vbar.span;
    flyTo({ x: cam.x, y: vh / 2 - wy * cam.s, s: cam.s }, 450);
  }

  // ---------- selection, hover, panel ----------
  let selectedKey = $state<string | null>(null);
  let selectedText = $state<number | null>(null);
  let editingText = $state<number | null>(null);
  let hoverKey = $state<string | null>(null);
  let hoverGroup = $state<number | null>(null);
  let panelOpen = $state(true);
  let landedKey = $state<string | null>(null);
  let intro = $state(false);

  const reading = $derived.by<ReadingInfo | null>(() => {
    const key = hoverKey ?? selectedKey;
    const item = key ? byKey.get(key) : undefined;
    if (!item) return null;
    const cell = cellByKey.get(item.key);
    let near = 0;
    if (cell) for (const n of neighbours(cell.col, cell.row)) if (occ.has(cellKey(n.c, n.r))) near++;
    const g = cell?.groupId != null ? groupById.get(cell.groupId) : undefined;
    return {
      item,
      color: cell ? colorOf(cell) : UNGROUPED,
      groupName: cell ? (g?.name ?? "No group") : null,
      neighbours: near,
      highlighted: !!cell?.highlighted,
    };
  });

  // ---------- focus (dim the rest): tour + group spotlight ----------
  let tour = $state<{ steps: { label: string; y0: number; y1: number }[]; i: number } | null>(null);
  let tourLit = $state<Set<string> | null>(null);
  const lit = $derived.by<Set<string> | null>(() => {
    if (tourLit) return tourLit;
    if (hoverGroup !== null) return new Set(placed.filter((p) => p.cell.groupId === hoverGroup).map((p) => p.item.key));
    return null;
  });

  function tourSteps() {
    const heads = (atlas?.texts ?? []).filter((t) => t.kind !== "note").sort((a, b) => a.y - b.y);
    const b = bounds() ?? { x0: 0, y0: 0, x1: 600, y1: 400 };
    if (!heads.length) return [{ label: "Your map", y0: b.y0, y1: b.y1 }];
    return heads.map((h, i) => ({
      label: h.text.split("\n")[0],
      y0: h.y - 30,
      y1: i + 1 < heads.length ? heads[i + 1].y - 16 : b.y1 + 20,
    }));
  }
  let panelBeforeTour = true;
  function showStep(i: number) {
    if (!tour) return;
    const st = tour.steps[(tour.i = Math.max(0, Math.min(tour.steps.length - 1, i)))];
    const set = new Set<string>();
    for (const p of placed) { const c = center(p.cell.col, p.cell.row); if (c.y >= st.y0 && c.y <= st.y1) set.add(p.item.key); }
    for (const t of atlas?.texts ?? []) if (t.y >= st.y0 - 10 && t.y <= st.y1) set.add(`t:${t.id}`);
    tourLit = set;
    const b = bounds() ?? { x0: 0, y0: 0, x1: 600, y1: 400 };
    flyTo(camFor(b.x0 - 10, st.y0, b.x1 + 10, st.y1, 1.7), 1000);
  }
  function startTour() {
    selectedKey = null; selectedText = null;
    panelBeforeTour = panelOpen; panelOpen = false;
    tour = { steps: tourSteps(), i: 0 };
    // wait for the panel to collapse so the framing uses the wider canvas
    requestAnimationFrame(() => showStep(0));
  }
  function endTour() {
    if (!tour) return;
    tour = null; tourLit = null; panelOpen = panelBeforeTour;
    requestAnimationFrame(() => flyTo(fitCam(), 700));
  }

  // ---------- drag state ----------
  type Drag =
    | { kind: "pan"; sx: number; sy: number; cx: number; cy: number; live: boolean }
    | { kind: "text"; id: number; sx: number; sy: number; ox: number; oy: number; live: boolean }
    | { kind: "hex"; key: string; members: string[]; sx: number; sy: number; live: boolean; target: Cell | { cells: Cell[]; ok: boolean } | null }
    | { kind: "tray"; key: string; sx: number; sy: number; live: boolean; target: Cell | null };
  let drag: Drag | null = null;
  let movingKeys = $state<Set<string>>(new Set());
  let docks = $state<Cell[]>([]);
  let preview = $state<{ cells: Cell[]; ok: boolean } | null>(null);
  let ghost = $state<{ x: number; y: number; color: string; label: string } | null>(null);
  let textDrag = $state<{ id: number; x: number; y: number } | null>(null);
  let dropOnPanel = $state(false);
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; s: number } | null = null;

  function placedEntries(): [string, Cell][] { return [...pos.entries()]; }
  function groupForCell(cell: Cell, except?: string): number | null {
    const tally = new Map<number, number>();
    let best: number | null = null, bn = 0;
    for (const n of neighbours(cell.c, cell.r)) {
      const k = occ.get(cellKey(n.c, n.r));
      if (!k || k === except) continue;
      const g = cellByKey.get(k)?.groupId;
      if (g == null) continue;
      const v = (tally.get(g) ?? 0) + 1;
      tally.set(g, v);
      if (v > bn) { bn = v; best = g; }
    }
    return best ?? atlas?.meta.activeGroupId ?? null;
  }
  function showGhost(key: string, cx: number, cy: number, label?: string) {
    const item = byKey.get(key);
    const cell = cellByKey.get(key);
    ghost = { x: cx, y: cy, color: cell ? colorOf(cell) : UNGROUPED, label: label ?? item?.title ?? "" };
  }
  function clearDragVisuals() {
    ghost = null; preview = null; docks = []; dropOnPanel = false; movingKeys = new Set();
  }
  function land(key: string) {
    landedKey = key;
    setTimeout(() => { if (landedKey === key) landedKey = null; }, 900);
  }

  // place from the tray
  async function placeItem(key: string, cell: Cell) {
    const item = byKey.get(key);
    if (!item) return;
    const target = occ.has(cellKey(cell.c, cell.r)) ? freeNear(cell, occ) : cell;
    const groupId = groupForCell(target, key);
    await app.atlasSaveCells([{ kind: item.kind, entityId: item.id, col: target.c, row: target.r, groupId, highlighted: false }]);
    selectedKey = key; land(key);
    const g = groupId !== null ? groupById.get(groupId) : undefined;
    app.setFlash(g ? `Placed in ${g.name}` : "Placed on the map", 1600);
  }
  function placeNearCenter(key: string) {
    const w = { x: (vw / 2 - cam.x) / cam.s, y: (vh / 2 - cam.y) / cam.s };
    let best: Cell | null = null, bd = Infinity;
    for (const n of dockSlots(placedEntries(), occ)) {
      const c = center(n.c, n.r), d = Math.hypot(c.x - w.x, c.y - w.y);
      if (d < bd) { bd = d; best = n; }
    }
    void placeItem(key, best ?? cellAt(w.x, w.y));
  }
  async function moveOne(key: string, to: Cell) {
    const cell = cellByKey.get(key);
    if (!cell) return;
    const other = occ.get(cellKey(to.c, to.r));
    const batch: AtlasCell[] = [{ ...cell, col: to.c, row: to.r }];
    if (other && other !== key) {
      const oc = cellByKey.get(other);
      if (!oc) { app.setFlash("That spot is kept for an archived item", 2200); return; }
      batch.push({ ...oc, col: cell.col, row: cell.row }); // swap
    }
    await app.atlasSaveCells(batch);
    selectedKey = key; land(key);
  }
  async function moveCluster(members: string[], cells: Cell[], anchor: string) {
    const batch = members.map((k, i) => ({ ...cellByKey.get(k)!, col: cells[i].c, row: cells[i].r }));
    await app.atlasSaveCells(batch);
    selectedKey = anchor; land(anchor);
  }
  async function takeOff(key: string) {
    const item = byKey.get(key);
    if (!item) return;
    if (selectedKey === key) selectedKey = null;
    if (hoverKey === key) hoverKey = null;
    await app.atlasRemoveCell(item.kind, item.id);
    app.setFlash("Taken off the map", 1500);
  }

  // ---------- pointer handling on the map ----------
  function onPointerDown(e: PointerEvent) {
    const target = e.target as Element;
    if (target.closest(".atlas-ui")) return;
    stopFlight();
    const txEl = target.closest<HTMLElement>(".atx");
    if (txEl && Number(txEl.dataset.id) === editingText) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: cam.s };
      drag = null;
      return;
    }
    // capture only once a drag goes live, so plain clicks and double-clicks
    // still reach the hexagon / header under the pointer
    const hexEl = target.closest<SVGGElement>(".hex");
    if (hexEl) {
      const key = hexEl.dataset.key!;
      drag = { kind: "hex", key, members: e.shiftKey ? clusterOf(key, pos, occ) : [key], sx: e.clientX, sy: e.clientY, live: false, target: null };
      return;
    }
    if (txEl) {
      const t = atlas?.texts.find((x) => x.id === Number(txEl.dataset.id));
      if (t) drag = { kind: "text", id: t.id, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, live: false };
      return;
    }
    drag = { kind: "pan", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, live: false };
  }

  function onPointerMove(e: PointerEvent) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      const r = mapEl!.getBoundingClientRect();
      zoomAt((pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d / cam.s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      return;
    }
    if (!drag || drag.kind === "tray") return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.live && Math.hypot(dx, dy) < 5) return;
    if (!drag.live) {
      drag.live = true;
      try { mapEl!.setPointerCapture(e.pointerId); } catch {}
      if (drag.kind === "hex") {
        movingKeys = new Set(drag.members);
        if (drag.members.length === 1) docks = dockSlots(placedEntries(), occ, new Set(drag.members));
      }
    }
    if (drag.kind === "pan") {
      cam = { ...cam, x: drag.cx + dx, y: drag.cy + dy };
    } else if (drag.kind === "text") {
      textDrag = { id: drag.id, x: Math.round(drag.ox + dx / cam.s), y: Math.round(drag.oy + dy / cam.s) };
    } else if (drag.kind === "hex") {
      const many = drag.members.length > 1;
      showGhost(drag.key, e.clientX, e.clientY, many ? `Moving ${drag.members.length} hexagons` : undefined);
      dropOnPanel = !many && overPanel(e.clientX, e.clientY);
      if (!overMap(e.clientX, e.clientY) || overPanel(e.clientX, e.clientY)) { preview = null; drag.target = null; return; }
      const w = toWorld(e.clientX, e.clientY);
      const ign = new Set(drag.members);
      const cell = many || e.altKey ? cellAt(w.x, w.y) : magnetTarget(w, placedEntries(), occ, ign);
      if (many) {
        const t = shiftCluster(drag.members, drag.key, cell, pos, occ);
        preview = t; drag.target = t;
      } else {
        preview = { cells: [cell], ok: true }; drag.target = cell;
      }
    }
  }

  function onPointerUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) { pinch = null; persistCam(); } return; }
    const d = drag;
    if (!d || d.kind === "tray") return;
    drag = null;
    if (d.kind === "pan") {
      if (d.live) persistCam();
      else { selectedKey = null; selectedText = null; }
      return;
    }
    if (d.kind === "text") {
      const t = atlas?.texts.find((x) => x.id === d.id);
      if (d.live && t && textDrag) void app.atlasUpdateText({ ...t, x: textDrag.x, y: textDrag.y });
      else { selectedText = d.id; selectedKey = null; }
      textDrag = null;
      return;
    }
    // hex
    const many = d.members.length > 1;
    const target = d.target;
    const onPanel = !many && overPanel(e.clientX, e.clientY);
    clearDragVisuals();
    if (!d.live) { selectedKey = d.key; selectedText = null; return; }
    if (onPanel) { void takeOff(d.key); return; }
    if (!target) return;
    if ("cells" in target) {
      if (target.ok) void moveCluster(d.members, target.cells, d.key);
      else app.setFlash("Something is in the way", 1600);
    } else void moveOne(d.key, target);
  }

  function onPointerCancel(e: PointerEvent) {
    pointers.delete(e.pointerId);
    pinch = null;
    if (drag) { drag = null; clearDragVisuals(); textDrag = null; }
  }

  // tray → map (the drag starts in the panel, so listen on the window)
  function onTrayPointerDown(e: PointerEvent, key: string) {
    e.preventDefault();
    drag = { kind: "tray", key, sx: e.clientX, sy: e.clientY, live: false, target: null };
  }
  function onWindowMove(e: PointerEvent) {
    if (!drag || drag.kind !== "tray") return;
    if (!drag.live && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    if (!drag.live) { drag.live = true; docks = dockSlots(placedEntries(), occ); }
    showGhost(drag.key, e.clientX, e.clientY);
    if (!overMap(e.clientX, e.clientY) || overPanel(e.clientX, e.clientY)) { preview = null; drag.target = null; return; }
    const w = toWorld(e.clientX, e.clientY);
    const cell = e.altKey ? cellAt(w.x, w.y) : magnetTarget(w, placedEntries(), occ, new Set());
    preview = { cells: [cell], ok: true }; drag.target = cell;
  }
  function onWindowUp() {
    if (!drag || drag.kind !== "tray") return;
    const d = drag;
    drag = null;
    clearDragVisuals();
    if (d.live && d.target) void placeItem(d.key, d.target);
  }

  // hover → reading card
  function onHexOver(e: PointerEvent) {
    if (drag?.live) return;
    const h = (e.target as Element).closest<SVGGElement>(".hex");
    if (h && h.dataset.key !== hoverKey) hoverKey = h.dataset.key!;
  }
  function onHexOut(e: PointerEvent) {
    const to = (e.relatedTarget as Element | null)?.closest?.(".hex");
    if (!to) hoverKey = null;
  }
  function onHexDblClick(e: MouseEvent) {
    const h = (e.target as Element).closest<SVGGElement>(".hex");
    const item = h ? byKey.get(h.dataset.key!) : undefined;
    if (item) void app.openAtlasItem(item.kind, item.id);
  }
  function onHexKey(e: KeyboardEvent, key: string) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectedKey = key; selectedText = null; }
  }

  // ---------- popover ----------
  const selCell = $derived(selectedKey ? cellByKey.get(selectedKey) : undefined);
  const selItem = $derived(selectedKey ? byKey.get(selectedKey) : undefined);
  let popEl = $state<HTMLDivElement>();
  const popPos = $derived.by(() => {
    if (!selCell) return null;
    const c = center(selCell.col, selCell.row);
    const sx = c.x * cam.s + cam.x, sy = c.y * cam.s + cam.y;
    const off = (HW * cam.s) / 2 + 16;
    let left = sx + off;
    if (left + 296 > vw - 20) left = sx - off - 290;
    const ph = popEl?.offsetHeight ?? 260;
    return { left: Math.max(10, left), top: Math.max(10, Math.min(sy - 70, vh - ph - 10)) };
  });
  const clusterSize = $derived(selectedKey && selCell ? clusterOf(selectedKey, pos, occ).length : 0);
  function toggleHighlight() {
    if (!selCell) return;
    void app.atlasSaveCells([{ ...selCell, highlighted: !selCell.highlighted }]);
  }
  function setGroup(id: number) {
    if (!selCell) return;
    void app.atlasSaveCells([{ ...selCell, groupId: id }]);
  }

  // ---------- headers + short notes ----------
  // Size = font size in world px (null → the kind's default). The box width
  // scales with it so a bigger header wraps the same way, only larger.
  const DEFAULT_SIZE: Record<AtlasTextKind, number> = { h1: 68, h2: 26, note: 18 };
  const BASE_WIDTH: Record<AtlasTextKind, number> = { h1: 760, h2: 190, note: 250 };
  let textSize = $state<{ id: number; size: number } | null>(null);
  function sizeOf(t: AtlasText) {
    return textSize?.id === t.id ? textSize.size : (t.size ?? DEFAULT_SIZE[t.kind]);
  }
  function textStyle(t: AtlasText) {
    const fs = sizeOf(t);
    const w = Math.round((BASE_WIDTH[t.kind] * fs) / DEFAULT_SIZE[t.kind]);
    return `font-size:${fs}px;${t.kind === "h1" ? "max-width" : "width"}:${w}px`;
  }
  // drag the corner grip: the size follows the box's new width
  let resize: { id: number; s0: number; w0: number; sx: number; sy: number } | null = null;
  function startResize(e: PointerEvent, t: AtlasText) {
    e.stopPropagation();
    e.preventDefault();
    const box = (e.currentTarget as HTMLElement).closest(".atx") as HTMLElement;
    resize = { id: t.id, s0: sizeOf(t), w0: Math.max(20, box.getBoundingClientRect().width), sx: e.clientX, sy: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function moveResize(e: PointerEvent) {
    if (!resize) return;
    // diagonal drag: average the two axes so any corner pull feels natural
    const d = ((e.clientX - resize.sx) + (e.clientY - resize.sy) * 1.6) / 2;
    const size = Math.round(Math.max(8, Math.min(400, (resize.s0 * (resize.w0 + d)) / resize.w0)));
    textSize = { id: resize.id, size };
  }
  function endResize() {
    const r = resize;
    resize = null;
    const t = r ? atlas?.texts.find((x) => x.id === r.id) : undefined;
    if (t && textSize && textSize.id === t.id && textSize.size !== (t.size ?? DEFAULT_SIZE[t.kind])) {
      void app.atlasUpdateText({ ...t, size: textSize.size });
    }
    textSize = null;
  }

  async function addText(kind: AtlasTextKind) {
    const w = { x: Math.round((vw / 2 - 100 - cam.x) / cam.s), y: Math.round((vh / 2 - 30 - cam.y) / cam.s) };
    const t = await app.atlasCreateText(kind, w.x, w.y, kind === "note" ? "A short note" : "New header");
    if (t) { selectedText = t.id; selectedKey = null; editingText = t.id; }
  }
  function editable(node: HTMLElement, text: string) {
    node.textContent = text;
    node.focus();
    const rng = document.createRange();
    rng.selectNodeContents(node);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(rng);
  }
  function commitText(t: AtlasText, el: HTMLElement) {
    editingText = null;
    const v = el.innerText.replace(/\n+$/, "").trim();
    if (!v) { void app.atlasDeleteText(t.id); selectedText = null; return; }
    if (v !== t.text) void app.atlasUpdateText({ ...t, text: v });
  }
  function onTextKey(e: KeyboardEvent, t: AtlasText) {
    if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey && t.kind !== "note")) {
      e.preventDefault();
      (e.currentTarget as HTMLElement).blur();
    }
  }

  // ---------- groups + highlight colour (from the panel) ----------
  const PALETTE: [string, string][] = [
    ["Mustard", "#e9b949"], ["Slate blue", "#7fa3ad"], ["Stone", "#8d8d92"], ["Sand", "#c9b48a"], ["Vermilion", "#e0552f"],
    ["Lilac", "#c8b3d1"], ["Lime", "#c6c66f"], ["Charcoal", "#3d3d40"], ["Plum", "#7b5e94"],
  ];
  async function addGroup() {
    const used = new Set(groups.map((g) => g.color));
    const free = PALETTE.find(([, c]) => !used.has(c)) ?? PALETTE[groups.length % PALETTE.length];
    const g = await app.atlasCreateGroup("New group", free[1]);
    if (g) void app.atlasSetMeta(hlRaw, g.id);
    return g?.id ?? null;
  }

  // ---------- Arrange for me: one band per kind, below whatever is there ----------
  async function arrange() {
    if (!atlas || !unplaced.length) return;
    const wasEmpty = placed.length === 0 && atlas.texts.length === 0;
    let maxRow = -Infinity;
    for (const p of placed) maxRow = Math.max(maxRow, p.cell.row);
    let row0 = placed.length ? maxRow + 3 : 4;
    if (row0 % 2) row0++;
    const plan: [AtlasKind, string, string][] = [
      ["note", "Notes", "#7fa3ad"], ["blueprint", "Blueprints", "#e9b949"], ["board", "Boards", "#e0552f"],
    ];
    const cells: AtlasCell[] = [];
    const heads: [number, string][] = [];
    for (const [kind, name, color] of plan) {
      const list = unplaced.filter((i) => i.kind === kind);
      if (!list.length) continue;
      const g = groups.find((x) => x.name === name) ?? (await app.atlasCreateGroup(name, color));
      bandCells(list.length, 4, row0, 10, row0 * 0.37).forEach((c, i) =>
        cells.push({ kind, entityId: list[i].id, col: c.c, row: c.r, groupId: g?.id ?? null, highlighted: false }),
      );
      heads.push([center(0, row0).y - 26, name]);
      row0 += Math.ceil(list.length / 10) + 2;
      if (row0 % 2) row0++;
    }
    await app.atlasSaveCells(cells);
    if (wasEmpty) {
      await app.atlasCreateText("h1", 0, -14, "What I know");
      for (const [y, name] of heads) await app.atlasCreateText("h2", 0, y, name);
    }
    playIntro();
    requestAnimationFrame(() => requestAnimationFrame(() => flyTo(fitCam(), 800)));
  }

  // ---------- entrance ----------
  function playIntro() {
    if (REDUCED) return;
    intro = true;
    setTimeout(() => (intro = false), 2600);
  }
  function delayFor(c: AtlasCell, minRow: number) {
    return Math.round((c.row - minRow) * 55 + c.col * 18 + ((c.entityId * 37) % 60));
  }
  const minRow = $derived(placed.reduce((m, p) => Math.min(m, p.cell.row), Infinity));
  const minTextY = $derived((atlas?.texts ?? []).reduce((m, t) => Math.min(m, t.y), Infinity));

  // ---------- keyboard ----------
  function onKey(e: KeyboardEvent) {
    const a = document.activeElement as HTMLElement | null;
    if (a && (a.isContentEditable || a.tagName === "INPUT" || a.tagName === "TEXTAREA")) return;
    if (e.metaKey || e.ctrlKey) return;
    if (tour) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); showStep(tour.i + 1); return; }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); showStep(tour.i - 1); return; }
      if (e.key === "Escape") { endTour(); return; }
    }
    if (e.key === "Escape") { selectedKey = null; selectedText = null; }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (selectedText !== null) {
        e.preventDefault();
        void app.atlasDeleteText(selectedText);
        selectedText = null;
      } else if (selectedKey !== null) {
        e.preventDefault();
        void takeOff(selectedKey); // back to To place — the note itself is untouched
      }
    }
    if (e.key === "=" || e.key === "+") zoomAt(1.25, vw / 2, vh / 2);
    if (e.key === "-") zoomAt(0.8, vw / 2, vh / 2);
  }

  // ---------- mount ----------
  onMount(() => {
    try { panelOpen = localStorage.getItem("atlasPanel") !== "closed"; } catch {}
    let savedCam = false;
    try {
      const raw = localStorage.getItem("atlasCam");
      if (raw) { const c = JSON.parse(raw); if (c && typeof c.s === "number") { cam = c; savedCam = true; } }
    } catch {}
    const ro = new ResizeObserver(() => { if (mapEl) { vw = mapEl.clientWidth; vh = mapEl.clientHeight; } });
    if (mapEl) ro.observe(mapEl);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      stopFlight();
      const r = mapEl!.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.012), e.clientX - r.left, e.clientY - r.top);
      else { cam = { ...cam, x: cam.x - e.deltaX, y: cam.y - e.deltaY }; persistCam(); }
    };
    mapEl?.addEventListener("wheel", wheel, { passive: false });
    needFit = !savedCam;
    return () => { ro.disconnect(); mapEl?.removeEventListener("wheel", wheel); stopFlight(); };
  });
  // once the data is in: play the entrance and, on a first visit, frame it
  let needFit = false;
  let started = false;
  $effect(() => {
    if (!atlas || started) return;
    started = true;
    playIntro();
    if (needFit) requestAnimationFrame(() => requestAnimationFrame(() => (cam = fitCam())));
  });
  $effect(() => {
    try { localStorage.setItem("atlasPanel", panelOpen ? "open" : "closed"); } catch {}
  });
</script>

<svelte:window onkeydown={onKey} onpointermove={onWindowMove} onpointerup={onWindowUp} />

<div class="flex h-full min-h-0">
  <div
    bind:this={mapEl}
    class="atlas-map relative min-w-0 flex-1 overflow-hidden bg-[#f3f2ef] text-neutral-800 dark:bg-[#1b1a18] dark:text-neutral-100"
    class:focusing={!!lit}
    class:titles
    class:intro
    role="application"
    aria-label="The Atlas — hexagon map"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerCancel}
  >
    <svg class="absolute inset-0 h-full w-full" aria-hidden="false">
      <defs>
        <clipPath id="atlas-hexclip"><polygon points={PTS} /></clipPath>
        <linearGradient id="atlas-shim" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#fff" stop-opacity="0" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0.65" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g transform="translate({cam.x} {cam.y}) scale({cam.s})">
        {#each docks as n (cellKey(n.c, n.r))}
          {@const c = center(n.c, n.r)}
          <polygon class="slot" points={SLOT} transform="translate({c.x} {c.y})" />
        {/each}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <g onpointerover={onHexOver} onpointerout={onHexOut} ondblclick={onHexDblClick}>
          {#each placed as p (p.item.key)}
            {@const c = center(p.cell.col, p.cell.row)}
            {@const col = colorOf(p.cell)}
            {@const ink = inkOn(col)}
            {@const sel = selectedKey === p.item.key}
            <g
              class="hex"
              class:hl={p.cell.highlighted}
              class:sel
              class:moving={movingKeys.has(p.item.key)}
              class:landed={landedKey === p.item.key}
              class:lit={lit?.has(p.item.key)}
              data-key={p.item.key}
              transform="translate({c.x.toFixed(1)} {c.y.toFixed(1)})"
              tabindex="0"
              role="button"
              aria-label="{p.item.title}, {KIND_LABEL[p.item.kind]}{p.cell.highlighted ? ', highlighted' : ''}"
              onkeydown={(e) => onHexKey(e, p.item.key)}
              onfocus={() => (hoverKey = p.item.key)}
            >
              <g class="hb" style="--d:{delayFor(p.cell, minRow)}ms">
                {#if sel}<polygon class="ring" points={RING} />{/if}
                <polygon class="shape" points={PTS} style="fill:{col}" />
                {#if p.cell.highlighted}
                  <g clip-path="url(#atlas-hexclip)" pointer-events="none">
                    <g transform="rotate(22)"><rect class="shim" x="-13" y="-60" width="26" height="120" fill="url(#atlas-shim)" /></g>
                  </g>
                {/if}
                {#if titles}
                  {@const lines = wrap(p.item.title, 12, 3)}
                  {@const y0 = -((lines.length - 1) * 9.4) / 2 + 5}
                  <text class="lbl" text-anchor="middle" style="fill:{ink}">
                    <tspan x="0" y={y0 - 12} font-size="5.4" font-weight="700" letter-spacing="0.6" fill-opacity="0.65">{KIND_LABEL[p.item.kind].toUpperCase()}</tspan>
                    {#each lines as l, i (i)}<tspan x="0" y={y0 + i * 9.4} font-size="8.2" font-weight="600">{l}</tspan>{/each}
                  </text>
                {/if}
                {#if landedKey === p.item.key}<polygon class="once" points={PTS} style="stroke:{col}" />{/if}
              </g>
            </g>
          {/each}
        </g>
        {#if preview}
          {#each preview.cells as n, i (i)}
            {@const c = center(n.c, n.r)}
            <polygon class="preview" class:bad={!preview.ok} points={PTS} transform="translate({c.x} {c.y})" />
          {/each}
        {/if}
      </g>
    </svg>

    <!-- headers + short notes (HTML so they edit in place) -->
    <div bind:this={textLayer} class="pointer-events-none absolute left-0 top-0 origin-top-left" style="transform:translate({cam.x}px,{cam.y}px) scale({cam.s})">
      {#each atlas?.texts ?? [] as t (t.id)}
        {@const x = textDrag?.id === t.id ? textDrag.x : t.x}
        {@const y = textDrag?.id === t.id ? textDrag.y : t.y}
        <div
          class="atx {t.kind}"
          class:sel={selectedText === t.id}
          class:editing={editingText === t.id}
          class:lit={lit?.has(`t:${t.id}`)}
          data-id={t.id}
          style="left:{x}px;top:{y}px;--d:{Math.round((t.y - minTextY) * 1.1 + 120)}ms"
          role="presentation"
          ondblclick={() => { selectedText = t.id; editingText = t.id; }}
        >
          {#if selectedText === t.id && editingText !== t.id}
            <div class="acts atlas-ui">
              <button type="button" onclick={() => (editingText = t.id)}>Edit</button>
              <button type="button" aria-label="Delete" onclick={() => { void app.atlasDeleteText(t.id); selectedText = null; }}>✕</button>
            </div>
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span
              class="grip atlas-ui"
              title="Drag to resize"
              onpointerdown={(e) => startResize(e, t)}
              onpointermove={moveResize}
              onpointerup={endResize}
              onpointercancel={endResize}
            ></span>
          {/if}
          {#if editingText === t.id}
            <div
              class="tb"
              style={textStyle(t)}
              contenteditable="true"
              role="textbox"
              tabindex="0"
              use:editable={t.text}
              onblur={(e) => commitText(t, e.currentTarget)}
              onkeydown={(e) => onTextKey(e, t)}
            ></div>
          {:else}
            <div class="tb" style={textStyle(t)}>{t.text}</div>
          {/if}
        </div>
      {/each}
    </div>

    <!-- floating tools: no second toolbar under the TopNav -->
    <div class="atlas-ui tools">
      <button type="button" class="play" onclick={() => (tour ? endTour() : startTour())}>{tour ? "■ Stop" : "▶ Tour"}</button>
      <span class="sep"></span>
      <button type="button" onclick={() => addText("h2")}><span class="t">T</span> Header</button>
      <button type="button" onclick={() => addText("note")}><span class="i">a</span> Short note</button>
      <span class="sep"></span>
      <button type="button" class="z" aria-label="Zoom out" onclick={() => zoomAt(0.8, vw / 2, vh / 2)}>−</button>
      <output class="zl" aria-live="polite">{Math.round(cam.s * 100)}%</output>
      <button type="button" class="z" aria-label="Zoom in" onclick={() => zoomAt(1.25, vw / 2, vh / 2)}>+</button>
      <button type="button" onclick={() => flyTo(fitCam(), 700)}>Fit</button>
    </div>

    {#if !panelOpen}
      <button type="button" class="atlas-ui reopen" onclick={() => (panelOpen = true)}>◧ Panel</button>
    {/if}

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="atlas-ui vbar" onpointerdown={jumpBar}>
      <div class="thumb" style="top:{vbar.tt}px;height:{vbar.th}px"></div>
    </div>

    {#if atlas && placed.length === 0 && (atlas.texts.length === 0)}
      <div class="atlas-ui empty">
        <h2>Your Atlas is empty</h2>
        <p>Drag notes, blueprints and boards from <b>To place</b> onto the map, or let Alexandria lay them out for you to rearrange.</p>
        <button type="button" class="primary" onclick={arrange} disabled={!unplaced.length}>Arrange for me</button>
      </div>
    {/if}

    {#if selItem && selCell && popPos && !tour}
      <div bind:this={popEl} class="atlas-ui pop" style="left:{popPos.left}px;top:{popPos.top}px" role="dialog" aria-label={selItem.title}>
        <div class="k"><span>{KIND_LABEL[selItem.kind]}</span><span>{selItem.meta}</span></div>
        <div class="ttl">{selItem.title}</div>
        <div><button type="button" class="hlbtn" aria-pressed={selCell.highlighted} style="--hl:{hlFill}" onclick={toggleHighlight}>{selCell.highlighted ? "★ Highlighted" : "☆ Highlight"}</button></div>
        <div class="lab">Group</div>
        <div class="sws" role="radiogroup" aria-label="Group">
          {#each groups as g (g.id)}
            <button type="button" role="radio" aria-checked={selCell.groupId === g.id} aria-label={g.name} title={g.name} style="background-color:{g.color};--dot:{inkOn(g.color)}" onclick={() => setGroup(g.id)}></button>
          {/each}
        </div>
        {#if clusterSize > 1}<p class="hint">Part of a cluster of {clusterSize}. Shift + drag to move all of it.</p>{/if}
        <div class="row">
          <button type="button" class="primary" onclick={() => app.openAtlasItem(selItem.kind, selItem.id)}>Open {KIND_LABEL[selItem.kind].toLowerCase()}</button>
          <button type="button" class="ghostbtn" title="Delete key" onclick={() => selectedKey && takeOff(selectedKey)}>Take off map</button>
        </div>
      </div>
    {/if}

    {#if tour}
      {@const st = tour.steps[tour.i]}
      <div class="atlas-ui tourbar">
        <button type="button" aria-label="Previous section" disabled={tour.i === 0} onclick={() => showStep(tour!.i - 1)}>‹</button>
        <span class="lbl" aria-live="polite">{st.label}<span class="n">{tour.i + 1} of {tour.steps.length}</span></span>
        <button type="button" aria-label="Next section" disabled={tour.i === tour.steps.length - 1} onclick={() => showStep(tour!.i + 1)}>›</button>
        <button type="button" aria-label="End tour" onclick={endTour}>✕</button>
      </div>
    {:else}
      <div class="hint-bar">Scroll to move · ⌘ + scroll or pinch to zoom · Shift + drag moves a cluster · double-click opens</div>
    {/if}
  </div>

  {#if panelOpen}
    <AtlasPanel
      {reading}
      unplaced={unplaced}
      placedCount={placed.length}
      {groups}
      cells={placed.map((p) => p.cell)}
      highlights={placed.filter((p) => p.cell.highlighted).map((p) => ({ key: p.item.key, title: p.item.title, group: p.cell.groupId !== null ? (groupById.get(p.cell.groupId)?.name ?? "") : "" }))}
      hlColor={hlRaw}
      {hlFill}
      activeGroupId={atlas?.meta.activeGroupId ?? null}
      {dropOnPanel}
      palette={PALETTE}
      onTrayPointerDown={onTrayPointerDown}
      onPlace={placeNearCenter}
      onHover={(k) => (hoverKey = k)}
      onFly={(k) => {
        const p = pos.get(k);
        if (!p) return;
        const c = center(p.c, p.r), s = Math.max(cam.s, 1.6);
        selectedKey = k;
        flyTo({ s, x: vw / 2 - c.x * s, y: vh / 2 - c.y * s }, 900);
      }}
      onGroupHover={(id) => (hoverGroup = id)}
      onSetActive={(id) => app.atlasSetMeta(hlRaw, id)}
      onUpdateGroup={(id, name, color) => app.atlasUpdateGroup(id, name, color)}
      onDeleteGroup={(id) => app.atlasDeleteGroup(id)}
      onAddGroup={addGroup}
      onSetHl={(c) => app.atlasSetMeta(c, atlas?.meta.activeGroupId ?? null)}
      onArrange={arrange}
      onCollapse={() => (panelOpen = false)}
    />
  {/if}
</div>

{#if ghost}
  <div class="atlas-ghost" style="left:{ghost.x - 26}px;top:{ghost.y - 30}px">
    <div class="g" style="background:{ghost.color}"></div>
    <span>{ghost.label}</span>
  </div>
{/if}

<style>
  .atlas-map { touch-action: none; cursor: grab; user-select: none; }
  .hex { cursor: pointer; transition: opacity 0.35s; outline: none; }
  .hex:focus-visible .shape { stroke: var(--accent); stroke-width: 2.5; }
  .hb { transition: transform 0.18s cubic-bezier(0.2, 1.4, 0.4, 1); }
  .hex:hover .hb { transform: scale(1.08); }
  .hex.moving { opacity: 0.2; }
  .ring { fill: none; stroke: currentColor; stroke-width: 3; }
  .lbl { pointer-events: none; font-family: inherit; }
  .focusing .hex:not(.lit) { opacity: 0.14; }
  .focusing .atx { opacity: 0.35; transition: opacity 0.35s; }
  .focusing .atx.lit { opacity: 1; }
  .slot { fill: color-mix(in srgb, var(--accent) 12%, transparent); stroke: var(--accent); stroke-opacity: 0.35; stroke-width: 1; pointer-events: none; }
  .preview { fill: rgba(127, 127, 127, 0.1); stroke: var(--accent); stroke-width: 2.2; stroke-dasharray: 4 3; pointer-events: none; }
  .preview.bad { stroke: #d92d20; }

  .shim { animation: shim 2.8s ease-in-out infinite; }
  @keyframes shim { 0% { transform: translateX(-62px); } 60%, 100% { transform: translateX(62px); } }
  .once { fill: none; stroke-width: 3; animation: ripple 0.9s cubic-bezier(0.2, 0.6, 0.4, 1) 1 forwards; pointer-events: none; }
  @keyframes ripple { 0% { transform: scale(1); opacity: 0.85; } 100% { transform: scale(1.9); opacity: 0; } }
  .landed .hb { animation: land 0.55s cubic-bezier(0.2, 1.7, 0.4, 1); }
  @keyframes land { 0% { transform: scale(1.4); } 100% { transform: scale(1); } }
  .intro .hb { animation: pop 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) backwards; animation-delay: var(--d); }
  @keyframes pop { 0% { transform: scale(0) rotate(-30deg); opacity: 0; } 100% { transform: scale(1) rotate(0); opacity: 1; } }
  .intro .atx { animation: rise 0.7s ease-out backwards; animation-delay: var(--d); }
  @keyframes rise { 0% { transform: translateY(14px); opacity: 0; } 100% { transform: none; opacity: 1; } }

  .atx { position: absolute; pointer-events: auto; cursor: move; }
  .atx .tb { white-space: pre-wrap; outline: none; }
  .atx.h1 .tb { font-family: "Archivo", "Helvetica Neue", Arial, sans-serif; font-weight: 800; line-height: 1; letter-spacing: -0.03em; }
  .atx.h2 .tb { font-family: "Archivo", "Helvetica Neue", Arial, sans-serif; font-weight: 700; line-height: 1.12; letter-spacing: -0.015em; }
  .atx.note .tb { font-style: italic; font-weight: 300; line-height: 1.45; }
  .atx.sel { outline: 1.5px dashed var(--accent); outline-offset: 6px; }
  .atx.editing { cursor: text; user-select: text; }
  .grip {
    position: absolute; right: -11px; bottom: -11px; width: 12px; height: 12px; border-radius: 3px;
    background: white; border: 2px solid var(--accent); cursor: nwse-resize; touch-action: none;
  }
  .atx .acts { position: absolute; right: -8px; top: -40px; display: flex; gap: 4px; }
  .atx .acts button, .tools button, .reopen, .pop .ghostbtn {
    height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid rgba(0, 0, 0, 0.1);
    background: white; color: #27272a; font-size: 12.5px; font-weight: 600; white-space: nowrap;
  }
  :global(.dark) .atx .acts button, :global(.dark) .tools button, :global(.dark) .reopen, :global(.dark) .pop .ghostbtn {
    background: #27272a; color: #f4f4f5; border-color: rgba(255, 255, 255, 0.1);
  }

  .tools {
    position: absolute; left: 14px; top: 12px; z-index: 4; display: flex; flex-wrap: wrap; align-items: center; gap: 5px;
    padding: 5px; border-radius: 12px; background: rgba(255, 255, 255, 0.85); backdrop-filter: blur(8px);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08); border: 1px solid rgba(0, 0, 0, 0.06);
  }
  :global(.dark) .tools { background: rgba(30, 30, 32, 0.85); border-color: rgba(255, 255, 255, 0.08); }
  .tools button { border-color: transparent; background: transparent; }
  .tools button:hover { background: rgba(0, 0, 0, 0.05); }
  :global(.dark) .tools button { background: transparent; }
  :global(.dark) .tools button:hover { background: rgba(255, 255, 255, 0.08); }
  .tools .play { background: var(--accent); color: white; }
  .tools .play:hover { background: var(--accent); opacity: 0.9; }
  :global(.dark) .tools .play { background: var(--accent); color: white; }
  .tools .t { font-family: "Archivo", sans-serif; font-weight: 800; }
  .tools .i { font-style: italic; font-weight: 400; }
  .tools .z { width: 30px; padding: 0; font-size: 16px; }
  .tools .zl { min-width: 42px; text-align: center; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .tools .sep { width: 1px; height: 18px; background: rgba(127, 127, 127, 0.3); margin: 0 2px; }
  .reopen { position: absolute; right: 30px; top: 12px; z-index: 4; }

  .vbar { position: absolute; right: 10px; top: 14px; bottom: 14px; width: 8px; border-radius: 99px; background: rgba(127, 127, 127, 0.12); cursor: pointer; z-index: 3; }
  .vbar .thumb { position: absolute; left: 0; right: 0; border-radius: 99px; background: rgba(127, 127, 127, 0.45); }
  .hint-bar { position: absolute; left: 14px; bottom: 12px; font-size: 12px; opacity: 0.65; pointer-events: none; }

  .empty {
    position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); width: min(420px, 80%); z-index: 4;
    text-align: center; display: flex; flex-direction: column; gap: 10px; align-items: center;
  }
  .empty h2 { margin: 0; font-family: "Archivo", sans-serif; font-weight: 800; font-size: 30px; letter-spacing: -0.02em; }
  .empty p { margin: 0; font-size: 14px; line-height: 1.5; opacity: 0.75; }

  .primary { height: 36px; padding: 0 16px; border-radius: 9px; border: 0; background: var(--accent); color: white; font-weight: 600; font-size: 13px; }
  .primary:disabled { opacity: 0.4; }

  .pop {
    position: absolute; z-index: 5; width: 290px; box-sizing: border-box; padding: 14px; border-radius: 12px;
    background: white; color: #27272a; border: 1px solid rgba(0, 0, 0, 0.08); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18);
    display: flex; flex-direction: column; gap: 9px; cursor: default;
  }
  :global(.dark) .pop { background: #232220; color: #ecebe6; border-color: rgba(255, 255, 255, 0.08); }
  .pop .k { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.65; }
  .pop .ttl { font-family: "Archivo", sans-serif; font-size: 18px; font-weight: 700; line-height: 1.2; }
  .pop .lab { font-size: 12px; font-weight: 600; }
  .pop .hint { margin: 0; font-size: 12.5px; opacity: 0.7; }
  .pop .sws { display: flex; flex-wrap: wrap; gap: 6px; }
  .pop .sws button { width: 24px; height: 27px; border: 0; padding: 0; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .pop .sws button[aria-checked="true"] { background-image: radial-gradient(circle, var(--dot, #1d1d1f) 0 3.5px, transparent 4.5px); }
  .pop .row { display: flex; gap: 8px; margin-top: 2px; }
  .pop .row .primary { flex: 1; }
  .hlbtn { height: 30px; padding: 0 12px; border-radius: 99px; border: 1px solid rgba(127, 127, 127, 0.3); background: transparent; color: inherit; font-size: 12.5px; font-weight: 600; }
  .hlbtn[aria-pressed="true"] { background: var(--hl); border-color: transparent; color: white; }

  .tourbar {
    position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 6;
    display: flex; align-items: center; gap: 6px; padding: 6px; border-radius: 99px;
    background: #26262a; color: white; box-shadow: 0 14px 34px rgba(0, 0, 0, 0.28);
  }
  .tourbar button { height: 34px; min-width: 34px; border: 0; border-radius: 99px; background: transparent; color: white; font-size: 15px; font-weight: 700; }
  .tourbar button:hover:not(:disabled) { background: rgba(255, 255, 255, 0.14); }
  .tourbar button:disabled { opacity: 0.35; }
  .tourbar .lbl { padding: 0 10px; font-family: "Archivo", sans-serif; font-weight: 700; font-size: 15px; white-space: nowrap; }
  .tourbar .n { font-family: inherit; font-weight: 600; font-size: 12.5px; opacity: 0.75; margin-left: 8px; font-variant-numeric: tabular-nums; }

  .atlas-ghost { position: fixed; z-index: 60; pointer-events: none; display: flex; align-items: center; gap: 8px; filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.22)); }
  .atlas-ghost .g { width: 52px; height: 60px; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .atlas-ghost span { padding: 3px 8px; border-radius: 6px; background: #26262a; color: white; font-size: 12px; font-weight: 600; white-space: nowrap; }

  @media (prefers-reduced-motion: reduce) {
    .shim, .hb, .atx, .once, .landed .hb { animation: none !important; transition: none !important; }
    .shim { transform: translateX(-8px); }
    .once { display: none; }
  }
</style>
