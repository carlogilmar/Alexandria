<script lang="ts">
  // The ```diagram block's node editor (Sprint 85). A small, self-contained
  // copy of the Blueprint canvas — cards, text, frames and labelled edges —
  // that keeps its own state and hands the whole diagram back through
  // `onChange` after every gesture (drag end, connect, delete, edit, resize).
  // It deliberately does NOT share code with BlueprintEditor (the flagship);
  // it only reuses the node components, through their data callbacks.
  import { untrack } from "svelte";
  import {
    Background,
    ConnectionMode,
    Controls,
    SelectionMode,
    SvelteFlow,
    useSvelteFlow,
    type Connection,
    type Edge,
    type Node,
    type NodeTypes,
  } from "@xyflow/svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import BlueprintCardNode from "$lib/components/BlueprintCardNode.svelte";
  import BlueprintFrameNode from "$lib/components/BlueprintFrameNode.svelte";
  import MapTextNode from "$lib/components/MapTextNode.svelte";
  import {
    DIAGRAM_MAX_HEIGHT,
    DIAGRAM_MIN_HEIGHT,
    type DiagramData,
    type DiagramKind,
    type DiagramNode,
    type Side,
  } from "$lib/diagram";

  let {
    title,
    initial,
    expanded = $bindable(false),
    onChange,
    onDone,
  }: {
    title: string;
    initial: DiagramData;
    expanded?: boolean;
    onChange: (d: DiagramData) => void;
    onDone: () => void;
  } = $props();

  const flow = useSvelteFlow();

  const nodeTypes: NodeTypes = {
    bpCard: BlueprintCardNode as unknown as NodeTypes[string],
    bpFrame: BlueprintFrameNode as unknown as NodeTypes[string],
    textNote: MapTextNode as unknown as NodeTypes[string],
  };
  const KIND_OF: Record<string, DiagramKind> = { bpCard: "card", bpFrame: "frame", textNote: "text" };
  const EDGE_STYLE = "stroke-dasharray: 6 4;";

  // ---- node callbacks (stable, so node data identity stays meaningful) ----
  function patch(id: number, fn: (n: Node) => Node) {
    const key = String(id);
    flowNodes = flowNodes.map((n) => (n.id === key ? fn(n) : n));
    save();
  }
  const onCardUpdate = (id: number, t: string | null, d: string | null) =>
    patch(id, (n) => ({
      ...n,
      data: { ...n.data, ...(t != null ? { title: t } : {}), ...(d != null ? { description: d } : {}) },
    }));
  const onCardColor = (id: number, color: string | null) =>
    patch(id, (n) => ({ ...n, data: { ...n.data, color } }));
  const onResize = (id: number, width: number, height: number) =>
    patch(id, (n) => ({ ...n, width, height }));
  const onContent = (id: number, content: string) =>
    patch(id, (n) => ({ ...n, data: { ...n.data, content } }));

  function toFlowNode(n: DiagramNode): Node {
    const position = { x: n.x, y: n.y };
    if (n.kind === "frame") {
      return {
        id: String(n.id), type: "bpFrame", zIndex: 0, position,
        width: n.w ?? 420, height: n.h ?? 300,
        data: { nodeId: n.id, content: n.text ?? "", color: null, onCommitContent: onContent, onResizeEnd: onResize },
      };
    }
    if (n.kind === "text") {
      return {
        id: String(n.id), type: "textNote", zIndex: 1, position,
        width: n.w ?? 220, height: n.h ?? 90,
        data: { mapNodeId: n.id, content: n.text ?? "", onCommitContent: onContent, onResizeEnd: onResize },
      };
    }
    return {
      id: String(n.id), type: "bpCard", zIndex: 1, position,
      width: n.w ?? 240, height: n.h,
      data: {
        nodeId: n.id, title: n.title ?? "", description: n.desc ?? "", color: n.color ?? null, imageUrl: null,
        onUpdate: onCardUpdate, onResize, onColor: onCardColor,
      },
    };
  }

  let flowNodes = $state.raw<Node[]>(untrack(() => initial.nodes.map(toFlowNode)));
  let flowEdges = $state.raw<Edge[]>(
    untrack(() =>
      initial.edges.map((e) => ({
        id: `e${e.from}-${e.to}`,
        source: String(e.from),
        target: String(e.to),
        sourceHandle: e.fh,
        targetHandle: e.th,
        label: e.label,
        animated: true,
        style: EDGE_STYLE,
      })),
    ),
  );
  let height = $state(untrack(() => initial.height));

  // ---- write-back ----
  function snapshot(): DiagramData {
    const nodes: DiagramNode[] = flowNodes.map((n) => {
      const kind = KIND_OF[n.type ?? ""] ?? "card";
      const d = n.data as Record<string, unknown>;
      const out: DiagramNode = { id: Number(n.id), kind, x: n.position.x, y: n.position.y };
      if (n.width != null) out.w = n.width;
      if (n.height != null) out.h = n.height;
      if (kind === "card") {
        out.title = String(d.title ?? "");
        out.desc = String(d.description ?? "");
        out.color = (d.color as string | null) ?? null;
      } else {
        out.text = String(d.content ?? "");
      }
      return out;
    });
    const edges = flowEdges.map((e) => ({
      from: Number(e.source),
      to: Number(e.target),
      fh: (e.sourceHandle ?? undefined) as Side | undefined,
      th: (e.targetHandle ?? undefined) as Side | undefined,
      label: typeof e.label === "string" && e.label.trim() ? e.label.trim() : undefined,
    }));
    return { height, nodes, edges };
  }
  // Coalesce bursts (a multi-node delete fires once per element).
  let saveQueued = false;
  function save() {
    if (saveQueued) return;
    saveQueued = true;
    queueMicrotask(() => {
      saveQueued = false;
      onChange(snapshot());
    });
  }

  // ---- canvas events ----
  function onBeforeConnect(c: Connection): Edge | null {
    if (c.source === c.target) return null;
    const kinds = new Map(flowNodes.map((n) => [n.id, n.type]));
    if (kinds.get(c.source) !== "bpCard" || kinds.get(c.target) !== "bpCard") return null;
    if (flowEdges.some((e) => e.source === c.source && e.target === c.target)) return null;
    return {
      id: `e${c.source}-${c.target}`,
      source: c.source,
      target: c.target,
      sourceHandle: c.sourceHandle ?? undefined,
      targetHandle: c.targetHandle ?? undefined,
      animated: true,
      style: EDGE_STYLE,
    };
  }

  // ---- edge labels (click an edge) ----
  let edgeEdit = $state<{ id: string; x: number; y: number; draft: string } | null>(null);
  let edgeInput = $state<HTMLInputElement>();
  function onEdgeClick({ edge, event }: { edge: Edge; event: MouseEvent | TouchEvent }) {
    const ev = event as MouseEvent;
    const r = root!.getBoundingClientRect();
    edgeEdit = {
      id: edge.id,
      x: ev.clientX - r.left,
      y: ev.clientY - r.top,
      draft: typeof edge.label === "string" ? edge.label : "",
    };
    queueMicrotask(() => {
      edgeInput?.focus();
      edgeInput?.select();
    });
  }
  function commitEdge() {
    const ed = edgeEdit;
    if (!ed) return;
    edgeEdit = null;
    const label = ed.draft.trim() || undefined;
    flowEdges = flowEdges.map((e) => (e.id === ed.id ? { ...e, label } : e));
    save();
  }
  function deleteEdge() {
    const ed = edgeEdit;
    if (!ed) return;
    edgeEdit = null;
    flowEdges = flowEdges.filter((e) => e.id !== ed.id);
    save();
  }

  // ---- adding nodes (at the centre of what's on screen) ----
  let canvasEl = $state<HTMLDivElement>();
  function add(kind: DiagramKind) {
    const r = canvasEl!.getBoundingClientRect();
    const c = flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const id = flowNodes.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0) + 1;
    const size = kind === "frame" ? [420, 300] : kind === "text" ? [220, 90] : [240, 80];
    const jitter = (flowNodes.length % 5) * 16;
    const node: DiagramNode = {
      id,
      kind,
      x: Math.round(c.x - size[0] / 2 + jitter),
      y: Math.round(c.y - size[1] / 2 + jitter),
      ...(kind === "card" ? { title: "New card", desc: "", color: null } : { text: kind === "frame" ? "Group" : "" }),
    };
    flowNodes = [...flowNodes, toFlowNode(node)];
    save();
  }

  // ---- height grip (inline mode) ----
  let grip: { y: number; h: number } | null = null;
  function gripDown(e: PointerEvent) {
    grip = { y: e.clientY, h: height };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function gripMove(e: PointerEvent) {
    if (!grip) return;
    height = Math.round(Math.min(DIAGRAM_MAX_HEIGHT, Math.max(DIAGRAM_MIN_HEIGHT, grip.h + e.clientY - grip.y)));
  }
  function gripUp() {
    if (!grip) return;
    const changed = grip.h !== height;
    grip = null;
    if (changed) save();
  }

  // ---- leaving: Done, Esc, or a click outside ----
  let root = $state<HTMLDivElement>();

  // While expanded, lift the scrim + editor to <body>: inside the note's scroll
  // column they sat under the app toolbar (its stacking context wins). The
  // nodes move back to their placeholder when the editor returns to the note.
  function lift(node: HTMLElement, active: boolean) {
    const home = document.createComment("diagram");
    node.before(home);
    const apply = (on: boolean) => {
      if (on) document.body.appendChild(node);
      else home.after(node);
    };
    apply(active);
    return {
      update: apply,
      destroy() {
        node.remove();
        home.remove();
      },
    };
  }
  function onWindowKey(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    e.preventDefault();
    e.stopPropagation();
    if (expanded) expanded = false;
    else onDone();
  }
  function onWindowDown(e: PointerEvent) {
    if (expanded) return; // full screen: only Done / Esc leave
    const t = e.target as globalThis.Node | null;
    if (t && root?.contains(t)) return;
    onDone();
  }

  let colorMode = $derived<"light" | "dark">(theme.resolved === "dark" ? "dark" : "light");
</script>

<svelte:window onkeydowncapture={onWindowKey} onpointerdowncapture={onWindowDown} />

<div class="dg-layer" class:dg-layer-full={expanded} use:lift={expanded}>
{#if expanded}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dg-scrim" onclick={() => (expanded = false)}></div>
{/if}
<div bind:this={root} class="dg-root" class:dg-full={expanded} style:--dg-h="{height}px">
  <div class="dg-bar">
    <span class="dg-title">{title || "Diagram"}</span>
    <span class="dg-hint">Drag from a card's edge to connect · click a line to label it</span>
    <div class="dg-tools">
      <button type="button" onclick={() => add("card")} title="Add a card">＋ Card</button>
      <button type="button" onclick={() => add("text")} title="Add a text note">＋ Text</button>
      <button type="button" onclick={() => add("frame")} title="Add a frame to group cards">＋ Frame</button>
      <span class="dg-sep"></span>
      <button
        type="button"
        class="dg-icon"
        onclick={() => (expanded = !expanded)}
        title={expanded ? "Back into the note" : "Full screen"}
        aria-label={expanded ? "Exit full screen" : "Full screen"}
      >
        {#if expanded}
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l-5 5m0 0V4m0 4h4M3 17l5-5m0 0v4m0-4H4" /></svg>
        {:else}
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6" /></svg>
        {/if}
      </button>
      <button type="button" class="dg-done btn-accent" onclick={onDone}>Done</button>
    </div>
  </div>

  <div class="dg-canvas" bind:this={canvasEl}>
    <SvelteFlow
      bind:nodes={flowNodes}
      bind:edges={flowEdges}
      {nodeTypes}
      fitView
      fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
      minZoom={0.2}
      maxZoom={1.6}
      {colorMode}
      connectionMode={ConnectionMode.Loose}
      selectionMode={SelectionMode.Partial}
      zoomOnScroll={expanded}
      panOnScroll={false}
      preventScrolling={expanded}
      zoomActivationKey="Meta"
      onbeforeconnect={onBeforeConnect}
      onconnect={save}
      onnodedragstop={save}
      ondelete={save}
      onedgeclick={onEdgeClick}
      deleteKey={["Backspace", "Delete"]}
      proOptions={{ hideAttribution: true }}
    >
      <Background />
      <Controls showLock={false} />
    </SvelteFlow>
    {#if flowNodes.length === 0}
      <div class="dg-empty">Add a <strong>Card</strong> to start. Plain scroll moves the note; ⌘ + scroll or pinch zooms.</div>
    {/if}
  </div>

  {#if !expanded}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="dg-grip" title="Drag to change the height" onpointerdown={gripDown} onpointermove={gripMove} onpointerup={gripUp}></div>
  {/if}

  {#if edgeEdit}
    <div class="dg-edge" style:left="{edgeEdit.x - 92}px" style:top="{edgeEdit.y - 16}px">
      <input
        bind:this={edgeInput}
        bind:value={edgeEdit.draft}
        placeholder="Label…"
        onblur={commitEdge}
        onkeydown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); commitEdge(); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); edgeEdit = null; }
        }}
      />
      <button type="button" title="Delete this connection" aria-label="Delete this connection" onmousedown={(e) => e.preventDefault()} onclick={deleteEdge}>
        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg>
      </button>
    </div>
  {/if}
</div>

</div>
<style>
  .dg-root {
    position: relative; display: flex; flex-direction: column; box-sizing: border-box;
    height: calc(var(--dg-h) + 42px); border-radius: 12px; overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--accent, #2563eb) 55%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #2563eb) 14%, transparent), 0 12px 32px rgb(0 0 0 / 0.12);
    background: #fff; color: #18181b; font-size: 13px;
  }
  :global(html.dark) .dg-root { background: #141416; color: #f4f4f5; }
  /* Expanded: a centred window, sized for small diagrams (big ones belong in
     Blueprints), above everything including the app toolbar. */
  .dg-layer-full { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; }
  .dg-scrim { position: absolute; inset: 0; background: rgb(0 0 0 / 0.45); }
  .dg-full {
    width: min(1100px, calc(100vw - 48px));
    height: min(720px, calc(100vh - 48px));
  }
  .dg-bar {
    display: flex; align-items: center; gap: 10px; height: 40px; box-sizing: border-box; flex-shrink: 0; padding: 0 8px 0 12px;
    border-bottom: 1px solid #ececee;
  }
  :global(html.dark) .dg-bar { border-color: #26262a; }
  .dg-title { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dg-hint { color: #a1a1aa; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .dg-tools { margin-left: auto; display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
  .dg-tools button {
    height: 28px; padding: 0 9px; border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer;
    color: #3f3f46; background: transparent; border: 1px solid #e4e4e7;
  }
  .dg-tools button:hover { color: var(--accent, #2563eb); border-color: color-mix(in srgb, var(--accent, #2563eb) 45%, transparent); }
  :global(html.dark) .dg-tools button { color: #d4d4d8; border-color: #3a3a40; }
  .dg-tools .dg-icon { display: grid; place-items: center; width: 28px; padding: 0; }
  .dg-tools .dg-icon svg { width: 14px; height: 14px; }
  .dg-tools .dg-done { border: none; color: #fff; padding: 0 12px; }
  .dg-tools .dg-done:hover { color: #fff; }
  .dg-sep { width: 1px; height: 18px; margin: 0 4px; background: #e4e4e7; }
  :global(html.dark) .dg-sep { background: #3a3a40; }
  .dg-canvas { position: relative; flex: 1; min-height: 0; }
  .dg-empty {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); max-width: 320px; text-align: center;
    color: #a1a1aa; font-size: 12.5px; pointer-events: none;
  }
  .dg-grip {
    position: absolute; left: 50%; bottom: 3px; width: 44px; height: 6px; margin-left: -22px; border-radius: 99px;
    background: #d4d4d8; cursor: ns-resize; z-index: 5;
  }
  .dg-grip:hover { background: var(--accent, #2563eb); }
  .dg-edge { position: absolute; z-index: 10; display: flex; gap: 4px; }
  .dg-edge input {
    width: 160px; height: 28px; padding: 0 8px; border-radius: 7px; font-size: 12px; outline: none;
    background: #fff; color: inherit; border: 1px solid color-mix(in srgb, var(--accent, #2563eb) 55%, transparent);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.15);
  }
  :global(html.dark) .dg-edge input { background: #1c1c1f; }
  .dg-edge button {
    display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; cursor: pointer;
    color: #ef4444; background: #fff; border: 1px solid #fecaca;
  }
  :global(html.dark) .dg-edge button { background: #1c1c1f; border-color: #7f1d1d; }
  .dg-edge button svg { width: 14px; height: 14px; }
  .dg-root :global(.svelte-flow__edge-label) {
    width: max-content; max-width: 240px; white-space: nowrap; padding: 2px 7px; border-radius: 6px; font-size: 11px;
  }
</style>
