<script lang="ts">
  import {
    Background,
    ConnectionMode,
    Controls,
    ControlButton,
    SelectionMode,
    MiniMap,
    SvelteFlow,
    getNodesBounds,
    getViewportForBounds,
    useSvelteFlow,
    type Connection,
    type Edge,
    type Node,
    type NodeTypes,
  } from "@xyflow/svelte";
  import { toPng } from "html-to-image";
  import { save } from "@tauri-apps/plugin-dialog";
  import { app } from "$lib/stores/app.svelte";
  import {
    saveBinaryFile,
    saveImageFile,
    copyImageToClipboard,
    type BlueprintEdge,
    type BlueprintNode,
  } from "$lib/ipc";
  import BlueprintCardNode from "$lib/components/BlueprintCardNode.svelte";
  import BlueprintFrameNode from "$lib/components/BlueprintFrameNode.svelte";
  import IdChip from "$lib/components/IdChip.svelte";
  import ProjectPicker from "$lib/components/ProjectPicker.svelte";
  import MapTextNode from "$lib/components/MapTextNode.svelte";
  import MapCommentNode from "$lib/components/MapCommentNode.svelte";
  import MapTitleNode from "$lib/components/MapTitleNode.svelte";
  import { theme } from "$lib/stores/theme.svelte";

  // useSvelteFlow only works inside SvelteFlowProvider — BlueprintView wraps us.
  const flow = useSvelteFlow();

  let flowNodes = $state.raw<Node[]>([]);
  let flowEdges = $state.raw<Edge[]>([]);

  // Stable persistence callbacks handed to the shared decorative node
  // components (MapTextNode / MapCommentNode / MapTitleNode). Defined once so
  // node object identity comparisons stay meaningful across rebuilds.
  const commitNodeContent = (nodeId: number, content: string) =>
    app.updateBlueprintNodeContent(nodeId, content);
  const persistResize = (nodeId: number, width: number, height: number) =>
    app.resizeBlueprintNode(nodeId, width, height);

  function toFlowNode(n: BlueprintNode): Node {
    if (n.kind === "card") {
      return {
        id: String(n.id),
        type: "bpCard",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        width: n.width ?? 240,
        // No default height: the card auto-sizes to its text. A persisted
        // height (after a manual NodeResizer drag) still wins.
        height: n.height ?? undefined,
        data: {
          nodeId: n.id,
          title: n.title,
          description: n.description,
          color: n.color,
          imageUrl: n.imageUrl,
        },
      };
    }
    if (n.kind === "text") {
      return {
        id: String(n.id),
        type: "textNote",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        width: n.width ?? 220,
        height: n.height ?? 90,
        data: {
          mapNodeId: n.id,
          content: n.content ?? "",
          onCommitContent: commitNodeContent,
          onResizeEnd: persistResize,
        },
      };
    }
    if (n.kind === "comment") {
      return {
        id: String(n.id),
        type: "comment",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        data: {
          mapNodeId: n.id,
          content: n.content ?? "",
          onCommitContent: commitNodeContent,
        },
      };
    }
    if (n.kind === "frame") {
      // zIndex 0 keeps frames BEHIND every other node (which are zIndex 1),
      // regardless of creation order, so a frame added later doesn't cover
      // existing cards.
      return {
        id: String(n.id),
        type: "bpFrame",
        zIndex: 0,
        position: { x: n.x, y: n.y },
        width: n.width ?? 420,
        height: n.height ?? 300,
        data: {
          nodeId: n.id,
          content: n.content ?? "",
          color: n.color,
          onCommitContent: commitNodeContent,
          onResizeEnd: persistResize,
        },
      };
    }
    return {
      id: String(n.id),
      type: "title",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      data: {
        mapNodeId: n.id,
        content: n.content ?? "",
        onCommitContent: commitNodeContent,
      },
    };
  }

  function toFlowEdge(e: BlueprintEdge): Edge {
    return {
      id: String(e.id),
      source: String(e.sourceId),
      target: String(e.targetId),
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      label: e.label ?? undefined,
      // Marching dotted line — reads as "flow" on a design canvas. No arrow
      // heads: the motion already conveys direction.
      animated: true,
      style: "stroke-dasharray: 6 4;",
    };
  }

  const nodeTypes: NodeTypes = {
    bpCard: BlueprintCardNode as unknown as NodeTypes[string],
    bpFrame: BlueprintFrameNode as unknown as NodeTypes[string],
    textNote: MapTextNode as unknown as NodeTypes[string],
    comment: MapCommentNode as unknown as NodeTypes[string],
    title: MapTitleNode as unknown as NodeTypes[string],
  };

  // Reactive sync from store → local flow arrays. Same discipline as
  // MapEditor (Sprint 12): nodes and edges are reassigned together in ONE
  // effect, and unchanged items keep their object identity via the caches so
  // xyflow's reconciler can short-circuit.
  const flowNodeCache = new Map<string, Node>();
  const flowEdgeCache = new Map<string, Edge>();

  function sameNode(a: Node, b: Node): boolean {
    if (a.id !== b.id) return false;
    if (a.type !== b.type) return false;
    if (a.position.x !== b.position.x || a.position.y !== b.position.y) return false;
    if (a.width !== b.width || a.height !== b.height) return false;
    const ad = a.data as Record<string, unknown>;
    const bd = b.data as Record<string, unknown>;
    if (ad.content !== bd.content) return false;
    if (ad.title !== bd.title) return false;
    if (ad.description !== bd.description) return false;
    if (ad.color !== bd.color) return false;
    if (ad.imageUrl !== bd.imageUrl) return false;
    if (a.class !== b.class) return false;
    return true;
  }
  function sameEdge(a: Edge, b: Edge): boolean {
    return (
      a.id === b.id &&
      a.source === b.source &&
      a.target === b.target &&
      a.sourceHandle === b.sourceHandle &&
      a.targetHandle === b.targetHandle &&
      a.label === b.label
    );
  }

  $effect(() => {
    if (!app.selectedBlueprint) return;

    // Read justAddedId so this effect re-runs when a node is flashed / cleared.
    const flashId = justAddedId;
    const nextNodes: Node[] = [];
    const seenNodeIds = new Set<string>();
    for (const n of app.blueprintNodes) {
      const candidate = toFlowNode(n);
      if (n.id === flashId) candidate.class = "bp-flash-new";
      const cached = flowNodeCache.get(candidate.id);
      const chosen = cached && sameNode(cached, candidate) ? cached : candidate;
      flowNodeCache.set(chosen.id, chosen);
      seenNodeIds.add(chosen.id);
      nextNodes.push(chosen);
    }
    for (const id of [...flowNodeCache.keys()]) {
      if (!seenNodeIds.has(id)) flowNodeCache.delete(id);
    }

    const nextEdges: Edge[] = [];
    const seenEdgeIds = new Set<string>();
    for (const e of app.blueprintEdges) {
      const candidate = toFlowEdge(e);
      const cached = flowEdgeCache.get(candidate.id);
      const chosen = cached && sameEdge(cached, candidate) ? cached : candidate;
      flowEdgeCache.set(chosen.id, chosen);
      seenEdgeIds.add(chosen.id);
      nextEdges.push(chosen);
    }
    for (const id of [...flowEdgeCache.keys()]) {
      if (!seenEdgeIds.has(id)) flowEdgeCache.delete(id);
    }

    flowNodes = nextNodes;
    flowEdges = nextEdges;
  });

  // ----- persistence -----
  function onNodeDragStop(args: { targetNode: Node | null; nodes: Node[] }) {
    // A drag can move a whole selection (shift+drag box, then drag any
    // member) — persist every dragged node, not just the one under the
    // cursor, or the rest snap back on reload.
    const moved = args.nodes.length > 0 ? args.nodes : args.targetNode ? [args.targetNode] : [];
    for (const n of moved) {
      const id = Number(n.id);
      if (!Number.isFinite(id)) continue;
      const stored = app.blueprintNodes.find((s) => s.id === id);
      if (stored && stored.x === n.position.x && stored.y === n.position.y) continue;
      void app.moveBlueprintNode(id, n.position.x, n.position.y);
    }
  }

  async function onConnect(connection: Connection) {
    const sourceId = Number(connection.source);
    const targetId = Number(connection.target);
    if (!Number.isFinite(sourceId) || !Number.isFinite(targetId)) return;
    if (sourceId === targetId) return;
    // Only cards connect. Loose connection mode would otherwise let a
    // connection end on a decorative node or a frame (a big drop target) and
    // create a stray edge.
    const src = app.blueprintNodes.find((n) => n.id === sourceId);
    const tgt = app.blueprintNodes.find((n) => n.id === targetId);
    if (src?.kind !== "card" || tgt?.kind !== "card") return;
    // The DB enforces UNIQUE(source, target) — skip duplicates regardless of
    // which handles were used.
    if (
      app.blueprintEdges.some(
        (e) => e.sourceId === sourceId && e.targetId === targetId,
      )
    ) {
      return;
    }
    await app.addBlueprintEdge(
      sourceId,
      targetId,
      connection.sourceHandle ?? null,
      connection.targetHandle ?? null,
    );
  }

  function onDelete(args: { nodes: Node[]; edges: Edge[] }) {
    for (const e of args.edges) {
      const id = Number(e.id);
      if (Number.isFinite(id)) void app.removeBlueprintEdge(id);
    }
    for (const n of args.nodes) {
      const id = Number(n.id);
      if (Number.isFinite(id)) void app.removeBlueprintNode(id);
    }
  }

  // ----- edge label editing (click an edge) -----
  let edgeLabelEdit = $state<{
    id: number;
    x: number;
    y: number;
    draft: string;
  } | null>(null);
  let edgeLabelInput: HTMLInputElement | undefined = $state();

  function onEdgeClick(args: { edge: Edge; event: MouseEvent | TouchEvent }) {
    const id = Number(args.edge.id);
    if (!Number.isFinite(id)) return;
    const ev = args.event as MouseEvent;
    const existing = app.blueprintEdges.find((e) => e.id === id);
    edgeLabelEdit = {
      id,
      x: ev.clientX,
      y: ev.clientY,
      draft: existing?.label ?? "",
    };
    queueMicrotask(() => {
      edgeLabelInput?.focus();
      edgeLabelInput?.select();
    });
  }
  async function commitEdgeLabel() {
    if (!edgeLabelEdit) return;
    const { id, draft } = edgeLabelEdit;
    edgeLabelEdit = null;
    const label = draft.trim();
    const existing = app.blueprintEdges.find((e) => e.id === id);
    if ((existing?.label ?? "") === label) return;
    await app.updateBlueprintEdgeLabel(id, label || null);
  }
  function onEdgeLabelKey(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      void commitEdgeLabel();
    } else if (e.key === "Escape") {
      e.preventDefault();
      edgeLabelEdit = null;
    }
  }
  async function deleteEditedEdge() {
    if (!edgeLabelEdit) return;
    const { id } = edgeLabelEdit;
    edgeLabelEdit = null;
    await app.removeBlueprintEdge(id);
  }

  // ----- adding nodes -----
  let svelteFlowEl: HTMLDivElement | undefined = $state();

  function screenToFlow(clientX: number, clientY: number): { x: number; y: number } {
    if (typeof flow.screenToFlowPosition === "function") {
      return flow.screenToFlowPosition({ x: clientX, y: clientY });
    }
    if (!svelteFlowEl) return { x: 0, y: 0 };
    const rect = svelteFlowEl.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  let cascadeIndex = 0;
  function nextCascadePosition(): { x: number; y: number } {
    if (!svelteFlowEl) return { x: 0, y: 0 };
    const rect = svelteFlowEl.getBoundingClientRect();
    const center = screenToFlow(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    const step = 36;
    // Bounded cascade: wrap the index so successive adds stay clustered near
    // the current viewport centre instead of spiralling ever further away
    // (which is how new nodes ended up off-screen on big boards).
    const i = cascadeIndex;
    cascadeIndex = (cascadeIndex + 1) % 10;
    const angle = i * 0.9;
    const radius = step + Math.sqrt(i) * step * 0.7;
    return {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    };
  }

  // A freshly-added node is easy to lose on a big board. Pan the viewport to
  // it (keeping the current zoom) and flash a brief glow so the eye lands on
  // it. `justAddedId` drives the `.bp-flash-new` class in the sync effect.
  let justAddedId = $state<number | null>(null);
  let flashTimer: ReturnType<typeof setTimeout> | null = null;

  function revealNode(node: BlueprintNode | null) {
    if (!node) return;
    justAddedId = node.id;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      justAddedId = null;
      flashTimer = null;
    }, 1600);
    // Let the store→flow sync run first, then pan. Keep the user's zoom.
    const cx = node.x + (node.width ?? 240) / 2;
    const cy = node.y + (node.height ?? 60) / 2;
    queueMicrotask(() => {
      const zoom = flow.getViewport ? flow.getViewport().zoom : 1;
      void flow.setCenter?.(cx, cy, { zoom, duration: 450 });
    });
  }

  async function handleAddCard() {
    const pos = nextCascadePosition();
    revealNode(await app.addBlueprintCard("New card", pos.x, pos.y));
  }
  async function handleAddDecorative(kind: "text" | "comment" | "title") {
    const pos = nextCascadePosition();
    revealNode(await app.addBlueprintDecorative(kind, "", pos.x, pos.y));
  }
  async function handleAddFrame() {
    if (!svelteFlowEl) return;
    const FRAME_W = 420;
    const FRAME_H = 300;
    const rect = svelteFlowEl.getBoundingClientRect();
    // Centre the frame on the current viewport (its top-left = centre - half).
    const c = screenToFlow(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    revealNode(
      await app.addBlueprintFrame(
        c.x - FRAME_W / 2,
        c.y - FRAME_H / 2,
        FRAME_W,
        FRAME_H,
      ),
    );
  }

  // ----- paste images onto the canvas -----
  // Last cursor position over the canvas, so a pasted image lands where you're
  // pointing rather than always at center.
  let lastPointer: { x: number; y: number } | null = null;

  async function onCanvasPaste(e: ClipboardEvent) {
    if (!app.selectedBlueprint) return;
    // Don't hijack paste while editing a node's title/description or any input.
    const t = e.target as HTMLElement | null;
    if (
      t &&
      (t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA" ||
        t.isContentEditable)
    ) {
      return;
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length === 0) return;
    e.preventDefault();
    try {
      const drop = lastPointer
        ? screenToFlow(lastPointer.x, lastPointer.y)
        : nextCascadePosition();
      for (let i = 0; i < files.length; i++) {
        const url = await saveImageFile(files[i]);
        // Display width from the image's natural size, clamped to a sane
        // range; height stays auto so the card matches the image's aspect.
        let width = 260;
        try {
          const img = await loadImage(url);
          width = Math.round(Math.min(360, Math.max(140, img.naturalWidth)));
        } catch {
          /* keep the default width */
        }
        const created = await app.addBlueprintImageCard(
          url,
          drop.x + i * 24,
          drop.y + i * 24,
          width,
        );
        // Flash/centre the last pasted image so it's easy to spot.
        if (i === files.length - 1) revealNode(created);
      }
    } catch (err) {
      app.setFlash(`Couldn't paste image: ${err}`);
    }
  }

  // ----- PNG export (crop rectangle) -----
  let exportMode = $state(false);
  let exporting = $state(false);
  // Crop rect in container-relative screen pixels.
  let crop = $state({ x: 40, y: 40, w: 400, h: 300 });
  let dragState: {
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    orig: { x: number; y: number; w: number; h: number };
  } | null = null;

  function enterExportMode() {
    if (!svelteFlowEl) return;
    const rect = svelteFlowEl.getBoundingClientRect();
    // Pre-fit the rectangle to the bounding box of all nodes — "export
    // everything" with zero drags; adjust only to export a section.
    if (flowNodes.length > 0 && typeof flow.flowToScreenPosition === "function") {
      const bounds = getNodesBounds(flowNodes);
      const tl = flow.flowToScreenPosition({ x: bounds.x, y: bounds.y });
      const br = flow.flowToScreenPosition({
        x: bounds.x + bounds.width,
        y: bounds.y + bounds.height,
      });
      const pad = 24;
      let x = tl.x - rect.left - pad;
      let y = tl.y - rect.top - pad;
      let w = br.x - tl.x + pad * 2;
      let h = br.y - tl.y + pad * 2;
      // Clamp into the visible container.
      x = Math.max(8, x);
      y = Math.max(8, y);
      w = Math.min(w, rect.width - x - 8);
      h = Math.min(h, rect.height - y - 8);
      if (w >= 60 && h >= 60) {
        crop = { x, y, w, h };
      } else {
        crop = {
          x: rect.width * 0.15,
          y: rect.height * 0.15,
          w: rect.width * 0.7,
          h: rect.height * 0.7,
        };
      }
    } else {
      crop = {
        x: rect.width * 0.15,
        y: rect.height * 0.15,
        w: rect.width * 0.7,
        h: rect.height * 0.7,
      };
    }
    exportMode = true;
  }

  function cropPointerDown(
    e: PointerEvent,
    mode: "move" | "nw" | "ne" | "sw" | "se",
  ) {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragState = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...crop },
    };
  }
  function cropPointerMove(e: PointerEvent) {
    if (!dragState || !svelteFlowEl) return;
    const rect = svelteFlowEl.getBoundingClientRect();
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const o = dragState.orig;
    const MIN = 60;
    if (dragState.mode === "move") {
      crop = {
        ...crop,
        x: Math.min(Math.max(0, o.x + dx), rect.width - o.w),
        y: Math.min(Math.max(0, o.y + dy), rect.height - o.h),
      };
      return;
    }
    let { x, y, w, h } = o;
    if (dragState.mode === "nw" || dragState.mode === "sw") {
      const nx = Math.min(Math.max(0, o.x + dx), o.x + o.w - MIN);
      w = o.w + (o.x - nx);
      x = nx;
    } else {
      w = Math.min(Math.max(MIN, o.w + dx), rect.width - o.x);
    }
    if (dragState.mode === "nw" || dragState.mode === "ne") {
      const ny = Math.min(Math.max(0, o.y + dy), o.y + o.h - MIN);
      h = o.h + (o.y - ny);
      y = ny;
    } else {
      h = Math.min(Math.max(MIN, o.h + dy), rect.height - o.y);
    }
    crop = { x, y, w, h };
  }
  function cropPointerUp() {
    dragState = null;
  }

  function safeName(raw: string): string {
    const cleaned = raw.trim().replace(/[^\w\d-]+/g, "-").replace(/^-+|-+$/g, "");
    return cleaned || "blueprint";
  }

  function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("could not decode the rendered image"));
      img.src = src;
    });
  }

  // Pasted images render via the Tauri asset protocol (convertFileSrc). When
  // html-to-image re-fetches them inside its clone, a cross-origin/tainted
  // response would make the export canvas throw on toBlob. We pre-empt that:
  // fetch each image ourselves and swap its src for an inline data: URI for
  // the duration of the capture, then restore. Best-effort — a failed fetch
  // just leaves the original src (html-to-image then does its own attempt).
  async function inlineImagesForCapture(
    root: HTMLElement,
  ): Promise<() => void> {
    const imgs = Array.from(root.querySelectorAll("img"));
    const restores: Array<() => void> = [];
    await Promise.all(
      imgs.map(async (img) => {
        const src = img.getAttribute("src");
        if (!src || src.startsWith("data:")) return;
        try {
          const res = await fetch(src);
          const blob = await res.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result as string);
            fr.onerror = () => reject(new Error("read failed"));
            fr.readAsDataURL(blob);
          });
          img.setAttribute("src", dataUrl);
          restores.push(() => img.setAttribute("src", src));
        } catch {
          /* leave the original src in place */
        }
      }),
    );
    return () => restores.forEach((r) => r());
  }

  // Edges are rendered by xyflow as zero-sized `overflow: visible` SVGs —
  // a pattern WKWebView clips when html-to-image re-renders it inside a
  // foreignObject, which silently dropped every connection from the export.
  // So we exclude them from the DOM capture and rebuild the edge layer
  // ourselves: read each edge path's `d` (already in flow coordinates) and
  // serialize a properly-sized SVG with a real viewBox.
  function buildEdgeLayerSvg(
    viewportEl: HTMLElement,
    bounds: { x: number; y: number; width: number; height: number },
    outW: number,
    outH: number,
  ): string | null {
    const paths = viewportEl.querySelectorAll<SVGPathElement>(
      "path.svelte-flow__edge-path",
    );
    if (paths.length === 0) return null;
    let stroke = "#b1b1b7";
    let inner = "";
    for (const p of paths) {
      const d = p.getAttribute("d");
      if (!d) continue;
      const cs = getComputedStyle(p);
      if (cs.stroke && cs.stroke !== "none") stroke = cs.stroke;
      const width = cs.strokeWidth || "1";
      const dash =
        cs.strokeDasharray && cs.strokeDasharray !== "none"
          ? cs.strokeDasharray
          : "6 4";
      inner += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
    }
    if (!inner) return null;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outW * 2}" height="${outH * 2}" ` +
      `viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}">${inner}</svg>`
    );
  }

  // Renders the crop region into the composed "card style" PNG and returns
  // the encoded blob. Shared by both Save (file dialog) and Copy (clipboard).
  async function composeCropPng(): Promise<Blob> {
    if (!svelteFlowEl) throw new Error("canvas not ready");
    const viewportEl = svelteFlowEl.querySelector(
      ".svelte-flow__viewport",
    ) as HTMLElement | null;
    if (!viewportEl) throw new Error("canvas not ready");
    const restoreImgs = await inlineImagesForCapture(viewportEl);
    try {
      const rect = svelteFlowEl.getBoundingClientRect();
      const tl = screenToFlow(rect.left + crop.x, rect.top + crop.y);
      const br = screenToFlow(rect.left + crop.x + crop.w, rect.top + crop.y + crop.h);
      const bounds = {
        x: tl.x,
        y: tl.y,
        width: Math.max(1, br.x - tl.x),
        height: Math.max(1, br.y - tl.y),
      };
      // Render at flow scale 1 regardless of the current zoom, 2× pixels.
      const outW = Math.max(1, Math.round(bounds.width));
      const outH = Math.max(1, Math.round(bounds.height));
      const viewport = getViewportForBounds(bounds, outW, outH, 0.05, 8, 0);
      // Transparent capture of just the nodes/edges — the "card" (background,
      // dot grid, margin, border, title) is composed below so the PNG looks
      // like the canvas, not a raw crop.
      const contentUrl = await toPng(viewportEl, {
        width: outW,
        height: outH,
        pixelRatio: 2,
        // The edge SVGs are excluded here and composed manually below —
        // see buildEdgeLayerSvg for why.
        filter: (node) =>
          !(
            node instanceof Element &&
            node.classList?.contains("svelte-flow__edges")
          ),
        style: {
          width: `${outW}px`,
          height: `${outH}px`,
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        },
      });
      const img = await loadImage(contentUrl);
      const edgeSvg = buildEdgeLayerSvg(viewportEl, bounds, outW, outH);
      const edgeImg = edgeSvg
        ? await loadImage(
            "data:image/svg+xml;charset=utf-8," + encodeURIComponent(edgeSvg),
          )
        : null;

      const dark = theme.resolved === "dark";
      const MARGIN = 48;
      const RADIUS = 18;
      const SCALE = 2;
      const W = outW + MARGIN * 2;
      const H = outH + MARGIN * 2;
      const canvas = document.createElement("canvas");
      canvas.width = W * SCALE;
      canvas.height = H * SCALE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.scale(SCALE, SCALE);

      // Card shape: rounded rect, transparent outside.
      const roundedRect = () => {
        ctx.beginPath();
        ctx.roundRect(0.5, 0.5, W - 1, H - 1, RADIUS);
      };
      roundedRect();
      ctx.save();
      ctx.clip();

      // Flat background + the canvas's dot grid, phase-aligned to the flow
      // coordinates so dots line up with where nodes sat on screen.
      ctx.fillStyle = dark ? "#0a0a0a" : "#fafafa";
      ctx.fillRect(0, 0, W, H);
      const GAP = 20;
      const phase = (v: number) => ((v % GAP) + GAP) % GAP;
      const px = phase(MARGIN - bounds.x);
      const py = phase(MARGIN - bounds.y);
      ctx.fillStyle = dark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.14)";
      for (let x = px - GAP; x <= W + GAP; x += GAP) {
        for (let y = py - GAP; y <= H + GAP; y += GAP) {
          ctx.beginPath();
          ctx.arc(x, y, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Edge layer first (under the nodes), then the captured nodes,
      // both inset by the margin.
      if (edgeImg) ctx.drawImage(edgeImg, MARGIN, MARGIN, outW, outH);
      ctx.drawImage(img, MARGIN, MARGIN, outW, outH);

      // Blueprint title, bottom-left corner of the card.
      const title = app.selectedBlueprint?.title ?? "";
      if (title) {
        ctx.font =
          "600 13px ui-sans-serif, -apple-system, BlinkMacSystemFont, system-ui, sans-serif";
        ctx.fillStyle = dark ? "rgba(229,229,229,0.75)" : "rgba(64,64,64,0.75)";
        ctx.textBaseline = "middle";
        ctx.fillText(title, 20, H - MARGIN / 2);
      }
      ctx.restore();

      // Hairline border on the card edge.
      roundedRect();
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png"),
      );
      if (!blob) throw new Error("PNG encoding failed");
      return blob;
    } finally {
      restoreImgs();
    }
  }

  async function doExport() {
    if (exporting) return;
    exporting = true;
    try {
      const blob = await composeCropPng();
      const path = await save({
        defaultPath: `${safeName(app.selectedBlueprint?.title ?? "blueprint")}.png`,
        filters: [{ name: "PNG", extensions: ["png"] }],
      });
      if (!path) return; // user cancelled the dialog
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      await saveBinaryFile(path, bytes);
      app.setFlash("PNG exported");
      exportMode = false;
    } catch (e) {
      app.setFlash(`Couldn't export PNG: ${e instanceof Error ? e.message : e}`);
    } finally {
      exporting = false;
    }
  }

  async function doCopy() {
    if (exporting) return;
    exporting = true;
    try {
      const blob = await composeCropPng();
      // Route through the native clipboard — WKWebView blocks
      // navigator.clipboard.write() for images (NotAllowedError).
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      await copyImageToClipboard(bytes);
      app.setFlash("PNG copied to clipboard");
      exportMode = false;
    } catch (e) {
      app.setFlash(`Couldn't copy PNG: ${e instanceof Error ? e.message : e}`);
    } finally {
      exporting = false;
    }
  }

  // ----- presenter view -----
  // A read-only-feeling "stage" mode for screen-sharing: authoring chrome
  // hides, the backdrop swaps to a stage gradient, and hovering any node
  // spotlights it (all others dim). Pure CSS off the `bp-presenting` class —
  // no node-data changes, so the identity caches stay intact.
  let presenting = $state(false);

  let stageBg = $derived(
    theme.resolved === "dark"
      ? "radial-gradient(circle at 50% -10%, #1b2540 0%, #0a0e1a 65%)"
      : "radial-gradient(circle at 50% -10%, #eef2fb 0%, #dde5f3 72%)",
  );

  function togglePresenting() {
    presenting = !presenting;
    if (presenting) exportMode = false;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === "Escape" && importOpen) {
      importOpen = false;
      return;
    }
    if (e.key === "Escape" && presenting) presenting = false;
  }

  // ----- import diagram (text → connected cards) -----
  let importOpen = $state(false);
  let importText = $state("");
  let importing = $state(false);

  type ParsedNode = { title: string; description: string };

  // Parse the mini-DSL:
  //   Name: description        → a card (title = Name)
  //   A -> B  (or A -> B -> C) → edges (auto-creates undefined names)
  // A line is a node def when the text before its first ":" has no arrow, so a
  // description may itself contain "->".
  function parseImport(text: string): {
    nodes: Map<string, ParsedNode>;
    edges: { from: string; to: string }[];
  } {
    const nodes = new Map<string, ParsedNode>();
    const edges: { from: string; to: string }[] = [];
    const ensure = (raw: string): string | null => {
      const k = raw.trim();
      if (!k) return null;
      if (!nodes.has(k)) nodes.set(k, { title: k, description: "" });
      return k;
    };
    const arrow = /-+>/;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const ci = line.indexOf(":");
      if (ci > 0 && !arrow.test(line.slice(0, ci))) {
        const key = line.slice(0, ci).trim();
        if (key) nodes.set(key, { title: key, description: line.slice(ci + 1).trim() });
      } else if (arrow.test(line)) {
        const parts = line.split(arrow).map((s) => s.trim()).filter(Boolean);
        for (let i = 0; i < parts.length - 1; i++) {
          const a = ensure(parts[i]);
          const b = ensure(parts[i + 1]);
          if (a && b) edges.push({ from: a, to: b });
        }
      } else {
        ensure(line);
      }
    }
    return { nodes, edges };
  }

  // Layered (top-down) auto-layout: longest-path layering (Kahn's), each layer
  // a row, nodes centered within their row. Cycle nodes fall back to layer 0.
  function layoutImport(
    nodes: Map<string, ParsedNode>,
    edges: { from: string; to: string }[],
  ): Map<string, { x: number; y: number }> {
    const keys = [...nodes.keys()];
    const adj = new Map<string, string[]>(keys.map((k) => [k, []]));
    const indeg = new Map<string, number>(keys.map((k) => [k, 0]));
    for (const e of edges) {
      if (!adj.has(e.from) || !adj.has(e.to) || e.from === e.to) continue;
      adj.get(e.from)!.push(e.to);
      indeg.set(e.to, indeg.get(e.to)! + 1);
    }
    const layer = new Map<string, number>(keys.map((k) => [k, 0]));
    const q = keys.filter((k) => indeg.get(k) === 0);
    const left = new Map(indeg);
    while (q.length) {
      const u = q.shift()!;
      for (const v of adj.get(u)!) {
        layer.set(v, Math.max(layer.get(v)!, layer.get(u)! + 1));
        left.set(v, left.get(v)! - 1);
        if (left.get(v) === 0) q.push(v);
      }
    }
    const byLayer = new Map<number, string[]>();
    for (const k of keys) {
      const L = layer.get(k)!;
      (byLayer.get(L) ?? byLayer.set(L, []).get(L)!).push(k);
    }
    const COL = 280;
    const ROW = 170;
    const pos = new Map<string, { x: number; y: number }>();
    for (const [L, arr] of byLayer) {
      arr.forEach((k, i) => {
        pos.set(k, { x: (i - (arr.length - 1) / 2) * COL, y: L * ROW });
      });
    }
    return pos;
  }

  async function doImport() {
    if (importing) return;
    const { nodes, edges } = parseImport(importText);
    if (nodes.size === 0) {
      app.setFlash("Nothing to import — add at least one box");
      return;
    }
    importing = true;
    try {
      const pos = layoutImport(nodes, edges);
      // Drop the diagram to the right of any existing content (else at the
      // viewport centre) so it doesn't land on top of the current board.
      let base = { x: 0, y: 0 };
      if (flowNodes.length > 0) {
        const b = getNodesBounds(flowNodes);
        base = { x: b.x + b.width + 120, y: b.y };
      } else if (svelteFlowEl) {
        const r = svelteFlowEl.getBoundingClientRect();
        const c = screenToFlow(r.left + r.width / 2, r.top + r.height / 2);
        base = { x: c.x - 120, y: c.y - 80 };
      }

      const keyToId = new Map<string, number>();
      for (const [key, node] of nodes) {
        const p = pos.get(key) ?? { x: 0, y: 0 };
        const created = await app.addBlueprintCard(
          node.title,
          base.x + p.x,
          base.y + p.y,
        );
        if (!created) continue;
        keyToId.set(key, created.id);
        if (node.description) {
          await app.updateBlueprintCard(created.id, null, node.description);
        }
      }

      const madeEdge = new Set<string>();
      for (const e of edges) {
        const s = keyToId.get(e.from);
        const t = keyToId.get(e.to);
        if (!s || !t || s === t) continue;
        const ek = `${s} ${t}`;
        if (madeEdge.has(ek)) continue;
        madeEdge.add(ek);
        try {
          await app.addBlueprintEdge(s, t, "b", "t");
        } catch {
          /* skip a rejected edge, keep importing */
        }
      }

      importOpen = false;
      importText = "";
      app.setFlash(`Imported ${keyToId.size} node${keyToId.size === 1 ? "" : "s"}`);

      // Pan to the imported diagram.
      const xs = [...pos.values()];
      if (xs.length) {
        const minX = Math.min(...xs.map((p) => p.x));
        const maxX = Math.max(...xs.map((p) => p.x));
        const minY = Math.min(...xs.map((p) => p.y));
        const maxY = Math.max(...xs.map((p) => p.y));
        const cx = base.x + (minX + maxX) / 2 + 120;
        const cy = base.y + (minY + maxY) / 2 + 40;
        queueMicrotask(() => {
          const zoom = flow.getViewport ? flow.getViewport().zoom : 1;
          void flow.setCenter?.(cx, cy, { zoom, duration: 500 });
        });
      }
    } catch (e) {
      app.setFlash(`Import failed: ${e instanceof Error ? e.message : e}`);
    } finally {
      importing = false;
    }
  }

  // ----- blueprint title (rename from the top-left chip) -----
  let editingTitle = $state(false);
  let titleDraft = $state("");
  let titleInputEl: HTMLInputElement | undefined = $state();

  function startTitleEdit() {
    if (!app.selectedBlueprint) return;
    titleDraft = app.selectedBlueprint.title;
    editingTitle = true;
    queueMicrotask(() => {
      titleInputEl?.focus();
      titleInputEl?.select();
    });
  }
  async function commitTitle() {
    editingTitle = false;
    const next = titleDraft.trim();
    if (
      !app.selectedBlueprint ||
      !next ||
      next === app.selectedBlueprint.title
    ) {
      return;
    }
    await app.renameBlueprint(app.selectedBlueprint.id, next);
  }
  function onTitleKey(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      (e.target as HTMLInputElement).blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      editingTitle = false;
    }
  }

  let colorMode = $derived<"light" | "dark">(
    theme.resolved === "dark" ? "dark" : "light",
  );

  // Labeled toolbar buttons (icon + short text). With Export/Presenter moved
  // into the xyflow Controls, the top-right cluster is just the four Add
  // buttons, so there's room for labels again.
  const addBtn =
    "inline-flex items-center gap-1.5 rounded-md border border-neutral-300/70 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-neutral-700 shadow-sm backdrop-blur hover:bg-neutral-100 dark:border-neutral-700/70 dark:bg-neutral-900/85 dark:text-neutral-200 dark:hover:bg-neutral-800";
</script>

<svelte:window onkeydown={onWindowKey} onpaste={onCanvasPaste} />

<div
  bind:this={svelteFlowEl}
  class="relative h-full w-full bg-neutral-50 dark:bg-neutral-950"
  class:bp-presenting={presenting}
  style={presenting ? `background: ${stageBg};` : ""}
  role="application"
  aria-label="Blueprint canvas"
  onpointermove={(e) => (lastPointer = { x: e.clientX, y: e.clientY })}
  onclickcapture={(e) => {
    // Presenter view is read-only: swallow clicks before they reach a node's
    // click-to-edit / remove handlers. Scope this to NODE clicks only — the
    // Exit button + hint (this wrapper) and the xyflow Controls (Export /
    // Presenter buttons, inside `.svelte-flow` but not a node) must still
    // receive clicks. Panning & zoom use pointer/wheel events and the
    // spotlight is pure CSS, so both keep working.
    if (
      presenting &&
      e.target instanceof Element &&
      e.target.closest(".svelte-flow__node")
    ) {
      e.stopPropagation();
    }
  }}
>
  {#if app.blueprintLoading}
    <div class="absolute inset-0 z-10 flex items-center justify-center">
      <p class="text-sm text-neutral-500">Loading the blueprint…</p>
    </div>
  {:else if app.blueprintNodes.length === 0}
    <div class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-8 text-center">
      <div class="max-w-md rounded-xl border border-sky-200/60 bg-white/80 px-6 py-5 text-sm text-neutral-600 backdrop-blur dark:border-sky-900/40 dark:bg-neutral-900/80 dark:text-neutral-300">
        <p class="mb-2 text-base font-semibold text-sky-700 dark:text-sky-300">
          {app.selectedBlueprint?.title ?? "Blueprint"}
        </p>
        <p>
          Add a <strong>Card</strong> (top-right) for each part of your design,
          then drag from one card's edge to another to connect them. Cards
          connect from any side — flow left→right or top→bottom.
        </p>
      </div>
    </div>
  {/if}

  <SvelteFlow
    bind:nodes={flowNodes}
    bind:edges={flowEdges}
    {nodeTypes}
    fitView
    fitViewOptions={{ maxZoom: 1, padding: 0.3 }}
    minZoom={0.3}
    maxZoom={1.5}
    colorMode={colorMode}
    connectionMode={ConnectionMode.Loose}
    selectionMode={SelectionMode.Partial}
    nodesDraggable={!presenting}
    nodesConnectable={!presenting}
    elementsSelectable={!presenting}
    onnodedragstop={onNodeDragStop}
    onconnect={onConnect}
    ondelete={onDelete}
    onedgeclick={presenting ? undefined : onEdgeClick}
    deleteKey={presenting ? [] : ["Backspace", "Delete"]}
  >
    <Background />
    <Controls>
      <!-- Custom control buttons appended after the default zoom/fit/lock.
           Export + Presenter live here (not the top-right cluster) so the
           canvas tools are together. These sit outside `.svelte-flow__node`,
           so the presenter-mode click lock doesn't swallow them. -->
      <ControlButton
        class="bp-ctrl-export"
        color="#f59e0b"
        colorHover="#d97706"
        onclick={enterExportMode}
        title="Export / copy PNG"
        aria-label="Export"
      >
        <!-- Scissors — export = crop a region. Stroke-based (see CSS override
             so the finger-holes stay open rings, not filled dots). -->
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <line x1="20" y1="4" x2="8.12" y2="15.88" />
          <line x1="14.47" y1="14.48" x2="20" y2="20" />
          <line x1="8.12" y1="8.12" x2="12" y2="12" />
        </svg>
      </ControlButton>
      <ControlButton
        class="bp-ctrl-present"
        color="#8b5cf6"
        colorHover="#7c3aed"
        onclick={togglePresenting}
        title={presenting ? "Exit presenter view" : "Presenter view"}
        aria-label="Presenter view"
      >
        <svg viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M4 3a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm4.4 3.32A.7.7 0 007.3 6.9v6.2a.7.7 0 001.1.58l4.65-3.1a.7.7 0 000-1.16L8.4 6.32z" clip-rule="evenodd"/>
        </svg>
      </ControlButton>
    </Controls>
    <MiniMap pannable zoomable />
  </SvelteFlow>

  <!-- Blueprint title (click to rename) + copyable reference chip (top-left) -->
  <div class="pointer-events-none absolute left-4 top-4 z-20 flex items-center gap-2">
    {#if editingTitle}
      <input
        bind:this={titleInputEl}
        bind:value={titleDraft}
        onblur={commitTitle}
        onkeydown={onTitleKey}
        placeholder="Blueprint title"
        class="pointer-events-auto rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 shadow-sm outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-sky-700 dark:bg-neutral-900 dark:text-neutral-100"
      />
    {:else}
      <button
        type="button"
        title="Rename blueprint"
        onclick={startTitleEdit}
        class="pointer-events-auto rounded-md border border-neutral-200/70 bg-white/85 px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow-sm backdrop-blur transition-colors hover:bg-white dark:border-neutral-700/70 dark:bg-neutral-900/85 dark:text-neutral-200 dark:hover:bg-neutral-800"
      >
        {app.selectedBlueprint?.title ?? ""}
      </button>
    {/if}
    {#if app.selectedBlueprint}
      <span class="pointer-events-auto">
        <IdChip kind="blueprint" id={app.selectedBlueprint.id} />
      </span>
      <span class="pointer-events-auto rounded-full bg-white/85 backdrop-blur dark:bg-neutral-900/85">
        <ProjectPicker kind="blueprint" id={app.selectedBlueprint.id} size="md" />
      </span>
    {/if}
  </div>

  <!-- Add-affordance cluster (top-right) -->
  {#if !exportMode && !presenting}
    <div class="absolute right-4 top-4 z-20 flex items-start gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-sky-300/70 bg-sky-50/90 px-2.5 py-1.5 text-xs font-semibold text-sky-800 shadow-sm backdrop-blur hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/70 dark:text-sky-200 dark:hover:bg-sky-900"
        onclick={handleAddCard}
        title="Add card"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/>
        </svg>
        Card
      </button>
      <button
        type="button"
        class={addBtn}
        onclick={handleAddFrame}
        title="Add frame — a labeled box to group a diagram"
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" class="h-4 w-4">
          <rect x="3" y="4.5" width="14" height="11" rx="1.5" stroke-dasharray="3 2"/>
        </svg>
        Frame
      </button>
      <button
        type="button"
        class={addBtn}
        onclick={() => handleAddDecorative("title")}
        title="Add header"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path d="M4 3a1 1 0 011 1v5h10V4a1 1 0 112 0v12a1 1 0 11-2 0v-5H5v5a1 1 0 11-2 0V4a1 1 0 011-1z"/>
        </svg>
        Header
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-amber-300/70 bg-amber-50/90 px-2.5 py-1.5 text-xs font-medium text-amber-800 shadow-sm backdrop-blur hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900"
        onclick={() => handleAddDecorative("text")}
        title="Add text"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path d="M4 4a2 2 0 012-2h10a2 2 0 012 2v9.586a1 1 0 01-.293.707l-3.414 3.414A1 1 0 0111.586 18H6a2 2 0 01-2-2V4zm10 11h2v-2h-2v2z" />
        </svg>
        Text
      </button>
      <button
        type="button"
        class={addBtn}
        onclick={() => handleAddDecorative("comment")}
        title="Add comment"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path fill-rule="evenodd" d="M3 4a2 2 0 012-2h10a2 2 0 012 2v8a2 2 0 01-2 2h-3.586l-2.707 2.707A1 1 0 017 16v-2H5a2 2 0 01-2-2V4zm4 4a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd"/>
        </svg>
        Comment
      </button>
      <span class="h-7 w-px self-center bg-neutral-200/80 dark:bg-neutral-700/80"></span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-emerald-300/70 bg-emerald-50/90 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm backdrop-blur hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-900"
        onclick={() => {
          importOpen = true;
        }}
        title="Import a diagram from text (boxes + connections)"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v6.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 111.414-1.414L9 10.586V4a1 1 0 011-1z" clip-rule="evenodd"/>
          <path d="M4 14a1 1 0 011 1v1h10v-1a1 1 0 112 0v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1a1 1 0 011-1z"/>
        </svg>
        Import
      </button>
    </div>
  {/if}

  <!-- Import-diagram modal -->
  {#if importOpen}
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import diagram"
      class="absolute inset-0 z-40 flex items-center justify-center bg-neutral-900/40 p-4 backdrop-blur-sm dark:bg-black/50"
    >
      <button
        type="button"
        class="absolute inset-0 cursor-default"
        aria-label="Cancel"
        onclick={() => (importOpen = false)}
      ></button>
      <div class="relative flex max-h-[85%] w-full max-w-lg flex-col rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-2xl dark:border-neutral-700/80 dark:bg-neutral-900">
        <h2 class="mb-1 text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Import diagram
        </h2>
        <p class="mb-3 text-xs text-neutral-500 dark:text-neutral-400">
          One <code class="rounded bg-neutral-200/60 px-1 dark:bg-neutral-700/50">Name: description</code>
          per line for each box, then
          <code class="rounded bg-neutral-200/60 px-1 dark:bg-neutral-700/50">A -&gt; B</code>
          lines to connect them. Undefined names become empty cards.
        </p>
        <textarea
          bind:value={importText}
          spellcheck="false"
          placeholder={`Box1: This is the description of box 1.\nBox2: This is the description of box 2.\nBox3: This is the description of box 3.\nBox4: This is the description of box 4.\n\nBox1 -> Box2\nBox1 -> Box3\nBox1 -> Box4\nBox2 -> Box4`}
          class="min-h-52 flex-1 resize-none rounded-md border border-neutral-300/70 bg-white px-3 py-2 font-mono text-[13px] leading-relaxed outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700/70 dark:bg-neutral-900/50 dark:text-neutral-100"
        ></textarea>
        <footer class="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            class="rounded-md border border-neutral-300/70 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700/70 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
            onclick={() => (importOpen = false)}
          >
            Cancel
          </button>
          <button
            type="button"
            class="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            disabled={importing}
            onclick={doImport}
          >
            {importing ? "Importing…" : "Import"}
          </button>
        </footer>
      </div>
    </div>
  {/if}

  <!-- Presenter view: minimal exit control + hover hint -->
  {#if presenting}
    <div class="absolute left-1/2 top-4 z-40 flex -translate-x-1/2 items-center gap-2">
      <span class="rounded-md bg-neutral-900/75 px-3 py-1.5 text-xs text-white backdrop-blur dark:bg-neutral-100/85 dark:text-neutral-900">
        Presenter view — hover a box to spotlight it
      </span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-violet-300/70 bg-white/90 px-3 py-1.5 text-xs font-semibold text-violet-800 shadow-sm backdrop-blur hover:bg-violet-50 dark:border-violet-700/70 dark:bg-neutral-900/85 dark:text-violet-200 dark:hover:bg-neutral-800"
        onclick={togglePresenting}
        title="Exit presenter view (Esc)"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
          <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
        </svg>
        Exit
      </button>
    </div>
  {/if}

  <!-- Export mode: dimmed overlay with a movable / resizable crop rect. -->
  {#if exportMode}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="absolute inset-0 z-30 overflow-hidden"
      onpointermove={cropPointerMove}
      onpointerup={cropPointerUp}
    >
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="bp-crop"
        style="left: {crop.x}px; top: {crop.y}px; width: {crop.w}px; height: {crop.h}px;"
        onpointerdown={(e) => cropPointerDown(e, "move")}
      >
        {#each ["nw", "ne", "sw", "se"] as const as corner (corner)}
          <div
            class="bp-crop-handle bp-crop-{corner}"
            onpointerdown={(e) => cropPointerDown(e, corner)}
          ></div>
        {/each}
        <span class="bp-crop-size">{Math.round(crop.w)} × {Math.round(crop.h)}</span>
      </div>

      <div class="absolute left-1/2 top-4 z-40 flex -translate-x-1/2 items-center gap-2">
        <span class="rounded-md bg-neutral-900/80 px-3 py-1.5 text-xs text-white backdrop-blur dark:bg-neutral-100/90 dark:text-neutral-900">
          Drag the frame around what you want to export
        </span>
        <button
          type="button"
          class="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-60"
          disabled={exporting}
          onclick={doExport}
        >
          {exporting ? "Working…" : "Save PNG"}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-sky-300/70 bg-white/90 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-sm backdrop-blur hover:bg-sky-50 disabled:opacity-60 dark:border-sky-700/70 dark:bg-neutral-900/85 dark:text-sky-200 dark:hover:bg-neutral-800"
          disabled={exporting}
          onclick={doCopy}
          title="Copy the framed region to the clipboard"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
            <path d="M7 3a2 2 0 00-2 2v8a2 2 0 002 2h6a2 2 0 002-2V7.414A2 2 0 0014.414 6L12 3.586A2 2 0 0010.586 3H7z"/>
            <path d="M3 7a2 2 0 012-2v10h8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/>
          </svg>
          Copy
        </button>
        <button
          type="button"
          class="rounded-md border border-neutral-300/70 bg-white/90 px-3 py-1.5 text-xs text-neutral-700 hover:bg-neutral-100 dark:border-neutral-600/70 dark:bg-neutral-900/85 dark:text-neutral-200 dark:hover:bg-neutral-800"
          onclick={() => (exportMode = false)}
        >
          Cancel
        </button>
      </div>
    </div>
  {/if}

  <!-- Floating edge-label editor -->
  {#if edgeLabelEdit}
    <div
      class="fixed z-50 flex items-center gap-1"
      style="left: {edgeLabelEdit.x - 92}px; top: {edgeLabelEdit.y - 16}px;"
    >
      <input
        bind:this={edgeLabelInput}
        bind:value={edgeLabelEdit.draft}
        onblur={commitEdgeLabel}
        onkeydown={onEdgeLabelKey}
        class="w-40 rounded-md border border-sky-300 bg-white px-2 py-1 text-xs shadow-lg outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-sky-700 dark:bg-neutral-900 dark:text-neutral-100"
        placeholder="Edge label…"
      />
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded-md border border-red-300/70 bg-white text-red-500 shadow-lg transition-colors hover:bg-red-50 dark:border-red-800/70 dark:bg-neutral-900 dark:hover:bg-red-950/40"
        title="Delete this connection"
        aria-label="Delete this connection"
        onmousedown={(e) => e.preventDefault()}
        onclick={deleteEditedEdge}
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5">
          <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd"/>
        </svg>
      </button>
    </div>
  {/if}
</div>

<style>
  /* Edge labels are absolutely-positioned divs with shrink-to-fit width —
     near the container's coordinate edge they get squeezed and wrap/clip.
     Force content-sized, single-line labels, styled as a small chip. */
  :global(.svelte-flow__edge-label) {
    width: max-content;
    max-width: 240px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 2px 8px;
    border-radius: 9999px;
    font-size: 10px;
    font-weight: 600;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.08);
  }
  :global(.svelte-flow.dark .svelte-flow__edge-label) {
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
  }

  /* The scissors (export) control button is stroke-based; xyflow forces
     `fill: currentColor` on control-button svgs, which would fill the finger
     holes. Override to outline the strokes. More specific than xyflow's rule. */
  :global(.svelte-flow__controls-button.bp-ctrl-export svg) {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  /* Frame nodes must NOT capture pointer events over their (large) interior,
     or they block hovering/clicking the cards sitting on top — which showed
     up as "can't hover the nodes inside a frame" (notably in presenter view).
     The wrapper is pass-through; only the label, remove ×, and resize handles
     stay interactive (so the frame is still renamable / removable / resizable,
     and draggable by its label). Interior clicks fall through to the cards or
     the pane (so you can also pan through a frame). */
  :global(.svelte-flow__node-bpFrame) {
    pointer-events: none;
  }
  :global(.svelte-flow__node-bpFrame .bp-frame-label),
  :global(.svelte-flow__node-bpFrame .bp-frame-input),
  :global(.svelte-flow__node-bpFrame .bp-frame-remove),
  :global(.svelte-flow__node-bpFrame .bp-frame-resize-handle),
  :global(.svelte-flow__node-bpFrame .bp-frame-resize-line) {
    pointer-events: auto;
  }


  /* ----- presenter view spotlight -----
     Every node eases opacity/filter so dimming is smooth. The moment the
     cursor is over ANY node (`:has(...:hover)`), all nodes dim; the hovered
     one is exempted by the more-specific `:hover` rule and lifts with a
     drop-shadow (which follows the card's rounded shape — unlike a box-shadow
     on the rectangular node wrapper). No transform: xyflow owns the node's
     inline translate and a CSS scale would fight it. */
  :global(.bp-presenting .svelte-flow__node) {
    transition:
      opacity 180ms ease,
      filter 180ms ease;
  }
  :global(.bp-presenting:has(.svelte-flow__node:hover) .svelte-flow__node) {
    opacity: 0.22;
    filter: saturate(0.8);
  }
  :global(.bp-presenting .svelte-flow__node:hover) {
    opacity: 1 !important;
    filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.3)) !important;
    z-index: 60 !important;
  }
  /* Freshly-added node: a brief sky-blue glow so it's easy to spot on a big
     board (paired with a pan-to in revealNode). drop-shadow follows the
     node's rounded shape; the animation is one-shot. */
  :global(.svelte-flow__node.bp-flash-new) {
    animation: bp-flash 1.5s ease-out;
    z-index: 55;
  }
  @keyframes -global-bp-flash {
    0% {
      filter: drop-shadow(0 0 0 rgba(14, 165, 233, 0));
    }
    15% {
      filter: drop-shadow(0 0 12px rgba(14, 165, 233, 0.95));
    }
    100% {
      filter: drop-shadow(0 0 0 rgba(14, 165, 233, 0));
    }
  }

  /* Reveal the wrapper's stage gradient: xyflow paints its own opaque pane
     background that otherwise hides it, so drop that to transparent while
     presenting. */
  :global(.bp-presenting .svelte-flow),
  :global(.bp-presenting .svelte-flow__pane),
  :global(.bp-presenting .svelte-flow__renderer) {
    background: transparent !important;
  }
  /* Read-only feel: hide in-node ACTION buttons (remove ×, colour strip) while
     presenting. Scoped to `-remove` buttons + the colour picker — NOT content
     buttons like `.title-display` / `.comment-display`, which ARE the node's
     text (hiding those made section headers disappear). */
  :global(.bp-presenting .svelte-flow__node [class*="-remove"]),
  :global(.bp-presenting .svelte-flow__node .bp-card-colors) {
    display: none !important;
  }

  .bp-crop {
    position: absolute;
    border: 2px dashed rgb(14, 165, 233);
    border-radius: 4px;
    cursor: move;
    /* One huge shadow dims everything outside the frame. */
    box-shadow: 0 0 0 100000px rgba(0, 0, 0, 0.4);
    touch-action: none;
  }
  .bp-crop-handle {
    position: absolute;
    width: 14px;
    height: 14px;
    background: rgb(14, 165, 233);
    border: 2px solid white;
    border-radius: 3px;
    touch-action: none;
  }
  .bp-crop-nw { left: -8px; top: -8px; cursor: nwse-resize; }
  .bp-crop-ne { right: -8px; top: -8px; cursor: nesw-resize; }
  .bp-crop-sw { left: -8px; bottom: -8px; cursor: nesw-resize; }
  .bp-crop-se { right: -8px; bottom: -8px; cursor: nwse-resize; }
  .bp-crop-size {
    position: absolute;
    left: 4px;
    bottom: 4px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(14, 165, 233, 0.9);
    color: white;
    font-size: 10px;
    font-family: ui-monospace, monospace;
    pointer-events: none;
  }
</style>
