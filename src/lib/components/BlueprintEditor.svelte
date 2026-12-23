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
    MarkerType,
    useSvelteFlow,
    type Connection,
    type Edge,
    type EdgeTypes,
    type Node,
    type NodeTypes,
  } from "@xyflow/svelte";
  import { toPng } from "html-to-image";
  import { confirm, save } from "@tauri-apps/plugin-dialog";
  import { app } from "$lib/stores/app.svelte";
  import {
    saveBinaryFile,
    saveImageFile,
    copyImageToClipboard,
    type BlueprintEdge,
    type BlueprintEdgeStyle,
    type BlueprintNode,
  } from "$lib/ipc";
  import BlueprintShapeNode from "$lib/components/BlueprintShapeNode.svelte";
  import BlueprintIconNode from "$lib/components/BlueprintIconNode.svelte";
  import BlueprintLinkedNode from "$lib/components/BlueprintLinkedNode.svelte";
  import BlueprintEdgeLine from "$lib/components/BlueprintEdgeLine.svelte";
  import BlueprintAddMenu, { type AddAction } from "$lib/components/BlueprintAddMenu.svelte";
  import BlueprintIconPicker from "$lib/components/BlueprintIconPicker.svelte";
  import { CHECKLIST_SEED, shapeDef } from "$lib/blueprintElements";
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
    // Sprint 86 card variants: same row kind ('card'), drawn by their own node
    // component. Order matters: a shape, then an icon node, then a link.
    if (n.kind === "card" && n.shape) {
      const def = shapeDef(n.shape);
      return {
        id: String(n.id),
        type: "bpShape",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        width: n.width ?? def.w,
        height: n.height ?? def.h,
        data: { nodeId: n.id, title: n.title, color: n.color, shape: n.shape },
      };
    }
    if (n.kind === "card" && n.icon !== null && n.icon !== undefined) {
      return {
        id: String(n.id),
        type: "bpIcon",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        width: n.width ?? 128,
        data: {
          nodeId: n.id,
          title: n.title,
          icon: n.icon,
          color: n.color,
          onPickIcon: openIconPicker,
        },
      };
    }
    if (n.kind === "card" && n.refKind && n.refId !== null) {
      return {
        id: String(n.id),
        type: "bpLinked",
        zIndex: 1,
        position: { x: n.x, y: n.y },
        width: n.width ?? 240,
        data: { nodeId: n.id, title: n.title, refKind: n.refKind, refId: n.refId },
      };
    }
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

  // Connection line styles (Sprint 86). null = the original marching dashes
  // with no arrow heads (the motion already conveys direction); the others
  // are static lines with closed arrows.
  const ARROW = { type: MarkerType.ArrowClosed, width: 16, height: 16 };
  function toFlowEdge(e: BlueprintEdge, focus: "hot" | "dim" | null): Edge {
    const st = e.style;
    return {
      id: String(e.id),
      type: "bpEdge",
      source: String(e.sourceId),
      target: String(e.targetId),
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
      label: e.label ?? undefined,
      animated: !st,
      style: !st
        ? "stroke-dasharray: 6 4;"
        : st === "dotted"
          ? "stroke-dasharray: 1.5 5; stroke-linecap: round; stroke-width: 2;"
          : undefined,
      markerEnd: st && st !== "plain" ? ARROW : undefined,
      markerStart: st === "both" ? ARROW : undefined,
      class: focus ? `bp-step-${focus}` : undefined,
      data: { step: e.step, focus, onLabelClick: onEdgeLabelClick },
    };
  }

  const nodeTypes: NodeTypes = {
    bpCard: BlueprintCardNode as unknown as NodeTypes[string],
    bpFrame: BlueprintFrameNode as unknown as NodeTypes[string],
    textNote: MapTextNode as unknown as NodeTypes[string],
    comment: MapCommentNode as unknown as NodeTypes[string],
    title: MapTitleNode as unknown as NodeTypes[string],
    bpShape: BlueprintShapeNode as unknown as NodeTypes[string],
    bpIcon: BlueprintIconNode as unknown as NodeTypes[string],
    bpLinked: BlueprintLinkedNode as unknown as NodeTypes[string],
  };
  const edgeTypes: EdgeTypes = {
    bpEdge: BlueprintEdgeLine as unknown as EdgeTypes[string],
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
    if (ad.shape !== bd.shape) return false;
    if (ad.icon !== bd.icon) return false;
    if (ad.refKind !== bd.refKind || ad.refId !== bd.refId) return false;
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
      a.label === b.label &&
      a.style === b.style &&
      a.animated === b.animated &&
      a.class === b.class &&
      (a.markerEnd === undefined) === (b.markerEnd === undefined) &&
      (a.markerStart === undefined) === (b.markerStart === undefined) &&
      (a.data as { step?: unknown })?.step === (b.data as { step?: unknown })?.step
    );
  }

  $effect(() => {
    if (!app.selectedBlueprint) return;

    // Read justAddedId so this effect re-runs when a node is flashed / cleared.
    const flashId = justAddedId;
    // Presenter steps (Sprint 86): while a step is playing, its connections and
    // their two ends are "hot", everything else dims.
    const stepOn = presenting && playStep > 0;
    const hotNodes = new Set<number>();
    if (stepOn) {
      for (const e of app.blueprintEdges) {
        if (e.step === playStep) {
          hotNodes.add(e.sourceId);
          hotNodes.add(e.targetId);
        }
      }
    }
    const nextNodes: Node[] = [];
    const seenNodeIds = new Set<string>();
    for (const n of app.blueprintNodes) {
      const candidate = toFlowNode(n);
      if (stepOn && n.kind !== "frame") candidate.class = hotNodes.has(n.id) ? "bp-step-hot" : "bp-step-dim";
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
      const candidate = toFlowEdge(e, stepOn ? (e.step === playStep ? "hot" : "dim") : null);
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

  // Every delete asks first (Sprint 86) — the × on any element and the
  // Backspace / Delete keys both come through here. Connections removed only
  // because their element goes count as part of that element.
  const KIND_NAME: Record<string, string> = {
    bpCard: "card",
    bpShape: "shape",
    bpIcon: "icon",
    bpLinked: "linked item",
    bpFrame: "frame",
    textNote: "text",
    comment: "comment",
    title: "header",
  };
  async function onBeforeDelete(args: { nodes: Node[]; edges: Edge[] }): Promise<boolean> {
    const { nodes, edges } = args;
    if (nodes.length === 0 && edges.length === 0) return false;
    const nodeIds = new Set(nodes.map((n) => n.id));
    const ownEdges = edges.filter((e) => !nodeIds.has(e.source) && !nodeIds.has(e.target));
    const attached = edges.length - ownEdges.length;
    let what: string;
    if (nodes.length === 1 && ownEdges.length === 0) {
      const n = nodes[0];
      const d = n.data as { title?: string; content?: string };
      const name = (d.title ?? d.content ?? "").trim();
      what = `this ${KIND_NAME[n.type ?? ""] ?? "element"}${name ? ` "${name.length > 40 ? name.slice(0, 40) + "…" : name}"` : ""}`;
    } else if (nodes.length === 0) {
      what = ownEdges.length === 1 ? "this connection" : `${ownEdges.length} connections`;
    } else {
      const parts = [`${nodes.length} element${nodes.length === 1 ? "" : "s"}`];
      if (ownEdges.length) parts.push(`${ownEdges.length} connection${ownEdges.length === 1 ? "" : "s"}`);
      what = parts.join(" and ");
    }
    const extra =
      attached > 0
        ? ` ${nodes.length === 1 ? "Its" : "Their"} ${attached} connection${attached === 1 ? "" : "s"} will be removed too.`
        : "";
    return confirm(`Delete ${what}?${extra}`, {
      title: "Delete from blueprint?",
      kind: "warning",
      okLabel: "Delete",
      cancelLabel: "Keep",
    });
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

  // ----- connection popover (click an edge or its label) -----
  // Sprint 86: label + line style + presenter step + delete (asks first).
  let edgePop = $state<{
    id: number;
    x: number;
    y: number;
    draft: string;
    confirmDelete: boolean;
  } | null>(null);
  let edgeLabelInput: HTMLInputElement | undefined = $state();
  let edgePopEl: HTMLDivElement | undefined = $state();
  let poppedEdge = $derived(
    edgePop ? (app.blueprintEdges.find((e) => e.id === edgePop!.id) ?? null) : null,
  );

  function openEdgePop(id: number, clientX: number, clientY: number) {
    if (presenting) return;
    const existing = app.blueprintEdges.find((e) => e.id === id);
    if (!existing) return;
    closeMenus();
    // Switching straight to another connection: keep the first one's label.
    if (edgePop && edgePop.id !== id) void commitEdgeLabel();
    edgePop = { id, x: clientX, y: clientY, draft: existing.label ?? "", confirmDelete: false };
    queueMicrotask(() => {
      edgeLabelInput?.focus();
      edgeLabelInput?.select();
    });
  }
  function onEdgeClick(args: { edge: Edge; event: MouseEvent | TouchEvent }) {
    const id = Number(args.edge.id);
    if (!Number.isFinite(id)) return;
    const ev = args.event as MouseEvent;
    openEdgePop(id, ev.clientX, ev.clientY);
  }
  // Stable (handed to every edge's data): a click on a label or step badge.
  function onEdgeLabelClick(edgeId: string, e: MouseEvent) {
    e.stopPropagation();
    openEdgePop(Number(edgeId), e.clientX, e.clientY);
  }
  async function commitEdgeLabel() {
    if (!edgePop) return;
    const { id, draft } = edgePop;
    const label = draft.trim();
    const existing = app.blueprintEdges.find((e) => e.id === id);
    if (!existing || (existing.label ?? "") === label) return;
    await app.updateBlueprintEdgeLabel(id, label || null);
  }
  async function closeEdgePop() {
    if (!edgePop) return;
    await commitEdgeLabel();
    edgePop = null;
  }
  function onEdgeLabelKey(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      void closeEdgePop();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      edgePop = null;
    }
  }
  async function deleteEditedEdge() {
    if (!edgePop) return;
    if (!edgePop.confirmDelete) {
      edgePop.confirmDelete = true;
      return;
    }
    const { id } = edgePop;
    edgePop = null;
    await app.removeBlueprintEdge(id);
  }
  function nextFreeStep(): number {
    return Math.max(0, ...app.blueprintEdges.map((e) => e.step ?? 0)) + 1;
  }
  function setStep(step: number | null) {
    if (!edgePop) return;
    void app.setBlueprintEdgeStep(edgePop.id, step);
  }
  function setStyle(style: BlueprintEdgeStyle | null) {
    if (!edgePop) return;
    void app.setBlueprintEdgeStyle(edgePop.id, style);
  }
  const EDGE_STYLES: { id: BlueprintEdgeStyle | null; label: string; path: string; dash?: string; start?: boolean; end?: boolean }[] = [
    { id: null, label: "Animated (dashes)", path: "M3 9h24", dash: "4 3" },
    { id: "solid", label: "Solid arrow", path: "M3 9h22", end: true },
    { id: "dotted", label: "Dotted arrow", path: "M3 9h22", dash: "1 3.5", end: true },
    { id: "both", label: "Two-way", path: "M6 9h18", start: true, end: true },
    { id: "plain", label: "Plain line, no arrow", path: "M3 9h24" },
  ];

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

  function revealNode(node: BlueprintNode | null, pan = true) {
    if (!node) return;
    justAddedId = node.id;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      justAddedId = null;
      flashTimer = null;
    }, 1600);
    // Let the store→flow sync run first, then pan. Keep the user's zoom.
    // (No pan for a double-click add: it lands where you're already looking.)
    if (!pan) return;
    const cx = node.x + (node.width ?? 240) / 2;
    const cy = node.y + (node.height ?? 60) / 2;
    queueMicrotask(() => {
      const zoom = flow.getViewport ? flow.getViewport().zoom : 1;
      void flow.setCenter?.(cx, cy, { zoom, duration: 450 });
    });
  }

  // ----- the Add menu (Sprint 86) -----
  // One "Add ▾" button in the toolbar, and the same menu at the cursor on a
  // double-click of empty canvas (`addAt` = that flow point; the new element
  // is centred on it).
  let addOpen = $state(false);
  let addAt = $state<{ left: number; top: number; flow: { x: number; y: number } } | null>(null);

  function closeMenus() {
    addOpen = false;
    addAt = null;
  }

  function onCanvasDblClick(e: MouseEvent) {
    if (presenting || exportMode || importOpen) return;
    const t = e.target as Element | null;
    if (!t || !t.closest(".svelte-flow")) return;
    // A frame's empty interior counts as canvas (you add things inside a
    // frame); its label / × / resize grips don't.
    const node = t.closest(".svelte-flow__node");
    const isFrameInterior =
      node?.classList.contains("svelte-flow__node-bpFrame") &&
      !t.closest(".bp-frame-grab, .bp-frame-label, .bp-frame-input, .bp-frame-remove, .bp-frame-resize-handle, .bp-frame-resize-line");
    if (
      (node && !isFrameInterior) ||
      t.closest(
        ".svelte-flow__edge, .svelte-flow__edge-label, .svelte-flow__controls, .svelte-flow__minimap, .svelte-flow__panel, .svelte-flow__nodesselection",
      )
    ) {
      return;
    }
    if (!svelteFlowEl) return;
    const r = svelteFlowEl.getBoundingClientRect();
    edgePop = null;
    iconPick = null;
    addOpen = false;
    addAt = {
      left: Math.max(8, Math.min(e.clientX - r.left + 10, r.width - 312)),
      top: Math.max(8, Math.min(e.clientY - r.top + 10, r.height - 470)),
      flow: screenToFlow(e.clientX, e.clientY),
    };
    // Keep the spot marker where the user clicked even if the menu was nudged.
    addSpot = { left: e.clientX - r.left, top: e.clientY - r.top };
  }
  let addSpot = $state<{ left: number; top: number } | null>(null);

  // Connection dots stay hidden until you hover or select an element; while a
  // connection is being dragged, every element shows its dots (Sprint 86).
  let connecting = $state(false);

  // Top-left for an element of size w×h: centred on the double-click point,
  // else the usual cascade near the viewport centre.
  function placeFor(at: { x: number; y: number } | null, w: number, h: number) {
    if (at) return { x: at.x - w / 2, y: at.y - h / 2 };
    return nextCascadePosition();
  }

  async function runAdd(action: AddAction) {
    const at = addAt?.flow ?? null;
    const pan = !at;
    closeMenus();
    addSpot = null;
    switch (action.kind) {
      case "card": {
        const p = placeFor(at, 240, 60);
        revealNode(await app.addBlueprintCard("New card", p.x, p.y), pan);
        return;
      }
      case "shape": {
        const def = shapeDef(action.shape);
        const p = placeFor(at, def.w, def.h);
        revealNode(
          await app.addBlueprintCardVariant({ title: def.name, x: p.x, y: p.y, shape: action.shape }),
          pan,
        );
        return;
      }
      case "icon": {
        const p = placeFor(at, 128, 100);
        const node = await app.addBlueprintCardVariant({ title: "", x: p.x, y: p.y, width: 128, icon: "" });
        revealNode(node, pan);
        // Placed empty: open the picker on it right away.
        if (node) setTimeout(() => openIconPickerFor(node.id), pan ? 500 : 60);
        return;
      }
      case "link": {
        const p = placeFor(at, 240, 90);
        revealNode(
          await app.addBlueprintCardVariant({
            title: action.title,
            x: p.x,
            y: p.y,
            width: 240,
            refKind: action.refKind,
            refId: action.refId,
          }),
          pan,
        );
        return;
      }
      case "checklist": {
        const p = placeFor(at, 240, 140);
        revealNode(
          await app.addBlueprintCardVariant({
            title: "Checklist",
            description: CHECKLIST_SEED,
            x: p.x,
            y: p.y,
          }),
          pan,
        );
        return;
      }
      case "frame": {
        const FRAME_W = 420;
        const FRAME_H = 300;
        let c = at;
        if (!c && svelteFlowEl) {
          const rect = svelteFlowEl.getBoundingClientRect();
          c = screenToFlow(rect.left + rect.width / 2, rect.top + rect.height / 2);
        }
        if (!c) return;
        revealNode(await app.addBlueprintFrame(c.x - FRAME_W / 2, c.y - FRAME_H / 2, FRAME_W, FRAME_H), pan);
        return;
      }
      default: {
        const p = placeFor(at, 200, 40);
        revealNode(await app.addBlueprintDecorative(action.kind, "", p.x, p.y), pan);
      }
    }
  }

  // ----- icon picker (for icon nodes) -----
  let iconPick = $state<{ nodeId: number; left: number; top: number } | null>(null);

  // Stable (handed to every icon node's data): position the picker under the tile.
  function openIconPicker(nodeId: number, anchor: DOMRect) {
    if (presenting) return;
    closeMenus();
    edgePop = null;
    const W = 360;
    const H = 470;
    iconPick = {
      nodeId,
      left: Math.max(8, Math.min(anchor.left + anchor.width / 2 - W / 2, window.innerWidth - W - 8)),
      top: anchor.bottom + 8 + H > window.innerHeight ? Math.max(8, anchor.top - H - 8) : anchor.bottom + 8,
    };
  }
  function openIconPickerFor(nodeId: number) {
    const tile = svelteFlowEl?.querySelector(`.svelte-flow__node[data-id="${nodeId}"] .bp-icon-tile`);
    if (tile) openIconPicker(nodeId, tile.getBoundingClientRect());
  }
  async function pickIcon(icon: string) {
    if (!iconPick) return;
    const { nodeId } = iconPick;
    iconPick = null;
    await app.setBlueprintCardIcon(nodeId, icon);
    // A new icon node has no name yet: go straight to typing it.
    const node = app.blueprintNodes.find((n) => n.id === nodeId);
    if (node && !node.title.trim()) {
      setTimeout(() => window.dispatchEvent(new CustomEvent("bp-icon-name", { detail: nodeId })), 30);
    }
  }

  // Close popovers on a press outside them.
  function onWindowPointerDown(e: PointerEvent) {
    const t = e.target as Element | null;
    if ((addOpen || addAt) && !t?.closest(".bp-add-host")) {
      closeMenus();
      addSpot = null;
    }
    if (iconPick && !t?.closest(".bp-ipick-host, .bp-icon-tile")) iconPick = null;
    if (edgePop && !t?.closest(".bp-epop, .bp-edge-label-row, .svelte-flow__edge")) void closeEdgePop();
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
    let usesArrow = false;
    for (const p of paths) {
      const d = p.getAttribute("d");
      if (!d) continue;
      const cs = getComputedStyle(p);
      if (cs.stroke && cs.stroke !== "none") stroke = cs.stroke;
      const width = cs.strokeWidth || "1";
      // Sprint 86: line styles. Dashed/dotted edges keep their dashes, solid
      // ones stay solid, and arrow heads are redrawn with a local marker.
      const dash =
        cs.strokeDasharray && cs.strokeDasharray !== "none"
          ? ` stroke-dasharray="${cs.strokeDasharray}"`
          : "";
      const cap = cs.strokeLinecap && cs.strokeLinecap !== "butt" ? ` stroke-linecap="${cs.strokeLinecap}"` : "";
      const end = p.getAttribute("marker-end") ? ' marker-end="url(#bpx-arrow)"' : "";
      const start = p.getAttribute("marker-start") ? ' marker-start="url(#bpx-arrow)"' : "";
      if (end || start) usesArrow = true;
      inner += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash}${cap}${end}${start}/>`;
    }
    if (!inner) return null;
    const defs = usesArrow
      ? `<defs><marker id="bpx-arrow" viewBox="-10 -10 20 20" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto-start-reverse" refX="0" refY="0"><polyline points="-5,-4 0,0 -5,4 -5,-4" fill="${stroke}" stroke="${stroke}" stroke-linejoin="round"/></marker></defs>`
      : "";
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outW * 2}" height="${outH * 2}" ` +
      `viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}">${defs}${inner}</svg>`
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

  // Presenter steps (Sprint 86): connections with a step number play in
  // order. 0 = overview (nothing dimmed); each step lights its connection(s)
  // and their two ends. Steps may repeat (they light up together).
  let playStep = $state(0);
  let steps = $derived(
    [...new Set(app.blueprintEdges.map((e) => e.step).filter((n): n is number => n !== null))].sort(
      (a, b) => a - b,
    ),
  );
  let playLabel = $derived(
    app.blueprintEdges
      .filter((e) => e.step === playStep && e.label)
      .map((e) => e.label)
      .join(" · "),
  );
  function stepBy(delta: number) {
    if (steps.length === 0) return;
    const i = steps.indexOf(playStep); // -1 at overview
    const next = i + delta;
    playStep = next < 0 ? 0 : next >= steps.length ? steps[steps.length - 1] : steps[next];
  }

  function togglePresenting() {
    presenting = !presenting;
    playStep = 0;
    if (presenting) {
      exportMode = false;
      closeMenus();
      edgePop = null;
      iconPick = null;
    }
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === "Escape" && importOpen) {
      importOpen = false;
      return;
    }
    if (e.key === "Escape" && (addOpen || addAt || iconPick || edgePop)) {
      closeMenus();
      addSpot = null;
      iconPick = null;
      edgePop = null;
      return;
    }
    if (presenting && steps.length > 0) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (!typing && (e.key === "ArrowRight" || e.key === " ")) {
        e.preventDefault();
        stepBy(1);
        return;
      }
      if (!typing && e.key === "ArrowLeft") {
        e.preventDefault();
        stepBy(-1);
        return;
      }
    }
    if (e.key === "Escape" && presenting) {
      if (playStep > 0) playStep = 0;
      else presenting = false;
    }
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
        const ek = `${s}\u0000${t}`;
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

<svelte:window onkeydown={onWindowKey} onpaste={onCanvasPaste} onpointerdown={onWindowPointerDown} />

<div
  bind:this={svelteFlowEl}
  class="relative h-full w-full bg-neutral-50 dark:bg-neutral-950"
  class:bp-canvas={true}
  class:bp-connecting={connecting}
  class:bp-presenting={presenting}
  class:bp-stepping={presenting && playStep > 0}
  style={presenting ? `background: ${stageBg};` : ""}
  role="application"
  aria-label="Blueprint canvas"
  onpointermove={(e) => (lastPointer = { x: e.clientX, y: e.clientY })}
  ondblclick={onCanvasDblClick}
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
          <strong>Double-click</strong> anywhere (or use <strong>Add</strong>,
          top-right) to place a card, a shape, an icon or a linked item, then
          drag from one element's edge to another to connect them.
        </p>
      </div>
    </div>
  {/if}

  <SvelteFlow
    bind:nodes={flowNodes}
    bind:edges={flowEdges}
    {nodeTypes}
    {edgeTypes}
    zoomOnDoubleClick={false}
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
    onconnectstart={() => (connecting = true)}
    onconnectend={() => (connecting = false)}
    onbeforedelete={onBeforeDelete}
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

  <!-- Top-right: one Add menu + Import (Sprint 86, option B of the mockup) -->
  {#if !exportMode && !presenting}
    <div class="absolute right-4 top-4 z-20 flex items-start gap-2">
      <div class="bp-add-host relative">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-sky-300/70 bg-sky-50/90 px-2.5 py-1.5 text-xs font-semibold text-sky-800 shadow-sm backdrop-blur hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/70 dark:text-sky-200 dark:hover:bg-sky-900"
          class:ring-2={addOpen}
          class:ring-sky-400={addOpen}
          aria-haspopup="menu"
          aria-expanded={addOpen}
          onclick={() => {
            addAt = null;
            addSpot = null;
            addOpen = !addOpen;
          }}
          title="Add a card, shape, icon, linked item, checklist or layout element (or double-click the canvas)"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
            <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/>
          </svg>
          Add
          <span class="text-[9px] opacity-60">▾</span>
        </button>
        {#if addOpen}
          <div class="absolute right-0 top-[calc(100%+6px)] z-30">
            <BlueprintAddMenu onPick={runAdd} />
          </div>
        {/if}
      </div>
      <span class="h-7 w-px self-center bg-neutral-200/80 dark:bg-neutral-700/80"></span>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-emerald-300/70 bg-emerald-50/90 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm backdrop-blur hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/70 dark:text-emerald-200 dark:hover:bg-emerald-900"
        onclick={() => {
          closeMenus();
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

  <!-- Double-click menu: the same Add menu at the cursor; a dot marks the spot. -->
  {#if addAt}
    {#if addSpot}
      <span class="bp-add-spot" style="left: {addSpot.left}px; top: {addSpot.top}px;"></span>
    {/if}
    <div class="bp-add-host absolute z-40" style="left: {addAt.left}px; top: {addAt.top}px;">
      <BlueprintAddMenu onPick={runAdd} />
    </div>
  {/if}

  <!-- Icon picker for an icon node -->
  {#if iconPick}
    <div class="bp-ipick-host fixed z-50" style="left: {iconPick.left}px; top: {iconPick.top}px;">
      <BlueprintIconPicker onPick={pickIcon} />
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
        {steps.length > 0
          ? "Presenter view — → / Space plays the steps, ← goes back"
          : "Presenter view — hover a box to spotlight it"}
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

  <!-- Presenter step player (Sprint 86) -->
  {#if presenting && steps.length > 0}
    <div class="bp-player absolute bottom-6 left-1/2 z-40 -translate-x-1/2">
      <button type="button" onclick={() => stepBy(-1)} disabled={playStep === 0} aria-label="Previous step">◀</button>
      <span class="bp-player-lbl">
        {#if playStep === 0}
          Overview <em>{steps.length} step{steps.length === 1 ? "" : "s"}</em>
        {:else}
          Step {steps.indexOf(playStep) + 1} of {steps.length}{#if playLabel}<em>{playLabel}</em>{/if}
        {/if}
      </span>
      <button
        type="button"
        onclick={() => stepBy(1)}
        disabled={playStep === steps[steps.length - 1]}
        aria-label="Next step">▶</button
      >
      {#if playStep > 0}
        <button type="button" class="bp-player-x" onclick={() => (playStep = 0)} title="Back to the overview">✕</button>
      {/if}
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

  <!-- Connection popover: label · style · step · delete (Sprint 86) -->
  {#if edgePop && poppedEdge}
    <div
      bind:this={edgePopEl}
      class="bp-epop fixed z-50"
      style="left: {Math.max(8, Math.min(edgePop.x - 150, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 308))}px; top: {Math.max(8, Math.min(edgePop.y + 14, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260))}px;"
      role="dialog"
      aria-label="Connection"
    >
      <label class="bp-epop-row">
        <span class="bp-epop-k">Label</span>
        <input
          bind:this={edgeLabelInput}
          bind:value={edgePop.draft}
          onblur={() => void commitEdgeLabel()}
          onkeydown={onEdgeLabelKey}
          placeholder="e.g. calls, writes, on error"
        />
      </label>
      <div class="bp-epop-row">
        <span class="bp-epop-k">Style</span>
        <div class="bp-epop-seg" role="group" aria-label="Line style">
          {#each EDGE_STYLES as st (st.id ?? "animated")}
            <button
              type="button"
              aria-pressed={(poppedEdge.style ?? null) === st.id}
              title={st.label}
              aria-label={st.label}
              onclick={() => setStyle(st.id)}
            >
              <svg viewBox="0 0 30 18" aria-hidden="true">
                <path d={st.path} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-dasharray={st.dash ?? "none"} />
                {#if st.end}<path d="M22 5l5 4-5 4z" fill="currentColor" />{/if}
                {#if st.start}<path d="M8 5l-5 4 5 4z" fill="currentColor" />{/if}
              </svg>
            </button>
          {/each}
        </div>
      </div>
      <div class="bp-epop-row">
        <span class="bp-epop-k">Step</span>
        <div class="bp-epop-step">
          <button
            type="button"
            aria-label="Lower step"
            disabled={!poppedEdge.step || poppedEdge.step <= 1}
            onclick={() => setStep((poppedEdge?.step ?? 2) - 1)}>−</button
          >
          <span class="bp-epop-num">{poppedEdge.step ?? "–"}</span>
          <button
            type="button"
            aria-label="Raise step"
            onclick={() => setStep(poppedEdge?.step ? poppedEdge.step + 1 : nextFreeStep())}>+</button
          >
          {#if !poppedEdge.step}
            <button type="button" class="bp-epop-link" onclick={() => setStep(nextFreeStep())}>
              Next free ({nextFreeStep()})
            </button>
          {:else}
            <button type="button" class="bp-epop-link" onclick={() => setStep(null)}>Remove</button>
          {/if}
        </div>
      </div>
      <div class="bp-epop-foot">
        <span class="bp-epop-hint">Steps play in order in Presenter (▶ bottom-left)</span>
        <button
          type="button"
          class="bp-epop-del"
          class:confirm={edgePop.confirmDelete}
          onmousedown={(e) => e.preventDefault()}
          onclick={deleteEditedEdge}
        >
          {edgePop.confirmDelete ? "Yes, delete" : "Delete…"}
        </button>
        {#if edgePop.confirmDelete}
          <button type="button" class="bp-epop-keep" onclick={() => edgePop && (edgePop.confirmDelete = false)}>
            Keep
          </button>
        {/if}
      </div>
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
  :global(.svelte-flow .svelte-flow__node.svelte-flow__node-bpFrame) {
    pointer-events: none;
  }
  :global(.svelte-flow__node-bpFrame .bp-frame-grab),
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
  :global(.bp-presenting:not(.bp-stepping):has(.svelte-flow__node:hover) .svelte-flow__node) {
    opacity: 0.22;
    filter: saturate(0.8);
  }
  :global(.bp-presenting:not(.bp-stepping) .svelte-flow__node:hover) {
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

  /* ----- Sprint 86: connection dots only when they're useful -----
     Hidden by default (diagrams without connections stay clean), shown on
     hover / selection, and on every element while dragging a connection.
     Hidden dots still anchor existing connections and still accept a drop. */
  :global(.bp-canvas .svelte-flow__node .svelte-flow__handle) {
    opacity: 0;
    transition: opacity 120ms ease;
  }
  :global(.bp-canvas .svelte-flow__node:hover .svelte-flow__handle),
  :global(.bp-canvas .svelte-flow__node.selected .svelte-flow__handle),
  :global(.bp-canvas.bp-connecting .svelte-flow__node .svelte-flow__handle) {
    opacity: 1;
  }
  :global(.bp-presenting .svelte-flow__node .svelte-flow__handle) {
    opacity: 0 !important;
  }

  /* ----- Sprint 86: connection labels, step badges, step playback ----- */
  /* Our edge label host carries the step badge + label chip itself, so the
     generic chip styling above must not box it. */
  :global(.svelte-flow__edge-label.bp-edge-label-host) {
    padding: 0;
    box-shadow: none !important;
    background: transparent;
    overflow: visible;
    max-width: none;
  }
  :global(.bp-edge-label-row) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }
  :global(.bp-edge-chip) {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 2px 8px;
    border-radius: 9999px;
    font-size: 10px;
    font-weight: 600;
    background: #fff;
    color: rgb(38, 38, 38);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.08);
  }
  :global(.svelte-flow.dark .bp-edge-chip) {
    background: rgb(30, 30, 30);
    color: rgb(229, 229, 229);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
  }
  :global(.bp-step-badge) {
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    box-sizing: border-box;
    display: inline-grid;
    place-items: center;
    border-radius: 9999px;
    font-size: 11px;
    font-weight: 800;
    color: #fff;
    background: var(--accent, #2563eb);
    box-shadow: 0 0 0 2px #fff;
  }
  :global(.svelte-flow.dark .bp-step-badge) {
    box-shadow: 0 0 0 2px rgb(10, 10, 10);
  }
  :global(.bp-presenting .svelte-flow__node.bp-step-dim) {
    opacity: 0.16;
    filter: saturate(0.6);
  }
  :global(.bp-presenting .svelte-flow__node.bp-step-hot) {
    filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.28));
  }
  :global(.bp-presenting .svelte-flow__edge) {
    transition: opacity 180ms ease;
  }
  :global(.bp-presenting .svelte-flow__edge.bp-step-dim) {
    opacity: 0.12;
  }
  :global(.bp-presenting .svelte-flow__edge.bp-step-hot .svelte-flow__edge-path) {
    stroke: var(--accent, #2563eb);
    stroke-width: 2.5;
  }
  :global(.bp-edge-label-row) {
    transition: opacity 180ms ease;
  }
  :global(.bp-edge-label-row.bp-label-dim) {
    opacity: 0.12;
  }
  :global(.bp-edge-label-row.bp-label-hot .bp-step-badge) {
    transform: scale(1.15);
  }

  /* Where a double-click will drop the new element. */
  .bp-add-spot {
    position: absolute;
    z-index: 39;
    width: 12px;
    height: 12px;
    margin: -6px 0 0 -6px;
    border-radius: 50%;
    background: var(--accent, #2563eb);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent, #2563eb) 22%, transparent);
    pointer-events: none;
  }

  /* Connection popover */
  .bp-epop {
    width: 300px;
    box-sizing: border-box;
    display: grid;
    gap: 10px;
    padding: 12px;
    border-radius: 12px;
    background: #fff;
    color: rgb(23, 23, 23);
    border: 1px solid rgba(0, 0, 0, 0.1);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
    font-size: 12px;
  }
  :global(html.dark) .bp-epop {
    background: rgb(28, 28, 31);
    color: rgb(229, 229, 229);
    border-color: rgba(255, 255, 255, 0.1);
  }
  .bp-epop-row {
    display: grid;
    grid-template-columns: 44px 1fr;
    align-items: center;
    gap: 8px;
  }
  .bp-epop-k {
    font-size: 11px;
    font-weight: 600;
    color: rgb(120, 124, 132);
  }
  .bp-epop input {
    width: 100%;
    box-sizing: border-box;
    border-radius: 7px;
    border: 1px solid rgba(0, 0, 0, 0.14);
    padding: 5px 8px;
    font: inherit;
    background: transparent;
    color: inherit;
    outline: none;
  }
  .bp-epop input:focus {
    border-color: var(--accent, #2563eb);
  }
  :global(html.dark) .bp-epop input {
    border-color: rgba(255, 255, 255, 0.16);
  }
  .bp-epop-seg {
    display: flex;
    border: 1px solid rgba(0, 0, 0, 0.12);
    border-radius: 8px;
    overflow: hidden;
  }
  :global(html.dark) .bp-epop-seg {
    border-color: rgba(255, 255, 255, 0.14);
  }
  .bp-epop-seg button {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 4px 0;
    border: 0;
    background: none;
    cursor: pointer;
    color: rgb(120, 124, 132);
  }
  .bp-epop-seg button + button {
    border-left: 1px solid rgba(0, 0, 0, 0.08);
  }
  .bp-epop-seg button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--accent, #2563eb) 14%, transparent);
    color: var(--accent, #2563eb);
  }
  .bp-epop-seg svg {
    width: 30px;
    height: 18px;
  }
  .bp-epop-step {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .bp-epop-step > button:not(.bp-epop-link) {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    border: 1px solid rgba(0, 0, 0, 0.14);
    background: none;
    cursor: pointer;
    color: inherit;
    font-size: 14px;
    line-height: 1;
  }
  .bp-epop-step > button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  :global(html.dark) .bp-epop-step > button:not(.bp-epop-link) {
    border-color: rgba(255, 255, 255, 0.16);
  }
  .bp-epop-num {
    min-width: 20px;
    text-align: center;
    font-weight: 800;
    font-size: 13px;
  }
  .bp-epop-link {
    margin-left: auto;
    border: 0;
    background: none;
    cursor: pointer;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--accent, #2563eb);
  }
  .bp-epop-foot {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
  }
  :global(html.dark) .bp-epop-foot {
    border-top-color: rgba(255, 255, 255, 0.08);
  }
  .bp-epop-hint {
    flex: 1;
    font-size: 10.5px;
    color: rgb(140, 144, 152);
  }
  .bp-epop-del,
  .bp-epop-keep {
    border-radius: 7px;
    padding: 4px 9px;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .bp-epop-del {
    border: 1px solid rgba(220, 38, 38, 0.35);
    background: none;
    color: rgb(220, 38, 38);
  }
  .bp-epop-del.confirm {
    background: rgb(220, 38, 38);
    color: #fff;
  }
  .bp-epop-keep {
    border: 1px solid rgba(0, 0, 0, 0.14);
    background: none;
    color: inherit;
  }

  /* Presenter step player */
  .bp-player {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 5px;
    border-radius: 9999px;
    background: rgba(23, 23, 23, 0.88);
    color: #fff;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
    backdrop-filter: blur(8px);
  }
  .bp-player button {
    width: 30px;
    height: 30px;
    border-radius: 9999px;
    border: 0;
    background: rgba(255, 255, 255, 0.12);
    color: inherit;
    cursor: pointer;
    font-size: 11px;
  }
  .bp-player button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .bp-player .bp-player-x {
    background: none;
    opacity: 0.7;
  }
  .bp-player-lbl {
    padding: 0 12px;
    font-size: 12.5px;
    font-weight: 700;
    white-space: nowrap;
  }
  .bp-player-lbl em {
    font-style: normal;
    font-weight: 500;
    opacity: 0.65;
    margin-left: 8px;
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
