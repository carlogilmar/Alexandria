<script lang="ts">
  // Sprint 86: a card drawn as a diagram shape (decision · database · queue).
  // Same data as a card (title + colour), four connection points, resizable.
  import { Handle, NodeResizer, Position, useSvelteFlow } from "@xyflow/svelte";
  import { app } from "$lib/stores/app.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import { CARD_COLORS, cardAccent, darkCardFill, isDarkCard } from "$lib/cardColors";
  import { shapeGeometry } from "$lib/blueprintElements";
  import type { BlueprintShape } from "$lib/ipc";
  import BlueprintColorStrip from "$lib/components/BlueprintColorStrip.svelte";

  type Props = {
    id: string;
    data: { nodeId: number; title: string; color: string | null; shape: BlueprintShape };
    selected?: boolean;
  };
  let { id, data, selected = false }: Props = $props();
  const { deleteElements } = useSvelteFlow();

  let w = $state(160);
  let h = $state(100);
  let geo = $derived(shapeGeometry(data.shape, Math.max(w, 10), Math.max(h, 10)));

  let isDark = $derived(theme.resolved === "dark");
  let accent = $derived(
    cardAccent(data.color) ?? (isDark ? "hsl(220 10% 55%)" : "hsl(220 10% 50%)"),
  );
  let hue = $derived(CARD_COLORS.find((c) => c.name === data.color)?.hue ?? null);
  let darkFill = $derived(isDarkCard(data.color));
  let fill = $derived.by(() => {
    if (darkFill) return darkCardFill(data.color, isDark) ?? "rgb(30,30,30)";
    if (hue === null || data.color === "gray") return isDark ? "rgb(38,38,38)" : "#ffffff";
    return isDark ? `hsl(${hue} 26% 15%)` : `hsl(${hue} 75% 97%)`;
  });

  let downAt: { x: number; y: number } | null = null;
  let editing = $state(false);
  let draft = $state("");
  let input: HTMLInputElement | undefined = $state();
  function startEdit(e: MouseEvent | KeyboardEvent) {
    e.stopPropagation();
    draft = data.title;
    editing = true;
    queueMicrotask(() => {
      input?.focus();
      input?.select();
    });
  }
  async function commit() {
    editing = false;
    const next = draft.trim();
    if (!next || next === data.title) return;
    await app.updateBlueprintCard(data.nodeId, next, null);
  }
</script>

<div
  class="bp-shape"
  class:selected
  class:bp-shape-dark={darkFill}
  bind:clientWidth={w}
  bind:clientHeight={h}
  style:--bp-accent={accent}
>
  <NodeResizer
    minWidth={90}
    minHeight={50}
    isVisible={selected}
    lineClass="bp-card-resize-line"
    handleClass="bp-card-resize-handle"
    onResizeEnd={(_e, p) => void app.resizeBlueprintNode(data.nodeId, p.width, p.height)}
  />
  <Handle id="t" type="source" position={Position.Top} style="background: {accent};" />
  <Handle id="r" type="source" position={Position.Right} style="background: {accent};" />
  <Handle id="b" type="source" position={Position.Bottom} style="background: {accent};" />
  <Handle id="l" type="source" position={Position.Left} style="background: {accent};" />

  <svg class="bp-shape-svg" width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
    <path d={geo.body} fill={fill} stroke={accent} stroke-width={selected ? 2.5 : 2} />
    {#if geo.top}<path d={geo.top} fill={fill} stroke={accent} stroke-width={selected ? 2.5 : 2} />{/if}
    {#if geo.line}<path d={geo.line} fill="none" stroke={accent} stroke-width="2" opacity="0.55" />{/if}
  </svg>

  <div class="bp-shape-face" style:padding={geo.pad}>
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
        class="bp-shape-input nodrag"
        placeholder="Name"
      />
    {:else}
      <div
        class="bp-shape-title"
        role="textbox"
        tabindex="0"
        onpointerdown={(e) => (downAt = { x: e.clientX, y: e.clientY })}
        onclick={(e) => {
          // A drag that started on the name must not open the editor.
          if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4) return;
          startEdit(e);
        }}
        onkeydown={(e) => e.key === "Enter" && startEdit(e)}
      >
        {data.title.trim() || "Untitled"}
      </div>
    {/if}
  </div>

  <button
    type="button"
    class="bp-shape-remove nodrag"
    aria-label="Remove shape"
    title="Remove from blueprint"
    onclick={(e) => {
      e.stopPropagation();
      void deleteElements({ nodes: [{ id }] });
    }}>×</button
  >

  {#if selected}<BlueprintColorStrip nodeId={data.nodeId} color={data.color} />{/if}
</div>

<style>
  .bp-shape {
    position: relative;
    width: 100%;
    height: 100%;
    font-family: ui-sans-serif, system-ui, sans-serif;
    color: rgb(23, 23, 23);
  }
  :global(html.dark) .bp-shape {
    color: rgb(229, 229, 229);
  }
  .bp-shape-dark,
  :global(html.dark) .bp-shape-dark {
    color: #fff;
  }
  .bp-shape-svg {
    position: absolute;
    inset: 0;
    overflow: visible;
    filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.1));
  }
  .bp-shape-face {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    box-sizing: border-box;
  }
  .bp-shape-title,
  .bp-shape-input {
    font-size: 14px;
    font-weight: 650;
    line-height: 1.2;
    text-align: center;
    word-break: break-word;
    cursor: text;
    outline: none;
  }
  .bp-shape-input {
    width: 100%;
    border: none;
    background: transparent;
    color: inherit;
    font-family: inherit;
    padding: 0;
  }
  .bp-shape-remove {
    position: absolute;
    top: -6px;
    right: -6px;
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
  .bp-shape:hover .bp-shape-remove {
    opacity: 1;
  }
  .bp-shape-remove:hover {
    color: rgb(190, 50, 50);
  }
  :global(html.dark) .bp-shape-remove {
    color: rgba(255, 255, 255, 0.55);
    background: rgba(30, 30, 30, 0.9);
  }
</style>
