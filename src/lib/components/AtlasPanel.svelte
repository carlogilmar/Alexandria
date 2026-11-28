<script lang="ts" module>
  import type { AtlasKind } from "$lib/ipc";
  export type AtlasItem = { key: string; kind: AtlasKind; id: number; title: string; meta: string };
  export type ReadingInfo = {
    item: AtlasItem;
    color: string;
    groupName: string | null;
    neighbours: number;
    highlighted: boolean;
  };
</script>

<script lang="ts">
  // The Atlas side panel (Sprint 80): what's under the pointer, highlights,
  // colour groups and the "to place" tray. Pure UI — every change goes back to
  // AtlasView through callbacks (the drag from the tray is driven there).
  import type { AtlasCell, AtlasGroup } from "$lib/ipc";

  type Props = {
    reading: ReadingInfo | null;
    unplaced: AtlasItem[];
    placedCount: number;
    groups: AtlasGroup[];
    cells: AtlasCell[];
    highlights: { key: string; title: string; group: string }[];
    hlColor: string;
    hlFill: string;
    activeGroupId: number | null;
    dropOnPanel: boolean;
    palette: [string, string][];
    onTrayPointerDown: (e: PointerEvent, key: string) => void;
    onPlace: (key: string) => void;
    onHover: (key: string | null) => void;
    onFly: (key: string) => void;
    onGroupHover: (id: number | null) => void;
    onSetActive: (id: number) => void;
    onUpdateGroup: (id: number, name: string, color: string) => void;
    onDeleteGroup: (id: number) => void;
    onAddGroup: () => Promise<number | null>;
    onSetHl: (color: string) => void;
    onArrange: () => void;
    onCollapse: () => void;
  };
  let p: Props = $props();

  const HL: [string, string][] = [
    ["Theme accent", "accent"], ["Electric blue", "#3b5bdb"], ["Gold", "#d4a72c"],
    ["Teal", "#0f9e8e"], ["Magenta", "#c2255c"], ["Ink", "#1f1f23"],
  ];
  const KIND_LABEL = { note: "Note", blueprint: "Blueprint", board: "Board" } as const;
  const ICON = {
    note: "M-5.5 -8h7l4.5 4.5V8h-11.5z M1.5 -8v4.5H6 M-2.5 0.5h5 M-2.5 4h5",
    blueprint: "M-2.9 -4.5h5.8 M-4.2 -2.2 -1.3 3.2 M4.2 -2.2 1.3 3.2",
    board: "M-8 -7h4.4v14h-4.4z M-2.2 -7h4.4v9h-4.4z M3.6 -7h4.4v11.5h-4.4z",
  } as const;

  let filter = $state("");
  let paletteFor = $state<number | null>(null);
  let renaming = $state<number | null>(null);
  let draftName = $state("");

  const counts = $derived.by(() => {
    const m = new Map<number, number>();
    for (const c of p.cells) if (c.groupId !== null) m.set(c.groupId, (m.get(c.groupId) ?? 0) + 1);
    return m;
  });
  const shown = $derived(
    p.unplaced.filter((i) => !filter.trim() || i.title.toLowerCase().includes(filter.trim().toLowerCase())),
  );

  function startRename(id: number, name: string) {
    renaming = id;
    draftName = name;
    paletteFor = null;
  }
  function commitRename(g: AtlasGroup) {
    const v = draftName.trim();
    renaming = null;
    if (v && v !== g.name) p.onUpdateGroup(g.id, v, g.color);
  }
  async function addGroup() {
    const id = await p.onAddGroup();
    if (id !== null) startRename(id, "New group");
  }
  function focusSelect(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

{#snippet kindIcon(kind: AtlasKind, size: number, color: string)}
  <svg width={size} height={size} viewBox="-10 -10 20 20" aria-hidden="true" fill="none" stroke={color} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
    <path d={ICON[kind]} />
    {#if kind === "blueprint"}
      <circle cx="-5.5" cy="-4.5" r="2.6" /><circle cx="5.5" cy="-4.5" r="2.6" /><circle cx="0" cy="5.5" r="2.6" />
    {/if}
  </svg>
{/snippet}

<aside class="atlas-panel" aria-label="Atlas panel">
  <section class="sec reading" aria-live="polite">
    <div class="head">
      <h2>Reading</h2>
      <button type="button" class="mini" aria-label="Hide the panel" title="Hide the panel" onclick={p.onCollapse}>◨</button>
    </div>
    {#if p.reading}
      <div class="rd">
        <span class="tile" style="background:{p.reading.color}">{@render kindIcon(p.reading.item.kind, 22, "#fff")}</span>
        <div class="txt">
          <span class="ttl" title={p.reading.item.title}>{p.reading.item.title}</span>
          <span class="meta one">{KIND_LABEL[p.reading.item.kind]} · {p.reading.item.meta}</span>
          <span class="meta one">
            {#if p.reading.groupName !== null}
              {p.reading.groupName} · {p.reading.neighbours} {p.reading.neighbours === 1 ? "neighbour" : "neighbours"}{p.reading.highlighted ? " · highlighted" : ""}
            {:else}
              Not on the map yet
            {/if}
          </span>
        </div>
      </div>
    {:else}
      <p class="hint">Point at a hexagon to read its title here.</p>
      <div class="kinds">
        <span>{@render kindIcon("note", 16, "currentColor")} Note</span>
        <span>{@render kindIcon("blueprint", 16, "currentColor")} Blueprint</span>
        <span>{@render kindIcon("board", 16, "currentColor")} Board</span>
      </div>
    {/if}
  </section>

  <section class="sec">
    <h2>Highlights {#if p.highlights.length}<small>{p.highlights.length}</small>{/if}</h2>
    <div class="hlsw" role="group" aria-label="Highlight colour">
      <span class="hint">Colour</span>
      {#each HL as [name, value] (value)}
        <button
          type="button"
          aria-label={name}
          title={name}
          aria-pressed={p.hlColor === value}
          style="background-color:{value === 'accent' ? 'var(--accent)' : value}"
          onclick={() => p.onSetHl(value)}
        ></button>
      {/each}
    </div>
    {#if p.highlights.length}
      <div class="hl">
        {#each p.highlights as h (h.key)}
          <button type="button" onclick={() => p.onFly(h.key)}>
            <span class="dot" style="background:{p.hlFill}"></span>
            <b>{h.title}</b>
            <span>{h.group}</span>
          </button>
        {/each}
      </div>
    {:else}
      <p class="hint">Click a hexagon and choose Highlight to mark it as important.</p>
    {/if}
  </section>

  <section class="sec">
    <h2>Colour groups</h2>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="glist" onpointerleave={() => p.onGroupHover(null)}>
      {#each p.groups as g (g.id)}
        {@const n = counts.get(g.id) ?? 0}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="grow" class:active={p.activeGroupId === g.id} onpointerenter={() => p.onGroupHover(g.id)}>
          <button type="button" class="sw" aria-label="Change colour of {g.name}" style="background:{g.color}" onclick={() => (paletteFor = paletteFor === g.id ? null : g.id)}></button>
          {#if renaming === g.id}
            <label class="sr-only" for="atlas-gname">Group name</label>
            <input
              id="atlas-gname"
              class="field"
              bind:value={draftName}
              use:focusSelect
              onblur={() => commitRename(g)}
              onkeydown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commitRename(g); }
                if (e.key === "Escape") renaming = null;
              }}
            />
          {:else}
            <button type="button" class="gname" aria-pressed={p.activeGroupId === g.id} title="Use for new hexagons placed away from a group" onclick={() => p.onSetActive(g.id)}>
              <b>{g.name}</b>
              <span>{n} · {p.placedCount ? Math.round((n / p.placedCount) * 100) : 0}%</span>
            </button>
          {/if}
          <button type="button" class="mini" aria-label="Rename {g.name}" onclick={() => startRename(g.id, g.name)}>✎</button>
          {#if n === 0 && p.groups.length > 1}
            <button type="button" class="mini" aria-label="Delete {g.name}" onclick={() => p.onDeleteGroup(g.id)}>✕</button>
          {/if}
        </div>
        {#if paletteFor === g.id}
          <div class="palette" role="group" aria-label="Colours">
            {#each p.palette as [name, color] (color)}
              <button
                type="button"
                aria-label={name}
                aria-pressed={color === g.color}
                style="background-color:{color}"
                onclick={() => { p.onUpdateGroup(g.id, g.name, color); paletteFor = null; }}
              ></button>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
    <button type="button" class="addg" onclick={addGroup}>+ New group</button>
  </section>

  <section class="sec tray" class:drop={p.dropOnPanel} aria-label="To place">
    <div class="head">
      <h2>To place <small>{p.unplaced.length}</small></h2>
      {#if p.unplaced.length}
        <button type="button" class="addg" onclick={p.onArrange}>Arrange all</button>
      {/if}
    </div>
    <label class="sr-only" for="atlas-filter">Filter items to place</label>
    <input id="atlas-filter" class="field" type="search" placeholder="Filter…" autocomplete="off" bind:value={filter} />
    <div class="tlist">
      {#each shown as it (it.key)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="titem"
          onpointerdown={(e) => { if (!(e.target as Element).closest("button")) p.onTrayPointerDown(e, it.key); }}
          onpointerenter={() => p.onHover(it.key)}
          onpointerleave={() => p.onHover(null)}
        >
          <span class="hx">{@render kindIcon(it.kind, 14, "#1d1d1f")}</span>
          <span class="tt"><b>{it.title}</b><span>{KIND_LABEL[it.kind]} · {it.meta}</span></span>
          <button type="button" class="place" aria-label="Place {it.title} on the map" onclick={() => p.onPlace(it.key)}>＋</button>
        </div>
      {:else}
        <p class="hint">{p.unplaced.length ? "Nothing matches." : "Everything is on the map."}</p>
      {/each}
    </div>
    <p class="hint">Drag onto the map: it docks next to the nearest hexagon. Drag one back here to take it off.</p>
  </section>
</aside>

<style>
  .atlas-panel {
    width: 290px; flex-shrink: 0; overflow-y: auto; display: flex; flex-direction: column;
    background: white; color: #26262a; border-left: 1px solid #e4e2dd;
  }
  :global(.dark) .atlas-panel { background: #232220; color: #ecebe6; border-color: #36342f; }
  .sec { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; border-bottom: 1px solid #e4e2dd; }
  :global(.dark) .sec { border-color: #36342f; }
  .sec:last-child { border-bottom: 0; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { margin: 0; font-size: 11.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.7; display: flex; gap: 8px; align-items: baseline; }
  h2 small { font-weight: 600; letter-spacing: 0; text-transform: none; font-size: 12px; }
  .hint { margin: 0; font-size: 12.5px; line-height: 1.45; opacity: 0.7; }
  /* fixed height: hovering from a short title to a long one never makes the
     panel jump or cover the sections below */
  .reading { position: sticky; top: 0; z-index: 2; background: inherit; height: 172px; flex-shrink: 0; box-sizing: border-box; overflow: hidden; }
  .rd { display: flex; gap: 12px; align-items: flex-start; }
  .tile { width: 44px; height: 50px; flex-shrink: 0; display: grid; place-items: center; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .ttl {
    font-family: "Archivo", "Helvetica Neue", Arial, sans-serif; font-weight: 700; font-size: 17px; line-height: 1.22; letter-spacing: -0.01em;
    overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden;
  }
  .meta.one { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { font-size: 12.5px; opacity: 0.7; }
  .kinds { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; opacity: 0.75; }
  .kinds span { display: inline-flex; align-items: center; gap: 6px; }

  .mini { width: 26px; height: 26px; border-radius: 6px; border: 0; background: transparent; color: inherit; opacity: 0.6; font-size: 13px; flex-shrink: 0; }
  .mini:hover { opacity: 1; background: rgba(127, 127, 127, 0.12); }

  .hlsw { display: flex; gap: 6px; align-items: center; }
  .hlsw .hint { margin-right: 2px; }
  .hlsw button, .palette button, .sw { width: 22px; height: 25px; border: 0; padding: 0; flex-shrink: 0; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .hlsw button[aria-pressed="true"], .palette button[aria-pressed="true"] { background-image: radial-gradient(circle, #fff 0 3px, transparent 4px); }
  .hl { display: flex; flex-direction: column; gap: 2px; }
  .hl button { display: flex; align-items: center; gap: 9px; padding: 5px 6px; border: 0; border-radius: 8px; background: transparent; color: inherit; text-align: left; }
  .hl button:hover { background: rgba(127, 127, 127, 0.1); }
  .hl .dot { width: 14px; height: 16px; flex-shrink: 0; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .hl b { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hl span { font-size: 12px; opacity: 0.65; white-space: nowrap; }

  .glist { display: flex; flex-direction: column; gap: 2px; }
  .grow { display: flex; align-items: center; gap: 9px; padding: 4px 6px; border-radius: 8px; border: 1px solid transparent; }
  .grow.active { border-color: rgba(127, 127, 127, 0.25); background: rgba(127, 127, 127, 0.07); }
  .grow .mini { opacity: 0; }
  .grow:hover .mini, .grow .mini:focus-visible { opacity: 0.6; }
  .gname { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 6px; border: 0; background: transparent; color: inherit; padding: 2px 0; text-align: left; }
  .gname b { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gname span { margin-left: auto; font-size: 12px; opacity: 0.65; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .palette { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 6px 8px 37px; }
  .addg { align-self: flex-start; border: 0; background: transparent; padding: 2px 0; font-size: 12.5px; font-weight: 600; color: var(--accent); }

  .field { height: 30px; width: 100%; box-sizing: border-box; border-radius: 7px; border: 1px solid rgba(127, 127, 127, 0.3); background: rgba(127, 127, 127, 0.06); padding: 0 10px; font: inherit; font-size: 13px; color: inherit; }
  .grow .field { height: 28px; flex: 1; min-width: 0; }
  .tray.drop { background: color-mix(in srgb, var(--accent) 9%, transparent); }
  .tlist { display: flex; flex-direction: column; gap: 6px; }
  .titem { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 9px; border: 1px solid rgba(127, 127, 127, 0.2); background: rgba(127, 127, 127, 0.05); cursor: grab; touch-action: none; user-select: none; }
  .titem .hx { width: 26px; height: 30px; flex-shrink: 0; display: grid; place-items: center; background: #b9b7b0; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
  .tt { min-width: 0; flex: 1; display: flex; flex-direction: column; }
  .tt b { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tt span { font-size: 12px; opacity: 0.65; }
  .place { flex-shrink: 0; width: 28px; height: 28px; border-radius: 7px; border: 1px solid rgba(127, 127, 127, 0.3); background: transparent; color: inherit; font-weight: 700; }
  .place:hover { background: rgba(127, 127, 127, 0.12); }
</style>
