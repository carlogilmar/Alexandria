<script lang="ts">
  // Sprint 86: an icon node — a tile with the user's own emoji (or a concept
  // icon) and the user's own name under it. Placed empty; clicking the tile
  // asks the editor to open the picker (`onPickIcon`), clicking the name edits it.
  import { Handle, Position, useSvelteFlow } from "@xyflow/svelte";
  import { app } from "$lib/stores/app.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import { cardAccent, darkCardFill, isDarkCard } from "$lib/cardColors";
  import { iconContent } from "$lib/blueprintElements";
  import BlueprintColorStrip from "$lib/components/BlueprintColorStrip.svelte";

  type Props = {
    id: string;
    data: {
      nodeId: number;
      title: string;
      icon: string | null;
      color: string | null;
      onPickIcon: (nodeId: number, anchor: DOMRect) => void;
    };
    selected?: boolean;
  };
  let { id, data, selected = false }: Props = $props();
  const { deleteElements } = useSvelteFlow();

  let isDark = $derived(theme.resolved === "dark");
  let accent = $derived(
    cardAccent(data.color) ?? (isDark ? "hsl(220 10% 55%)" : "hsl(220 10% 50%)"),
  );
  let content = $derived(iconContent(data.icon));
  // Dark fill (Sprint 86): the tile turns deep, a concept icon turns white.
  let tileBg = $derived(isDarkCard(data.color) ? darkCardFill(data.color, isDark) : null);
  let tile: HTMLButtonElement | undefined = $state();

  // The whole node drags (tile and name included). A press that moved is a
  // drag, so its trailing click must not open the picker or the name editor.
  let downAt: { x: number; y: number } | null = null;
  function onDown(e: PointerEvent) {
    downAt = { x: e.clientX, y: e.clientY };
  }
  function wasDrag(e: MouseEvent): boolean {
    if (!downAt) return false;
    return Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4;
  }

  let editing = $state(false);
  let draft = $state("");
  let input: HTMLInputElement | undefined = $state();
  function startEdit(e?: Event) {
    e?.stopPropagation();
    draft = data.title;
    editing = true;
    queueMicrotask(() => input?.focus());
  }
  async function commit() {
    editing = false;
    const next = draft.trim();
    if (next === data.title) return;
    await app.updateBlueprintCard(data.nodeId, next, null);
  }

  // The editor asks for the name right after an icon is picked on a new node.
  $effect(() => {
    const onAsk = (e: Event) => {
      if ((e as CustomEvent<number>).detail === data.nodeId) startEdit();
    };
    window.addEventListener("bp-icon-name", onAsk);
    return () => window.removeEventListener("bp-icon-name", onAsk);
  });
</script>

<div class="bp-icon" class:selected style:--bp-accent={accent}>
  <Handle id="t" type="source" position={Position.Top} style="background: {accent};" />
  <Handle id="r" type="source" position={Position.Right} style="background: {accent};" />
  <Handle id="b" type="source" position={Position.Bottom} style="background: {accent};" />
  <Handle id="l" type="source" position={Position.Left} style="background: {accent};" />

  <button
    bind:this={tile}
    type="button"
    class="bp-icon-tile"
    class:empty={!content}
    class:dark-tile={!!tileBg && !!content}
    style:background={content && tileBg ? tileBg : undefined}
    title={content ? "Click to change the icon · drag to move" : "Click to choose an icon · drag to move"}
    onpointerdown={onDown}
    onclick={(e) => {
      if (wasDrag(e)) return;
      e.stopPropagation();
      if (tile) data.onPickIcon(data.nodeId, tile.getBoundingClientRect());
    }}
  >
    {#if content && "svg" in content}
      <span class="bp-icon-svg">{@html content.svg}</span>
    {:else if content}
      <span class="bp-icon-emoji">{content.text}</span>
    {:else}
      ＋
    {/if}
  </button>

  {#if editing}
    <input
      bind:this={input}
      bind:value={draft}
      onblur={commit}
      onkeydown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          if (e.key === "Escape") draft = data.title;
          input?.blur();
        }
      }}
      class="bp-icon-name bp-icon-input nodrag"
      placeholder="Name"
    />
  {:else}
    <div
      class="bp-icon-name"
      class:placeholder={!data.title.trim()}
      role="textbox"
      tabindex="0"
      onpointerdown={onDown}
      onclick={(e) => {
        if (!wasDrag(e)) startEdit(e);
      }}
      onkeydown={(e) => e.key === "Enter" && startEdit(e)}
    >
      {data.title.trim() || "Name"}
    </div>
  {/if}

  <button
    type="button"
    class="bp-icon-remove nodrag"
    aria-label="Remove icon"
    title="Remove from blueprint"
    onclick={(e) => {
      e.stopPropagation();
      void deleteElements({ nodes: [{ id }] });
    }}>×</button
  >

  {#if selected}<BlueprintColorStrip nodeId={data.nodeId} color={data.color} />{/if}
</div>

<style>
  .bp-icon {
    position: relative;
    width: 100%;
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 4px 0;
    font-family: ui-sans-serif, system-ui, sans-serif;
    color: rgb(23, 23, 23);
  }
  :global(html.dark) .bp-icon {
    color: rgb(229, 229, 229);
  }
  .bp-icon-tile {
    width: 64px;
    height: 64px;
    border-radius: 16px;
    display: grid;
    place-items: center;
    padding: 0;
    cursor: grab;
    border: none;
    color: var(--bp-accent);
    background: #fff;
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.08),
      0 0 0 1px rgba(0, 0, 0, 0.08);
  }
  :global(html.dark) .bp-icon-tile {
    background: rgb(38, 38, 38);
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.4),
      0 0 0 1px rgba(255, 255, 255, 0.1);
  }
  .selected .bp-icon-tile,
  .bp-icon-tile:hover {
    box-shadow: 0 0 0 2px var(--bp-accent);
  }
  .bp-icon-tile.dark-tile {
    color: #fff;
  }
  .bp-icon-tile.empty {
    background: transparent;
    box-shadow: none;
    border: 1.5px dashed rgba(120, 120, 130, 0.7);
    color: rgba(120, 120, 130, 0.9);
    font-size: 24px;
  }
  .bp-icon-tile.empty:hover {
    border-color: var(--accent, #2563eb);
    color: var(--accent, #2563eb);
  }
  .bp-icon-emoji {
    font-size: 36px;
    line-height: 1;
    font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif;
  }
  .bp-icon-svg :global(svg) {
    width: 32px;
    height: 32px;
    display: block;
  }
  .bp-icon-name {
    max-width: 100%;
    font-size: 13px;
    font-weight: 650;
    line-height: 1.25;
    text-align: center;
    word-break: break-word;
    cursor: text;
    outline: none;
    border-bottom: 1px dashed transparent;
  }
  .bp-icon-name.placeholder {
    font-weight: 500;
    opacity: 0.45;
    border-bottom-color: currentColor;
  }
  .bp-icon-input {
    width: 100%;
    border: none;
    border-bottom: 1px solid var(--accent, #2563eb);
    background: transparent;
    color: inherit;
    font-family: inherit;
    padding: 0;
  }
  .bp-icon-remove {
    position: absolute;
    top: -4px;
    right: 18px;
    width: 18px;
    height: 18px;
    line-height: 1;
    font-size: 14px;
    font-weight: 700;
    border-radius: 50%;
    border: none;
    cursor: pointer;
    opacity: 0;
    color: rgba(0, 0, 0, 0.45);
    background: rgba(255, 255, 255, 0.9);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.1);
    transition: opacity 120ms;
    z-index: 2;
  }
  .bp-icon:hover .bp-icon-remove {
    opacity: 1;
  }
  .bp-icon-remove:hover {
    color: rgb(190, 50, 50);
  }
  :global(html.dark) .bp-icon-remove {
    color: rgba(255, 255, 255, 0.55);
    background: rgba(30, 30, 30, 0.9);
  }
</style>
