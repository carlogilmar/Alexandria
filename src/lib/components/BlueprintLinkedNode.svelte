<script lang="ts">
  // Sprint 86: a linked item — a note, board, blueprint or task shown as a
  // card that opens it. The name is read live from the store (so a rename
  // shows up); the title saved at creation is the fallback.
  import { Handle, Position, useSvelteFlow } from "@xyflow/svelte";
  import { app } from "$lib/stores/app.svelte";
  import { REF_KINDS, refKindSvg } from "$lib/blueprintElements";
  import type { BlueprintRefKind } from "$lib/ipc";

  type Props = {
    id: string;
    data: { nodeId: number; title: string; refKind: BlueprintRefKind; refId: number };
    selected?: boolean;
  };
  let { id, data, selected = false }: Props = $props();
  const { deleteElements } = useSvelteFlow();

  let meta = $derived(REF_KINDS[data.refKind] ?? REF_KINDS.note);

  // { name, missing }: missing only when that list is loaded and lacks the id.
  let live = $derived.by((): { name: string | null; missing: boolean } => {
    const id = data.refId;
    switch (data.refKind) {
      case "note": {
        const n = app.notes.find((x) => x.id === id);
        return { name: n?.title ?? null, missing: !n && app.notes.length > 0 };
      }
      case "blueprint": {
        const b = app.blueprints.find((x) => x.id === id);
        return { name: b?.title ?? null, missing: !b && app.blueprintsLoaded };
      }
      case "board": {
        const b = app.feedbackBoards.find((x) => x.id === id);
        return { name: b?.title ?? null, missing: !b && app.feedbackBoardsLoaded };
      }
      case "task": {
        const t = app.taskRows.find((x) => x.id === id);
        return { name: t?.text ?? null, missing: !t && app.taskRowsLoaded && !app.taskRowsStale };
      }
    }
    return { name: null, missing: false };
  });
  let name = $derived(live.name ?? data.title ?? "");

  function open(e: MouseEvent) {
    e.stopPropagation();
    if (live.missing) {
      app.setFlash(`That ${meta.label.toLowerCase()} no longer exists`);
      return;
    }
    if (data.refKind === "note") void app.selectNote(data.refId);
    else if (data.refKind === "blueprint") void app.openBlueprint(data.refId);
    else if (data.refKind === "board") void app.openFeedbackBoard(data.refId);
    else void app.selectTodo(data.refId);
  }
</script>

<div class="bp-linked" class:selected class:missing={live.missing} style:--k={meta.color}>
  <Handle id="t" type="source" position={Position.Top} style="background: {meta.color};" />
  <Handle id="r" type="source" position={Position.Right} style="background: {meta.color};" />
  <Handle id="b" type="source" position={Position.Bottom} style="background: {meta.color};" />
  <Handle id="l" type="source" position={Position.Left} style="background: {meta.color};" />

  <div class="bp-linked-head">
    <span class="bp-linked-tile">{@html refKindSvg(data.refKind)}</span>
    <span class="bp-linked-text">
      <span class="bp-linked-kind">{meta.label}{live.missing ? " · removed" : ""}</span>
      <span class="bp-linked-name">{name || "Untitled"}</span>
    </span>
  </div>
  <button type="button" class="bp-linked-open nodrag" onclick={open}>
    Open {meta.label.toLowerCase()} ↗
  </button>

  <button
    type="button"
    class="bp-linked-remove nodrag"
    aria-label="Remove linked item"
    title="Remove from blueprint (the {meta.label.toLowerCase()} itself is kept)"
    onclick={(e) => {
      e.stopPropagation();
      void deleteElements({ nodes: [{ id }] });
    }}>×</button
  >
</div>

<style>
  .bp-linked {
    position: relative;
    width: 100%;
    box-sizing: border-box;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.97);
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.08),
      0 0 0 1px rgba(0, 0, 0, 0.08);
    font-family: ui-sans-serif, system-ui, sans-serif;
    color: rgb(23, 23, 23);
  }
  :global(html.dark) .bp-linked {
    background: rgba(38, 38, 38, 0.97);
    color: rgb(229, 229, 229);
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.4),
      0 0 0 1px rgba(255, 255, 255, 0.1);
  }
  .bp-linked.selected {
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.08),
      0 0 0 2px var(--k);
  }
  .bp-linked.missing {
    opacity: 0.6;
  }
  .bp-linked-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
  }
  .bp-linked-tile {
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 8px;
    display: grid;
    place-items: center;
    color: #fff;
    background: var(--k);
  }
  .bp-linked-tile :global(svg) {
    width: 17px;
    height: 17px;
  }
  .bp-linked-text {
    min-width: 0;
    display: grid;
  }
  .bp-linked-kind {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--k);
  }
  .bp-linked-name {
    font-size: 14px;
    font-weight: 650;
    line-height: 1.25;
    word-break: break-word;
  }
  .bp-linked-open {
    display: block;
    width: 100%;
    text-align: left;
    border: none;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
    background: transparent;
    padding: 6px 12px;
    font-size: 11.5px;
    font-weight: 650;
    color: var(--k);
    cursor: pointer;
    border-radius: 0 0 10px 10px;
  }
  :global(html.dark) .bp-linked-open {
    border-top-color: rgba(255, 255, 255, 0.08);
  }
  .bp-linked-open:hover {
    background: color-mix(in srgb, var(--k) 8%, transparent);
  }
  .bp-linked-remove {
    position: absolute;
    top: 4px;
    right: 6px;
    width: 18px;
    height: 18px;
    line-height: 1;
    font-size: 16px;
    font-weight: 700;
    color: rgba(0, 0, 0, 0.3);
    background: transparent;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    opacity: 0;
    transition: opacity 120ms;
  }
  .bp-linked:hover .bp-linked-remove {
    opacity: 1;
  }
  .bp-linked-remove:hover {
    background: rgba(0, 0, 0, 0.08);
    color: rgb(190, 50, 50);
  }
  :global(html.dark) .bp-linked-remove {
    color: rgba(255, 255, 255, 0.35);
  }
</style>
