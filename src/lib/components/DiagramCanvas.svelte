<script lang="ts">
  // The ```diagram block's node editor (Sprint 85). A small, self-contained
  // canvas — cards, text and headers with labelled connections — that keeps
  // its own state and hands the whole diagram back through `onChange` after
  // every gesture. It does NOT share code with BlueprintEditor (the flagship).
  //
  // Connecting: click a card's dot, then click another card (or drag from a
  // dot, as in Blueprints). xyflow's own click-to-connect is turned off — a
  // plain click on a dot silently armed it, which made later drags fail.
  // Colour, label and delete live in a selection toolbar; delete asks first.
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
  import { CARD_COLORS, cardAccent } from "$lib/cardColors";
  import DiagramNode from "$lib/components/DiagramNode.svelte";
  import {
    CARD_W,
    DIAGRAM_MAX_HEIGHT,
    DIAGRAM_MIN_HEIGHT,
    type DiagramData,
    type DiagramKind,
    type DiagramNode as DNode,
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

  const TYPE_OF: Record<DiagramKind, string> = { card: "dgCard", text: "dgText", header: "dgHeader" };
  const KIND_OF: Record<string, DiagramKind> = { dgCard: "card", dgText: "text", dgHeader: "header" };
  const nodeTypes: NodeTypes = {
    dgCard: DiagramNode as unknown as NodeTypes[string],
    dgText: DiagramNode as unknown as NodeTypes[string],
    dgHeader: DiagramNode as unknown as NodeTypes[string],
  };
  const EDGE_STYLE = "stroke-dasharray: 6 4;";

  // ---- nodes ----
  function onEdit(id: number, patch: { title?: string; desc?: string; text?: string }) {
    const key = String(id);
    flowNodes = flowNodes.map((n) => (n.id === key ? { ...n, data: { ...n.data, ...patch, fresh: false } } : n));
    save();
  }
  function toFlowNode(n: DNode, fresh = false): Node {
    return {
      id: String(n.id),
      type: TYPE_OF[n.kind],
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.kind === "card" ? (n.w ?? CARD_W) : undefined,
      data: {
        kind: n.kind,
        nodeId: n.id,
        title: n.title ?? "",
        desc: n.desc ?? "",
        color: n.color ?? null,
        text: n.text ?? "",
        fresh,
        onEdit,
      },
    };
  }
  function toFlowEdge(e: { from: number; to: number; fh?: Side; th?: Side; label?: string }): Edge {
    return {
      id: `e${e.from}-${e.to}`,
      source: String(e.from),
      target: String(e.to),
      sourceHandle: e.fh,
      targetHandle: e.th,
      label: e.label,
      animated: true,
      style: EDGE_STYLE,
    };
  }

  let flowNodes = $state.raw<Node[]>(untrack(() => initial.nodes.map((n) => toFlowNode(n))));
  let flowEdges = $state.raw<Edge[]>(untrack(() => initial.edges.map(toFlowEdge)));
  let height = $state(untrack(() => initial.height));

  // ---- write-back ----
  function snapshot(): DiagramData {
    const nodes: DNode[] = flowNodes.map((n) => {
      const kind = KIND_OF[n.type ?? ""] ?? "card";
      const d = n.data as Record<string, unknown>;
      const out: DNode = { id: Number(n.id), kind, x: n.position.x, y: n.position.y };
      if (kind === "card") {
        if (n.width != null) out.w = n.width;
        out.title = String(d.title ?? "");
        out.desc = String(d.desc ?? "");
        out.color = (d.color as string | null) ?? null;
      } else {
        out.text = String(d.text ?? "");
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
  let saveQueued = false;
  function save() {
    if (saveQueued) return;
    saveQueued = true;
    queueMicrotask(() => {
      saveQueued = false;
      onChange(snapshot());
    });
  }

  // ---- connections ----
  function isCard(id: string) {
    return flowNodes.find((n) => n.id === id)?.type === "dgCard";
  }
  function canConnect(a: string, b: string) {
    return a !== b && isCard(a) && isCard(b) && !flowEdges.some((e) => e.source === a && e.target === b);
  }
  // Drag from a dot (xyflow adds the edge we return).
  function onBeforeConnect(c: Connection): Edge | null {
    if (!canConnect(c.source, c.target)) return null;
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
  // The side of `id` that faces `other` — for click-to-connect targets.
  function facingSide(id: string, other: string): Side {
    const a = flow.getInternalNode(id);
    const b = flow.getInternalNode(other);
    if (!a || !b) return "l";
    const ca = { x: a.internals.positionAbsolute.x + (a.measured.width ?? 0) / 2, y: a.internals.positionAbsolute.y + (a.measured.height ?? 0) / 2 };
    const cb = { x: b.internals.positionAbsolute.x + (b.measured.width ?? 0) / 2, y: b.internals.positionAbsolute.y + (b.measured.height ?? 0) / 2 };
    const dx = cb.x - ca.x;
    const dy = cb.y - ca.y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "r" : "l";
    return dy >= 0 ? "b" : "t";
  }

  // Click-to-connect: click a dot (no drag) to arm it, then click a card.
  let pending = $state<{ source: string; handle: Side; el: HTMLElement; x: number; y: number } | null>(null);
  let cursor = $state({ x: 0, y: 0 });
  let down: { node: string; handle: Side; el: HTMLElement; x: number; y: number } | null = null;
  let canvasEl = $state<HTMLDivElement>();

  function local(e: { clientX: number; clientY: number }) {
    const r = canvasEl!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function disarm() {
    pending?.el.classList.remove("dg-dot-armed");
    pending = null;
  }
  function onCanvasDown(e: PointerEvent) {
    const t = e.target as HTMLElement;
    if (pending) {
      const nodeEl = t.closest<HTMLElement>(".svelte-flow__node");
      const target = nodeEl?.dataset.id;
      // Leave the toolbar / controls alone.
      if (!nodeEl && t.closest(".dg-selbar, .svelte-flow__controls")) return;
      e.preventDefault();
      e.stopPropagation();
      if (target && target !== pending.source && isCard(target)) {
        const handleEl = t.closest<HTMLElement>(".svelte-flow__handle");
        const th = (handleEl?.dataset.handleid as Side | undefined) ?? facingSide(target, pending.source);
        connect(pending.source, pending.handle, target, th);
      }
      disarm();
      return;
    }
    const h = t.closest<HTMLElement>(".svelte-flow__handle");
    if (h && h.dataset.nodeid && h.dataset.handleid) {
      down = { node: h.dataset.nodeid, handle: h.dataset.handleid as Side, el: h, x: e.clientX, y: e.clientY };
    }
  }
  function onCanvasUp(e: PointerEvent) {
    const d = down;
    down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    const r = d.el.getBoundingClientRect();
    const p = local({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
    d.el.classList.add("dg-dot-armed");
    pending = { source: d.node, handle: d.handle, el: d.el, x: p.x, y: p.y };
    cursor = local(e);
  }
  function onCanvasMove(e: PointerEvent) {
    if (pending) cursor = local(e);
  }
  function connect(source: string, fh: Side, target: string, th: Side) {
    if (!canConnect(source, target)) return;
    flowEdges = [...flowEdges, toFlowEdge({ from: Number(source), to: Number(target), fh, th })];
    save();
  }

  // ---- selection toolbar: colour, label, delete (with a confirm) ----
  let selNodes = $state<string[]>([]);
  let selEdges = $state<string[]>([]);
  let confirmDel = $state(false);
  function onSelection({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) {
    selNodes = nodes.map((n) => n.id);
    selEdges = edges.map((e) => e.id);
    confirmDel = false;
  }
  let selCount = $derived(selNodes.length + selEdges.length);
  let selCards = $derived(flowNodes.filter((n) => selNodes.includes(n.id) && n.type === "dgCard"));
  let allCards = $derived(selNodes.length > 0 && selCards.length === selNodes.length);
  let oneEdge = $derived(selNodes.length === 0 && selEdges.length === 1 ? flowEdges.find((e) => e.id === selEdges[0]) : undefined);
  let selColor = $derived(selCards.length ? ((selCards[0].data as { color: string | null }).color ?? null) : null);

  function setColor(color: string | null) {
    const ids = new Set(selCards.map((n) => n.id));
    flowNodes = flowNodes.map((n) => (ids.has(n.id) ? { ...n, data: { ...n.data, color } } : n));
    save();
  }
  let labelDraft = $state("");
  $effect(() => {
    labelDraft = typeof oneEdge?.label === "string" ? oneEdge.label : "";
  });
  function commitLabel() {
    const e = oneEdge;
    if (!e) return;
    const label = labelDraft.trim() || undefined;
    if ((e.label ?? undefined) === label) return;
    flowEdges = flowEdges.map((x) => (x.id === e.id ? { ...x, label } : x));
    save();
  }
  function deleteSelection() {
    const nodes = new Set(selNodes);
    const edges = new Set(selEdges);
    flowNodes = flowNodes.filter((n) => !nodes.has(n.id));
    flowEdges = flowEdges.filter((e) => !edges.has(e.id) && !nodes.has(e.source) && !nodes.has(e.target));
    selNodes = [];
    selEdges = [];
    confirmDel = false;
    save();
  }

  // ---- adding (at the centre of the view; the new node opens for typing) ----
  function add(kind: DiagramKind) {
    disarm();
    const r = canvasEl!.getBoundingClientRect();
    const c = flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const id = flowNodes.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0) + 1;
    const jitter = (flowNodes.length % 5) * 18;
    const w = kind === "card" ? CARD_W : kind === "header" ? 200 : 160;
    const node: DNode = {
      id,
      kind,
      x: Math.round(c.x - w / 2 + jitter),
      y: Math.round(c.y - 20 + jitter),
      ...(kind === "card" ? { title: "New card", desc: "", color: null } : { text: kind === "header" ? "Header" : "" }),
    };
    flowNodes = [...flowNodes.map((n) => (n.selected ? { ...n, selected: false } : n)), toFlowNode(node, true)];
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

  // ---- full screen: lifted to <body> so the app toolbar can't cover it ----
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

  // ---- keys + leaving ----
  let root = $state<HTMLDivElement>();
  function onWindowKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    if (e.key === "Escape" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      if (pending) disarm();
      else if (confirmDel) confirmDel = false;
      else if (expanded) expanded = false;
      else onDone();
    } else if ((e.key === "Backspace" || e.key === "Delete") && !typing && selCount > 0) {
      // Delete asks first, from the keyboard too.
      e.preventDefault();
      e.stopPropagation();
      if (confirmDel) deleteSelection();
      else confirmDel = true;
    }
  }
  function onWindowDown(e: PointerEvent) {
    if (expanded) return; // full screen: Done / Esc / the backdrop leave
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
      <button type="button" onclick={() => add("card")} title="Add a card">＋ Card</button>
      <button type="button" onclick={() => add("text")} title="Add a text note">＋ Text</button>
      <button type="button" onclick={() => add("header")} title="Add a header">＋ Header</button>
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

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="dg-canvas"
      class:dg-connecting={!!pending}
      bind:this={canvasEl}
      onpointerdowncapture={onCanvasDown}
      onpointerupcapture={onCanvasUp}
      onpointermove={onCanvasMove}
    >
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
        clickConnect={false}
        zoomOnScroll={expanded}
        zoomOnDoubleClick={false}
        panOnScroll={false}
        preventScrolling={expanded}
        zoomActivationKey="Meta"
        onbeforeconnect={onBeforeConnect}
        onconnect={save}
        onnodedragstop={save}
        onselectionchange={onSelection}
        deleteKey={null}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showLock={false} />
      </SvelteFlow>

      {#if pending}
        <svg class="dg-wire" aria-hidden="true">
          <line x1={pending.x} y1={pending.y} x2={cursor.x} y2={cursor.y} />
        </svg>
        <div class="dg-tip">Click a card to connect · <kbd>Esc</kbd> to cancel</div>
      {:else if selCount > 0}
        <div class="dg-selbar">
          {#if confirmDel}
            <span class="dg-ask">Delete {selCount === 1 ? "this" : `these ${selCount}`}?</span>
            <button type="button" class="dg-danger" onclick={deleteSelection}>Delete</button>
            <button type="button" onclick={() => (confirmDel = false)}>Keep</button>
          {:else}
            {#if allCards}
              <div class="dg-colors">
                {#each CARD_COLORS as c (c.name)}
                  <button
                    type="button"
                    class="dg-swatch"
                    class:on={selColor === c.name}
                    style:background={cardAccent(c.name)}
                    title={c.name}
                    aria-label="Colour {c.name}"
                    onclick={() => setColor(c.name)}
                  ></button>
                {/each}
                <button type="button" class="dg-swatch dg-none" class:on={!selColor} title="No colour" aria-label="No colour" onclick={() => setColor(null)}></button>
              </div>
              <span class="dg-sep"></span>
            {:else if oneEdge}
              <input
                class="dg-label"
                bind:value={labelDraft}
                placeholder="Label this connection…"
                onblur={commitLabel}
                onkeydown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") { e.preventDefault(); commitLabel(); (e.target as HTMLInputElement).blur(); }
                }}
              />
              <span class="dg-sep"></span>
            {/if}
            <button type="button" class="dg-del" onclick={() => (confirmDel = true)} title="Delete (asks first)">
              <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg>
              Delete
            </button>
          {/if}
        </div>
      {/if}

      {#if flowNodes.length === 0}
        <div class="dg-empty">Add a <strong>Card</strong> to start.</div>
      {:else if !pending}
        <div class="dg-help">Click a dot, then a card, to connect · double-click to edit · ⌘ + scroll to zoom</div>
      {/if}
    </div>

    {#if !expanded}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="dg-grip" title="Drag to change the height" onpointerdown={gripDown} onpointermove={gripMove} onpointerup={gripUp}></div>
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
  /* Expanded: a centred window sized for small diagrams (big ones belong in
     Blueprints), above everything including the app toolbar. */
  .dg-layer-full { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; }
  .dg-scrim { position: absolute; inset: 0; background: rgb(0 0 0 / 0.45); }
  .dg-full { width: min(1100px, calc(100vw - 48px)); height: min(720px, calc(100vh - 48px)); }

  .dg-bar {
    display: flex; align-items: center; gap: 4px; height: 40px; box-sizing: border-box; flex-shrink: 0;
    padding: 0 6px 0 12px; border-bottom: 1px solid #ececee;
  }
  :global(html.dark) .dg-bar { border-color: #26262a; }
  /* The title takes the free space, so every button sits flush right. */
  .dg-title { flex: 1; min-width: 0; margin-right: 6px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dg-bar button, .dg-selbar button {
    height: 28px; padding: 0 9px; border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer; flex-shrink: 0;
    color: #3f3f46; background: transparent; border: 1px solid #e4e4e7;
  }
  .dg-bar button:hover, .dg-selbar button:hover { color: var(--accent, #2563eb); border-color: color-mix(in srgb, var(--accent, #2563eb) 45%, transparent); }
  :global(html.dark) .dg-bar button, :global(html.dark) .dg-selbar button { color: #d4d4d8; border-color: #3a3a40; }
  .dg-bar .dg-icon { display: grid; place-items: center; width: 28px; padding: 0; }
  .dg-bar .dg-icon svg { width: 14px; height: 14px; }
  .dg-bar .dg-done, .dg-bar .dg-done:hover { border: none; color: #fff; padding: 0 12px; }
  .dg-sep { width: 1px; height: 18px; margin: 0 4px; background: #e4e4e7; flex-shrink: 0; }
  :global(html.dark) .dg-sep { background: #3a3a40; }

  .dg-canvas { position: relative; flex: 1; min-height: 0; }
  .dg-connecting :global(.svelte-flow__pane) { cursor: crosshair; }
  .dg-connecting :global(.svelte-flow__node-dgCard) { cursor: copy; }
  .dg-connecting :global(.svelte-flow__node-dgCard:hover) { outline: 2px dashed var(--accent, #2563eb); outline-offset: 4px; border-radius: 12px; }
  .dg-wire { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 6; }
  .dg-wire line { stroke: var(--accent, #2563eb); stroke-width: 2; stroke-dasharray: 6 4; }

  .dg-selbar, .dg-tip {
    position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 8;
    display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 10px; white-space: nowrap;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 8px 24px rgb(0 0 0 / 0.14);
  }
  :global(html.dark) .dg-selbar, :global(html.dark) .dg-tip { background: #1c1c1f; border-color: #34343a; }
  .dg-tip { padding: 6px 12px; font-size: 12px; color: #52525b; pointer-events: none; }
  :global(html.dark) .dg-tip { color: #d4d4d8; }
  .dg-tip kbd { font: inherit; font-weight: 600; }
  .dg-colors { display: flex; align-items: center; gap: 5px; padding: 0 4px; }
  .dg-selbar .dg-swatch {
    width: 18px; height: 18px; padding: 0; border-radius: 99px; border: 2px solid transparent;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
  }
  .dg-selbar .dg-swatch.on { border-color: #fff; box-shadow: 0 0 0 2px var(--accent, #2563eb); }
  .dg-selbar .dg-none { background: linear-gradient(135deg, #fff 45%, #ef4444 45%, #ef4444 55%, #fff 55%); }
  .dg-label {
    width: 200px; height: 28px; padding: 0 8px; border-radius: 7px; font-size: 12px; outline: none;
    background: #fafafa; color: inherit; border: 1px solid #e4e4e7;
  }
  .dg-label:focus { border-color: color-mix(in srgb, var(--accent, #2563eb) 55%, transparent); }
  :global(html.dark) .dg-label { background: #141416; border-color: #3a3a40; }
  .dg-selbar .dg-del { display: inline-flex; align-items: center; gap: 5px; color: #dc2626; }
  .dg-selbar .dg-del svg { width: 13px; height: 13px; }
  .dg-selbar .dg-del:hover { color: #dc2626; border-color: #fca5a5; background: #fef2f2; }
  :global(html.dark) .dg-selbar .dg-del { color: #f87171; }
  :global(html.dark) .dg-selbar .dg-del:hover { background: rgb(127 29 29 / 0.3); border-color: #7f1d1d; }
  .dg-ask { padding: 0 6px; font-size: 12px; font-weight: 600; }
  .dg-selbar .dg-danger, .dg-selbar .dg-danger:hover { color: #fff; background: #dc2626; border-color: #dc2626; }

  .dg-empty, .dg-help { position: absolute; pointer-events: none; color: #a1a1aa; }
  .dg-empty { left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 12.5px; }
  .dg-help { left: 12px; bottom: 10px; font-size: 11px; z-index: 4; }
  .dg-grip {
    position: absolute; left: 50%; bottom: 3px; width: 44px; height: 6px; margin-left: -22px; border-radius: 99px;
    background: #d4d4d8; cursor: ns-resize; z-index: 5;
  }
  .dg-grip:hover { background: var(--accent, #2563eb); }
  .dg-root :global(.svelte-flow__edge-label) {
    width: max-content; max-width: 240px; white-space: nowrap; padding: 2px 7px; border-radius: 6px; font-size: 11px;
  }
  .dg-root :global(.svelte-flow__controls) { z-index: 7; }
  .dg-root :global(.svelte-flow__edge.selected .svelte-flow__edge-path) { stroke: var(--accent, #2563eb); stroke-width: 2.2; }
</style>
