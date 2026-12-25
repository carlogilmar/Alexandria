<script lang="ts">
  // Sprint 86: getting around a big blueprint. One panel (⌘F):
  // - empty search → SECTIONS: every frame and header, top to bottom, to jump to
  //   (a frame zooms to fit it);
  // - typing → every element whose name / text matches.
  // ↑ ↓ move, Enter jumps, Esc closes. Must live inside the SvelteFlowProvider.
  import { useSvelteFlow } from "@xyflow/svelte";
  import { app } from "$lib/stores/app.svelte";
  import { cardAccent } from "$lib/cardColors";
  import { REF_KINDS, iconContent } from "$lib/blueprintElements";
  import type { BlueprintNode } from "$lib/ipc";

  let {
    onClose,
    onJumped,
    nodes = undefined,
    readonly = false,
  }: {
    onClose: () => void;
    onJumped: (nodeId: number) => void;
    /** The blueprint's elements; defaults to the one open in the editor. */
    nodes?: BlueprintNode[];
    /** Split view: nothing is selectable, so no "zoom to selection" hint. */
    readonly?: boolean;
  } = $props();
  let all = $derived(nodes ?? app.blueprintNodes);

  const flow = useSvelteFlow();
  let q = $state("");
  let active = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let listEl: HTMLDivElement | undefined = $state();

  $effect(() => {
    queueMicrotask(() => input?.focus());
  });

  type Item = { n: BlueprintNode; label: string; kind: string; color: string | null; icon?: string };

  function describe(n: BlueprintNode): Item {
    if (n.kind === "frame") return { n, label: n.content?.trim() || "Frame", kind: "Frame", color: null };
    if (n.kind === "title") return { n, label: n.content?.trim() || "Header", kind: "Header", color: null };
    if (n.kind === "text") return { n, label: n.content?.trim() || "Text", kind: "Text", color: null };
    if (n.kind === "comment") return { n, label: n.content?.trim() || "Comment", kind: "Comment", color: null };
    if (n.shape) return { n, label: n.title.trim() || "Shape", kind: n.shape[0].toUpperCase() + n.shape.slice(1), color: cardAccent(n.color) };
    if (n.icon !== null) {
      const c = iconContent(n.icon);
      return { n, label: n.title.trim() || "Icon", kind: "Icon", color: cardAccent(n.color), icon: c && "text" in c ? c.text : undefined };
    }
    if (n.refKind) return { n, label: n.title.trim() || "Linked item", kind: REF_KINDS[n.refKind].label, color: REF_KINDS[n.refKind].color };
    if (n.imageUrl) return { n, label: n.title.trim() || "Image", kind: "Image", color: cardAccent(n.color) };
    return { n, label: n.title.trim() || "Untitled", kind: "Card", color: cardAccent(n.color) };
  }

  let sections = $derived(
    all
      .filter((n) => n.kind === "frame" || n.kind === "title")
      .map(describe)
      .sort((a, b) => a.n.y - b.n.y || a.n.x - b.n.x),
  );
  let matches = $derived.by(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return all
      .map(describe)
      .filter((it) => {
        const hay = `${it.label} ${it.n.kind === "card" ? it.n.description : ""}`.toLowerCase();
        return hay.includes(needle);
      })
      .sort((a, b) => {
        // Name hits first, then description-only hits; top-to-bottom within.
        const an = a.label.toLowerCase().includes(needle) ? 0 : 1;
        const bn = b.label.toLowerCase().includes(needle) ? 0 : 1;
        return an - bn || a.n.y - b.n.y || a.n.x - b.n.x;
      })
      .slice(0, 50);
  });
  let items = $derived(q.trim() ? matches : sections);
  $effect(() => {
    void items.length;
    active = 0;
  });

  async function jump(it: Item) {
    const id = String(it.n.id);
    const b = flow.getNodesBounds([id]);
    if (!b || !Number.isFinite(b.width) || b.width === 0) return;
    if (it.n.kind === "frame") {
      await flow.fitBounds(b, { padding: 0.12, duration: 500 });
    } else {
      const zoom = Math.max(flow.getViewport().zoom, 0.85);
      await flow.setCenter(b.x + b.width / 2, b.y + b.height / 2, { zoom, duration: 500 });
    }
    onJumped(it.n.id);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      active = Math.min(items.length - 1, active + 1);
      scrollActive();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      active = Math.max(0, active - 1);
      scrollActive();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = items[active];
      if (it) void jump(it);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }
  function scrollActive() {
    queueMicrotask(() => listEl?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "nearest" }));
  }
  function fitAll() {
    void flow.fitView({ padding: 0.15, duration: 500 });
  }
</script>

<div class="bp-nav nowheel" role="dialog" aria-label="Find in blueprint">
  <div class="bp-nav-search">
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/></svg>
    <input bind:this={input} bind:value={q} onkeydown={onKey} placeholder="Find a card, shape, frame…" aria-label="Find" />
    <button type="button" class="x" onclick={onClose} aria-label="Close">✕</button>
  </div>

  <div class="bp-nav-head">
    <span>{q.trim() ? `${matches.length} match${matches.length === 1 ? "" : "es"}` : "Sections"}</span>
    <button type="button" onclick={fitAll} title="Fit the whole diagram (⇧1)">Fit all</button>
  </div>

  <div class="bp-nav-list" bind:this={listEl}>
    {#each items as it, i (it.n.id)}
      <button
        type="button"
        class:on={i === active}
        class:sub={!q.trim() && it.n.kind === "title"}
        onmouseenter={() => (active = i)}
        onclick={() => void jump(it)}
      >
        <span class="dot" style:background={it.color ?? "transparent"} class:hollow={!it.color}>
          {#if it.icon}{it.icon}{/if}
        </span>
        <span class="lbl">{it.label}</span>
        <span class="kind">{it.kind}</span>
      </button>
    {:else}
      <p class="empty">
        {q.trim() ? "Nothing matches" : "No frames or headers yet. Add a Frame or Header to get sections here — or type to find any element."}
      </p>
    {/each}
  </div>
  <p class="foot">↑ ↓ to move · Enter to jump · ⇧1 fit all{readonly ? "" : " · ⇧2 zoom to selection"}</p>
</div>

<style>
  .bp-nav {
    width: 320px;
    max-height: min(520px, calc(100vh - 160px));
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    border-radius: 12px;
    background: #fff;
    color: rgb(23, 23, 23);
    border: 1px solid rgba(0, 0, 0, 0.1);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
    font-family: ui-sans-serif, system-ui, sans-serif;
    overflow: hidden;
  }
  :global(html.dark) .bp-nav {
    background: rgb(28, 28, 31);
    color: rgb(229, 229, 229);
    border-color: rgba(255, 255, 255, 0.1);
  }
  .bp-nav-search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 10px 8px 12px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.07);
  }
  :global(html.dark) .bp-nav-search {
    border-bottom-color: rgba(255, 255, 255, 0.08);
  }
  .bp-nav-search svg {
    width: 16px;
    height: 16px;
    flex: none;
    opacity: 0.55;
  }
  .bp-nav-search input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: 13.5px;
    color: inherit;
    outline: none;
  }
  .x {
    border: 0;
    background: none;
    cursor: pointer;
    color: inherit;
    opacity: 0.5;
    font-size: 12px;
  }
  .bp-nav-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px 4px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgb(140, 144, 152);
  }
  .bp-nav-head button {
    border: 1px solid rgba(0, 0, 0, 0.12);
    background: none;
    border-radius: 99px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0;
    text-transform: none;
    cursor: pointer;
    color: inherit;
  }
  :global(html.dark) .bp-nav-head button {
    border-color: rgba(255, 255, 255, 0.14);
    color: rgb(229, 229, 229);
  }
  .bp-nav-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 2px 6px 6px;
  }
  .bp-nav-list button {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    padding: 6px 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    cursor: pointer;
    text-align: left;
    color: inherit;
    font-size: 13px;
  }
  .bp-nav-list button.sub {
    padding-left: 22px;
  }
  .bp-nav-list button.on {
    background: color-mix(in srgb, var(--accent, #2563eb) 12%, transparent);
  }
  .dot {
    width: 16px;
    height: 16px;
    flex: none;
    border-radius: 5px;
    display: grid;
    place-items: center;
    font-size: 11px;
    line-height: 1;
  }
  .dot.hollow {
    border: 1.5px dashed rgba(120, 120, 130, 0.6);
    box-sizing: border-box;
  }
  .lbl {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 550;
  }
  .kind {
    flex: none;
    font-size: 11px;
    color: rgb(140, 144, 152);
  }
  .empty {
    margin: 6px 8px 10px;
    font-size: 12px;
    line-height: 1.45;
    color: rgb(130, 134, 142);
  }
  .foot {
    margin: 0;
    padding: 7px 12px 9px;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
    font-size: 10.5px;
    color: rgb(140, 144, 152);
  }
  :global(html.dark) .foot {
    border-top-color: rgba(255, 255, 255, 0.08);
  }
</style>
