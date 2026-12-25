<script lang="ts">
  // Sprint 86: big-diagram navigation for the read-only canvas in split view —
  // the same Find (⌘F) / Sections panel as the editor, plus ⇧1 to fit. Rendered
  // as a child of <SvelteFlow> (it needs that flow's context). Keys only apply
  // while the pointer is over this canvas, so they never fight the main pane.
  import { Panel, useSvelteFlow } from "@xyflow/svelte";
  import type { BlueprintNode } from "$lib/ipc";
  import BlueprintNavigator from "$lib/components/BlueprintNavigator.svelte";

  let {
    nodes,
    hostEl,
    onFlash,
  }: { nodes: BlueprintNode[]; hostEl: HTMLElement | undefined; onFlash: (nodeId: number) => void } = $props();

  const flow = useSvelteFlow();
  let open = $state(false);

  function hovered(): boolean {
    return !!hostEl && hostEl.matches(":hover");
  }

  function onKey(e: KeyboardEvent) {
    if (!hovered()) return;
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      open = true;
      return;
    }
    const t = e.target as HTMLElement | null;
    const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    if (!typing && e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === "Digit1") {
      e.preventDefault();
      void flow.fitView({ padding: 0.15, duration: 450 });
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<Panel position="top-left">
  <div class="flex flex-col items-start gap-2">
    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md border border-neutral-200/70 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-neutral-700 shadow-sm backdrop-blur transition-colors hover:bg-white dark:border-neutral-700/70 dark:bg-neutral-900/85 dark:text-neutral-200 dark:hover:bg-neutral-800"
      class:ring-2={open}
      class:ring-sky-400={open}
      onclick={() => (open = !open)}
      title="Find an element or jump to a section (⌘F while the pointer is here)"
    >
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="h-3.5 w-3.5"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/></svg>
      Find
      <kbd class="font-sans text-[10px] text-neutral-400">⌘F</kbd>
    </button>
    {#if open}
      <BlueprintNavigator {nodes} readonly onClose={() => (open = false)} onJumped={onFlash} />
    {/if}
  </div>
</Panel>
