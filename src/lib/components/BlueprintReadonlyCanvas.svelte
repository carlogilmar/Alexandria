<script lang="ts">
  // Sprint 86: a blueprint drawn exactly like the editor (same node and edge
  // components, via $lib/blueprintFlow) but read-only — for split view. You can
  // pan and zoom; nothing can be selected, moved, connected or edited (clicks on
  // elements are swallowed, except a linked item's Open button).
  import { Controls, MiniMap, SvelteFlow, type Edge, type Node } from "@xyflow/svelte";
  import BlueprintReadonlyNav from "$lib/components/BlueprintReadonlyNav.svelte";
  import type { BlueprintEdge, BlueprintNode } from "$lib/ipc";
  import { theme } from "$lib/stores/theme.svelte";
  import {
    blueprintEdgeTypes,
    blueprintNodeTypes,
    toFlowEdge,
    toFlowNode,
    miniNodeColor,
    miniNodeStroke,
    type FlowCallbacks,
  } from "$lib/blueprintFlow";

  let { nodes, edges }: { nodes: BlueprintNode[]; edges: BlueprintEdge[] } = $props();

  const noop = () => {};
  const cb: FlowCallbacks = {
    commitNodeContent: noop,
    persistResize: noop,
    onPickIcon: noop,
    onEdgeLabelClick: noop,
  };

  let flowNodes = $state.raw<Node[]>([]);
  let flowEdges = $state.raw<Edge[]>([]);
  let hostEl: HTMLDivElement | undefined = $state();

  // A jump from Find flashes the element (same glow as the editor's).
  let flashId = $state<number | null>(null);
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  function flash(id: number) {
    flashId = id;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (flashId = null), 1600);
  }

  $effect(() => {
    const f = flashId;
    flowNodes = nodes.map((n) => {
      const node = toFlowNode(n, cb);
      if (n.id === f) node.class = "bp-flash-new";
      return node;
    });
    flowEdges = edges.map((e) => toFlowEdge(e, null, cb));
  });

  let colorMode = $derived<"light" | "dark">(theme.resolved === "dark" ? "dark" : "light");
</script>

<div
  bind:this={hostEl}
  class="bp-canvas bp-readonly h-full w-full"
  role="img"
  aria-label="Blueprint (read-only)"
  onclickcapture={(e) => {
    const t = e.target as Element | null;
    if (t?.closest(".svelte-flow__node") && !t.closest(".bp-linked-open")) {
      e.stopPropagation();
      e.preventDefault();
    }
  }}
>
  <SvelteFlow
    bind:nodes={flowNodes}
    bind:edges={flowEdges}
    nodeTypes={blueprintNodeTypes}
    edgeTypes={blueprintEdgeTypes}
    fitView
    fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
    minZoom={0.08}
    maxZoom={1.5}
    {colorMode}
    nodesDraggable={false}
    nodesConnectable={false}
    elementsSelectable={false}
    deleteKey={[]}
    zoomOnDoubleClick={false}
    proOptions={{ hideAttribution: true }}
  >
    <Controls showLock={false} />
    <MiniMap
      pannable
      zoomable
      width={170}
      height={115}
      nodeColor={(n) => miniNodeColor(n, colorMode === "dark")}
      nodeStrokeColor={miniNodeStroke}
      nodeStrokeWidth={3}
      nodeBorderRadius={4}
      ariaLabel="Blueprint overview — drag to move around"
    />
    <BlueprintReadonlyNav {nodes} {hostEl} onFlash={flash} />
  </SvelteFlow>
</div>

<style>
  /* Read-only: no remove buttons, no edit affordances. */
  .bp-readonly :global(.svelte-flow__node [class*="-remove"]),
  .bp-readonly :global(.bp-card-adddesc),
  .bp-readonly :global(.svelte-flow__handle) {
    display: none !important;
  }
  .bp-readonly :global(.svelte-flow__node) {
    cursor: default;
  }
</style>
