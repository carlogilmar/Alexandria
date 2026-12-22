<script lang="ts" module>
  import type { BlueprintRefKind, BlueprintShape } from "$lib/ipc";
  export type AddAction =
    | { kind: "card" | "icon" | "checklist" | "frame" | "title" | "text" | "comment" }
    | { kind: "shape"; shape: BlueprintShape }
    | { kind: "link"; refKind: BlueprintRefKind; refId: number; title: string };
</script>

<script lang="ts">
  // Sprint 86: the one Add menu (option B of the menu mockup). Rendered by the
  // toolbar's "Add ▾" button and by a double-click on the canvas; the parent
  // decides where the picked element lands.
  import { app } from "$lib/stores/app.svelte";
  import { REF_KINDS, SHAPES, refKindSvg } from "$lib/blueprintElements";

  let { onPick }: { onPick: (a: AddAction) => void } = $props();

  let view = $state<"main" | "link">("main");
  let q = $state("");
  let kindFilter = $state<"all" | BlueprintRefKind>("all");
  let search: HTMLInputElement | undefined = $state();

  function openLink() {
    view = "link";
    if (app.taskRowsStale) void app.loadTaskRows();
    queueMicrotask(() => search?.focus());
  }

  type Row = { kind: BlueprintRefKind; id: number; title: string; meta: string; at: string };
  let rows = $derived.by((): Row[] => {
    const all: Row[] = [
      ...app.notes
        .filter((n) => !n.archived)
        .map((n) => ({ kind: "note" as const, id: n.id, title: n.title, meta: n.date, at: n.updatedAt })),
      ...app.feedbackBoards
        .filter((b) => !b.archived)
        .map((b) => ({ kind: "board" as const, id: b.id, title: b.title, meta: `${b.cardCount} cards`, at: b.updatedAt })),
      ...app.blueprints
        .filter((b) => !b.archived && b.id !== app.selectedBlueprint?.id)
        .map((b) => ({ kind: "blueprint" as const, id: b.id, title: b.title, meta: `${b.nodeCount} elements`, at: b.updatedAt })),
      ...app.taskRows.map((t) => ({
        kind: "task" as const,
        id: t.id,
        title: t.text,
        meta: t.status === "done" ? "done" : t.status === "wip" ? "in progress" : t.isBacklog ? "backlog" : t.listDate,
        at: t.completedAt ?? t.createdAt,
      })),
    ];
    const needle = q.trim().toLowerCase();
    return all
      .filter((r) => (kindFilter === "all" || r.kind === kindFilter) && (!needle || r.title.toLowerCase().includes(needle)))
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .slice(0, 60);
  });

  const LINK_KINDS: ("all" | BlueprintRefKind)[] = ["all", "note", "board", "blueprint", "task"];
</script>

<div class="bp-add" role="menu">
  {#if view === "main"}
    <h4>Diagram</h4>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "card" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/></svg></span>
      <span><b>Card</b><small>Title and description</small></span>
    </button>
    <div class="shapes">
      {#each SHAPES as s (s.id)}
        <button type="button" role="menuitem" onclick={() => onPick({ kind: "shape", shape: s.id })} title="Add a {s.name.toLowerCase()} shape">
          {@html s.mini}{s.name}
        </button>
      {/each}
    </div>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "icon" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7"/><path d="M7 11.5c.7 1 1.8 1.6 3 1.6s2.3-.6 3-1.6M7.5 8h.01M12.5 8h.01" stroke-linecap="round"/></svg></span>
      <span><b>Icon</b><small>Your own emoji or icon, and your own name</small></span>
    </button>
    <button type="button" class="mi" role="menuitem" onclick={openLink}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8.5 11.5a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-1 1"/><path d="M11.5 8.5a3 3 0 00-4.2 0l-2.6 2.6a3 3 0 004.2 4.2l1-1"/></svg></span>
      <span><b>Linked item…</b><small>A note, board, blueprint or task</small></span>
      <span class="car">›</span>
    </button>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "checklist" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5l1.5 1.5 2.5-3M3.5 13.5l1.5 1.5 2.5-3M10 6h6.5M10 14h6.5"/></svg></span>
      <span><b>Checklist</b><small>Tasks with a progress bar</small></span>
    </button>

    <h4 class="sec">Layout</h4>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "frame" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4.5" width="14" height="11" rx="1.5" stroke-dasharray="3 2"/></svg></span>
      <span><b>Frame</b><small>Group part of the diagram</small></span>
    </button>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "title" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 3a1 1 0 011 1v5h10V4a1 1 0 112 0v12a1 1 0 11-2 0v-5H5v5a1 1 0 11-2 0V4a1 1 0 011-1z"/></svg></span>
      <span><b>Header</b></span>
    </button>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "text" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 4a2 2 0 012-2h10a2 2 0 012 2v9.586a1 1 0 01-.293.707l-3.414 3.414A1 1 0 0111.586 18H6a2 2 0 01-2-2V4zm10 11h2v-2h-2v2z"/></svg></span>
      <span><b>Text</b></span>
    </button>
    <button type="button" class="mi" role="menuitem" onclick={() => onPick({ kind: "comment" })}>
      <span class="ic"><svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 4a2 2 0 012-2h10a2 2 0 012 2v8a2 2 0 01-2 2h-3.586l-2.707 2.707A1 1 0 017 16v-2H5a2 2 0 01-2-2V4zm4 4a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd"/></svg></span>
      <span><b>Comment</b></span>
    </button>
    <p class="foot">Tip: double-click the canvas to add right there</p>
  {:else}
    <button type="button" class="back" onclick={() => (view = "main")}>‹ Back</button>
    <input bind:this={search} bind:value={q} class="search" placeholder="Find a note, board, blueprint or task…" />
    <div class="chips">
      {#each LINK_KINDS as k (k)}
        <button type="button" aria-pressed={kindFilter === k} onclick={() => (kindFilter = k)}>
          {k === "all" ? "All" : `${REF_KINDS[k].label}s`}
        </button>
      {/each}
    </div>
    <div class="list">
      {#each rows as r (`${r.kind}:${r.id}`)}
        <button
          type="button"
          class="mi"
          role="menuitem"
          onclick={() => onPick({ kind: "link", refKind: r.kind, refId: r.id, title: r.title })}
        >
          <span class="kt" style:background={REF_KINDS[r.kind].color}>{@html refKindSvg(r.kind)}</span>
          <span class="lt"><b>{r.title || "Untitled"}</b><small>{REF_KINDS[r.kind].label} · {r.meta}</small></span>
        </button>
      {:else}
        <p class="foot">Nothing matches</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .bp-add {
    width: 300px;
    max-height: min(520px, calc(100vh - 140px));
    overflow: auto;
    box-sizing: border-box;
    padding: 8px;
    border-radius: 12px;
    background: #fff;
    color: rgb(23, 23, 23);
    border: 1px solid rgba(0, 0, 0, 0.1);
    box-shadow:
      0 12px 32px rgba(0, 0, 0, 0.14),
      0 2px 6px rgba(0, 0, 0, 0.06);
    font-family: ui-sans-serif, system-ui, sans-serif;
    text-align: left;
  }
  :global(html.dark) .bp-add {
    background: rgb(28, 28, 31);
    color: rgb(229, 229, 229);
    border-color: rgba(255, 255, 255, 0.1);
  }
  h4 {
    margin: 4px 6px 6px;
    font-size: 10.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgb(140, 144, 152);
    font-weight: 700;
  }
  h4.sec {
    margin-top: 10px;
  }
  .mi {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    border: 0;
    background: none;
    padding: 6px 8px;
    border-radius: 8px;
    cursor: pointer;
    text-align: left;
    color: inherit;
  }
  .mi:hover,
  .mi:focus-visible {
    background: rgba(0, 0, 0, 0.05);
    outline: none;
  }
  :global(html.dark) .mi:hover,
  :global(html.dark) .mi:focus-visible {
    background: rgba(255, 255, 255, 0.07);
  }
  .ic {
    width: 30px;
    height: 30px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 7px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    color: rgb(98, 102, 112);
  }
  :global(html.dark) .ic {
    border-color: rgba(255, 255, 255, 0.12);
    color: rgb(170, 173, 180);
  }
  .ic :global(svg) {
    width: 18px;
    height: 18px;
  }
  .mi b {
    display: block;
    font-size: 12.5px;
    font-weight: 600;
  }
  .mi small {
    display: block;
    font-size: 11.5px;
    color: rgb(120, 124, 132);
  }
  .car {
    margin-left: auto;
    color: rgb(140, 144, 152);
  }
  .shapes {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    padding: 4px 4px 6px;
  }
  .shapes button {
    display: grid;
    justify-items: center;
    gap: 2px;
    padding: 6px 2px 4px;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: transparent;
    cursor: pointer;
    font-size: 10.5px;
    color: rgb(98, 102, 112);
  }
  :global(html.dark) .shapes button {
    border-color: rgba(255, 255, 255, 0.12);
    color: rgb(170, 173, 180);
  }
  .shapes button:hover {
    border-color: var(--accent, #2563eb);
    color: inherit;
  }
  .shapes :global(svg) {
    width: 34px;
    height: 26px;
  }
  .foot {
    margin: 6px 0 0;
    padding: 8px 6px 2px;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
    font-size: 11px;
    color: rgb(140, 144, 152);
  }
  :global(html.dark) .foot {
    border-top-color: rgba(255, 255, 255, 0.08);
  }
  .back {
    border: 0;
    background: none;
    padding: 4px 6px 6px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    color: inherit;
  }
  .search {
    width: 100%;
    box-sizing: border-box;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.12);
    padding: 7px 9px;
    font: inherit;
    font-size: 12.5px;
    background: transparent;
    color: inherit;
    outline: none;
  }
  .search:focus {
    border-color: var(--accent, #2563eb);
  }
  :global(html.dark) .search {
    border-color: rgba(255, 255, 255, 0.14);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 8px 0 4px;
  }
  .chips button {
    border: 1px solid rgba(0, 0, 0, 0.12);
    background: none;
    border-radius: 99px;
    padding: 2px 10px;
    font-size: 11.5px;
    cursor: pointer;
    color: inherit;
  }
  .chips button[aria-pressed="true"] {
    background: rgb(23, 23, 23);
    border-color: rgb(23, 23, 23);
    color: #fff;
  }
  :global(html.dark) .chips button {
    border-color: rgba(255, 255, 255, 0.14);
  }
  :global(html.dark) .chips button[aria-pressed="true"] {
    background: rgb(229, 229, 229);
    color: rgb(23, 23, 23);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .kt {
    width: 26px;
    height: 26px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 7px;
    color: #fff;
  }
  .kt :global(svg) {
    width: 15px;
    height: 15px;
  }
  .lt {
    min-width: 0;
  }
  .lt b {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
