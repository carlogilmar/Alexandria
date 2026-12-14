// ```diagram [title] — a small editable node diagram that lives INSIDE a note
// (Sprint 85). The fence body is JSON, owned by the note:
//
//   {"height": 360,
//   "nodes": [
//     {"id":1,"kind":"card","x":0,"y":0,"w":240,"title":"Client","desc":"","color":"blue"},
//     {"id":2,"kind":"frame","x":-40,"y":-60,"w":420,"h":300,"text":"Backend"},
//     {"id":3,"kind":"text","x":0,"y":200,"w":220,"h":90,"text":"A note"}
//   ],
//   "edges": [
//     {"from":1,"to":4,"fh":"r","th":"l","label":"HTTP"}
//   ]}
//
// Reading view: `renderDiagram` (synchronous, from the fence rule) lays the
// cards out as HTML at their saved positions; `hydrateDiagramBlocks` then
// measures them, draws the edges and scales the scene to fit. Editing happens
// in DiagramBlock.svelte (xyflow), mounted by MarkdownEditor over the block.
import type MarkdownIt from "markdown-it";
import { CARD_COLORS, cardAccent } from "$lib/cardColors";

export type DiagramKind = "card" | "text" | "frame";
export type Side = "t" | "r" | "b" | "l";
export type DiagramNode = {
  id: number;
  kind: DiagramKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  title?: string;
  desc?: string;
  color?: string | null;
  text?: string;
};
export type DiagramEdge = { from: number; to: number; fh?: Side; th?: Side; label?: string };
export type DiagramData = { height: number; nodes: DiagramNode[]; edges: DiagramEdge[] };

export const DIAGRAM_DEFAULT_HEIGHT = 360;
export const DIAGRAM_MIN_HEIGHT = 200;
export const DIAGRAM_MAX_HEIGHT = 1200;
const SIDES = new Set(["t", "r", "b", "l"]);
const KINDS = new Set(["card", "text", "frame"]);

export function emptyDiagram(): DiagramData {
  return { height: DIAGRAM_DEFAULT_HEIGHT, nodes: [], edges: [] };
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

// Parse a fence body. An empty body is a new, empty diagram; anything that
// isn't valid JSON returns an error message (shown in place of the diagram).
export function parseDiagram(src: string): { data: DiagramData } | { error: string } {
  if (!src.trim()) return { data: emptyDiagram() };
  let raw: unknown;
  try {
    raw = JSON.parse(src);
  } catch (e) {
    return { error: `This diagram's JSON can't be read (${(e as Error).message}).` };
  }
  if (!raw || typeof raw !== "object") return { error: "This diagram's JSON must be an object." };
  const o = raw as Record<string, unknown>;
  const nodes: DiagramNode[] = [];
  const seen = new Set<number>();
  for (const n of Array.isArray(o.nodes) ? o.nodes : []) {
    if (!n || typeof n !== "object") continue;
    const r = n as Record<string, unknown>;
    const id = num(r.id, NaN);
    const kind = str(r.kind) ?? "card";
    if (!Number.isFinite(id) || seen.has(id) || !KINDS.has(kind)) continue;
    seen.add(id);
    const node: DiagramNode = { id, kind: kind as DiagramKind, x: num(r.x), y: num(r.y) };
    if (typeof r.w === "number") node.w = r.w;
    if (typeof r.h === "number") node.h = r.h;
    if (kind === "card") {
      node.title = str(r.title) ?? "";
      node.desc = str(r.desc) ?? "";
      node.color = str(r.color) ?? null;
    } else {
      node.text = str(r.text) ?? "";
    }
    nodes.push(node);
  }
  const edges: DiagramEdge[] = [];
  for (const e of Array.isArray(o.edges) ? o.edges : []) {
    if (!e || typeof e !== "object") continue;
    const r = e as Record<string, unknown>;
    const from = num(r.from, NaN);
    const to = num(r.to, NaN);
    if (!seen.has(from) || !seen.has(to) || from === to) continue;
    const edge: DiagramEdge = { from, to };
    if (SIDES.has(str(r.fh) ?? "")) edge.fh = r.fh as Side;
    if (SIDES.has(str(r.th) ?? "")) edge.th = r.th as Side;
    const label = str(r.label)?.trim();
    if (label) edge.label = label;
    edges.push(edge);
  }
  const height = Math.min(DIAGRAM_MAX_HEIGHT, Math.max(DIAGRAM_MIN_HEIGHT, num(o.height, DIAGRAM_DEFAULT_HEIGHT)));
  return { data: { height, nodes, edges } };
}

// One node / edge per line so the note's source stays readable and diffs stay
// small. Keys in a fixed order; empty optional fields are dropped.
export function serializeDiagram(d: DiagramData): string {
  const round = (v: number) => Math.round(v);
  const nodeLine = (n: DiagramNode) => {
    const o: Record<string, unknown> = { id: n.id, kind: n.kind, x: round(n.x), y: round(n.y) };
    if (n.w != null) o.w = round(n.w);
    if (n.h != null) o.h = round(n.h);
    if (n.kind === "card") {
      o.title = n.title ?? "";
      if (n.desc) o.desc = n.desc;
      if (n.color) o.color = n.color;
    } else {
      o.text = n.text ?? "";
    }
    return "  " + JSON.stringify(o);
  };
  const edgeLine = (e: DiagramEdge) => {
    const o: Record<string, unknown> = { from: e.from, to: e.to };
    if (e.fh) o.fh = e.fh;
    if (e.th) o.th = e.th;
    if (e.label) o.label = e.label;
    return "  " + JSON.stringify(o);
  };
  const block = (key: string, lines: string[]) =>
    lines.length ? `"${key}": [\n${lines.join(",\n")}\n]` : `"${key}": []`;
  return `{"height": ${round(d.height)},\n${block("nodes", d.nodes.map(nodeLine))},\n${block("edges", d.edges.map(edgeLine))}}`;
}

// The whole fence (``` lines included) — what the editor writes back.
export function diagramFence(title: string, d: DiagramData): string {
  return "```diagram" + (title ? " " + title : "") + "\n" + serializeDiagram(d) + "\n```";
}

// ---- reading view ----

const ICON_EDIT =
  '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>';
const ICON_EXPAND =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6"/></svg>';
const ICON_DIAGRAM =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2.5" y="3" width="6" height="4.5" rx="1.2"/><rect x="11.5" y="12.5" width="6" height="4.5" rx="1.2"/><path d="M8.5 5.25h3.25a1.5 1.5 0 011.5 1.5v5.75" stroke-linecap="round"/></svg>';

function cardHueOf(color: string | null | undefined): number | null {
  if (!color || color === "gray") return null;
  return CARD_COLORS.find((c) => c.name === color)?.hue ?? null;
}

export function renderDiagram(source: string, title: string, md: MarkdownIt): string {
  const esc = (s: string) => md.utils.escapeHtml(s);
  const parsed = parseDiagram(source);
  const head = (meta: string) =>
    `<div class="md-dg-head">` +
    `<span class="md-dg-icon">${ICON_DIAGRAM}</span>` +
    `<span class="md-dg-title">${esc(title || "Diagram")}</span>` +
    `<span class="md-dg-meta">${meta}</span>` +
    `<span class="md-dg-actions">` +
    `<button type="button" class="md-dg-btn md-dg-edit" title="Edit diagram">${ICON_EDIT}<span>Edit</span></button>` +
    `<button type="button" class="md-dg-btn md-dg-expand" title="Edit full screen" aria-label="Edit full screen">${ICON_EXPAND}</button>` +
    `</span></div>`;
  if ("error" in parsed) {
    return `<div class="md-diagram md-dg-broken">${head("")}<div class="md-dg-err">${esc(parsed.error)} Edit the block's text to fix it.</div></div>`;
  }
  const d = parsed.data;
  const cards = d.nodes.filter((n) => n.kind === "card").length;
  const meta = `${cards} card${cards === 1 ? "" : "s"} · ${d.edges.length} connection${d.edges.length === 1 ? "" : "s"}`;

  if (d.nodes.length === 0) {
    return (
      `<div class="md-diagram">${head("empty")}` +
      `<div class="md-dg-body md-dg-empty" style="height:${d.height}px"><button type="button" class="md-dg-start md-dg-edit">＋ Start drawing</button></div></div>`
    );
  }

  // Frames first so they sit behind everything, like the Blueprint canvas.
  const ordered = [...d.nodes].sort((a, b) => Number(b.kind === "frame") - Number(a.kind === "frame"));
  const nodesHtml = ordered
    .map((n) => {
      const pos = `left:${n.x}px;top:${n.y}px;width:${n.w ?? (n.kind === "card" ? 240 : n.kind === "frame" ? 420 : 220)}px;`;
      if (n.kind === "frame") {
        return `<div class="md-dg-frame" style="${pos}height:${n.h ?? 300}px"><span>${esc(n.text ?? "")}</span></div>`;
      }
      if (n.kind === "text") {
        return `<div class="md-dg-text" style="${pos}${n.h ? `min-height:${n.h}px` : ""}">${esc(n.text ?? "").replace(/\n/g, "<br>")}</div>`;
      }
      const hue = cardHueOf(n.color);
      const accent = cardAccent(n.color ?? null);
      const style =
        pos +
        (n.h ? `min-height:${n.h}px;` : "") +
        (accent ? `--dg-accent:${accent};` : "") +
        (hue != null ? `--dg-h:${hue};` : "");
      const desc = n.desc?.trim() ? `<div class="md-dg-desc">${md.renderInline(n.desc)}</div>` : "";
      return (
        `<div class="md-dg-card${hue != null ? " md-dg-tinted" : ""}" data-dg-node="${n.id}" style="${style}">` +
        `<div class="md-dg-ctitle">${esc(n.title?.trim() || "Untitled")}</div>${desc}</div>`
      );
    })
    .join("");
  const edgesAttr = esc(JSON.stringify(d.edges));
  return (
    `<div class="md-diagram">${head(meta)}` +
    `<div class="md-dg-body" style="height:${d.height}px">` +
    `<div class="md-dg-scene" data-dg-edges="${edgesAttr}">` +
    `<svg class="md-dg-edges" aria-hidden="true"></svg>${nodesHtml}</div></div></div>`
  );
}

// ---- hydration: measure the cards, draw edges, fit the scene ----

type Box = { x: number; y: number; w: number; h: number };

function anchor(b: Box, side: Side): [number, number] {
  if (side === "t") return [b.x + b.w / 2, b.y];
  if (side === "b") return [b.x + b.w / 2, b.y + b.h];
  if (side === "l") return [b.x, b.y + b.h / 2];
  return [b.x + b.w, b.y + b.h / 2];
}
function autoSides(a: Box, b: Box): [Side, Side] {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ["r", "l"] : ["l", "r"];
  return dy >= 0 ? ["b", "t"] : ["t", "b"];
}
// Bezier like xyflow's default edge: control points pushed out along each
// handle's direction.
function bezier(p: [number, number], ps: Side, q: [number, number], qs: Side): { d: string; mid: [number, number] } {
  const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const k = Math.max(30, dist * 0.35);
  const off = (s: Side): [number, number] => (s === "t" ? [0, -k] : s === "b" ? [0, k] : s === "l" ? [-k, 0] : [k, 0]);
  const [ax, ay] = off(ps);
  const [bx, by] = off(qs);
  const c1: [number, number] = [p[0] + ax, p[1] + ay];
  const c2: [number, number] = [q[0] + bx, q[1] + by];
  const mid: [number, number] = [
    0.125 * p[0] + 0.375 * c1[0] + 0.375 * c2[0] + 0.125 * q[0],
    0.125 * p[1] + 0.375 * c1[1] + 0.375 * c2[1] + 0.125 * q[1],
  ];
  return { d: `M${p[0]},${p[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${q[0]},${q[1]}`, mid };
}

function layoutScene(scene: HTMLElement) {
  const body = scene.parentElement as HTMLElement | null;
  if (!body || !scene.isConnected) return;
  const els = Array.from(scene.querySelectorAll<HTMLElement>(".md-dg-card, .md-dg-text, .md-dg-frame"));
  if (!els.length) return;
  // Bounds in scene coordinates (offsets ignore the transform we set below).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const boxes = new Map<number, Box>();
  for (const el of els) {
    const b = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
    const id = Number(el.dataset.dgNode);
    if (Number.isFinite(id)) boxes.set(id, b);
  }
  let edges: DiagramEdge[] = [];
  try {
    edges = JSON.parse(scene.dataset.dgEdges || "[]");
  } catch {
    edges = [];
  }
  const svg = scene.querySelector<SVGSVGElement>(".md-dg-edges");
  if (svg) {
    let paths = "";
    let labels = "";
    for (const e of edges) {
      const a = boxes.get(e.from);
      const b = boxes.get(e.to);
      if (!a || !b) continue;
      const [as, bs] = autoSides(a, b);
      const fs = e.fh ?? as;
      const ts = e.th ?? bs;
      const { d, mid } = bezier(anchor(a, fs), fs, anchor(b, ts), ts);
      paths += `<path d="${d}"/>`;
      if (e.label) {
        const t = e.label.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
        labels += `<foreignObject x="${mid[0] - 90}" y="${mid[1] - 12}" width="180" height="24"><div class="md-dg-elabel"><span>${t}</span></div></foreignObject>`;
      }
    }
    // The SVG covers the scene's own coordinate space (incl. negatives).
    const pad = 200;
    const x0 = minX - pad, y0 = minY - pad, w = maxX - minX + 2 * pad, h = maxY - minY + 2 * pad;
    svg.setAttribute("viewBox", `${x0} ${y0} ${w} ${h}`);
    svg.style.left = `${x0}px`;
    svg.style.top = `${y0}px`;
    svg.style.width = `${w}px`;
    svg.style.height = `${h}px`;
    svg.innerHTML = paths + labels;
  }
  // Fit: scale down (never up past 1) to the body, centred.
  const margin = 24;
  const bw = body.clientWidth - margin * 2;
  const bh = body.clientHeight - margin * 2;
  const sw = maxX - minX;
  const sh = maxY - minY;
  const s = Math.min(1, bw / Math.max(1, sw), bh / Math.max(1, sh));
  const tx = margin + (bw - sw * s) / 2 - minX * s;
  const ty = margin + (bh - sh * s) / 2 - minY * s;
  scene.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  scene.classList.add("md-dg-ready");
}

const observed = new WeakSet<HTMLElement>();
let ro: ResizeObserver | null = null;

export function hydrateDiagramBlocks(root: HTMLElement): void {
  if (typeof ResizeObserver === "undefined") return;
  ro ??= new ResizeObserver((entries) => {
    for (const en of entries) {
      const scene = (en.target as HTMLElement).querySelector<HTMLElement>(".md-dg-scene");
      if (scene) layoutScene(scene);
    }
  });
  for (const scene of root.querySelectorAll<HTMLElement>(".md-dg-scene")) {
    const body = scene.parentElement as HTMLElement | null;
    if (!body || observed.has(body)) continue;
    observed.add(body);
    ro.observe(body); // fires once now, then on every width change
  }
}
