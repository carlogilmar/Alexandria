<script lang="ts">
  // The ```diagram editor (Sprint 85) — a provider wrapper so the canvas can use
  // useSvelteFlow(). MarkdownEditor mounts this over the block being edited.
  import { SvelteFlowProvider } from "@xyflow/svelte";
  import DiagramCanvas from "$lib/components/DiagramCanvas.svelte";
  import type { DiagramData } from "$lib/diagram";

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
</script>

<SvelteFlowProvider>
  <DiagramCanvas {title} {initial} bind:expanded {onChange} {onDone} />
</SvelteFlowProvider>
