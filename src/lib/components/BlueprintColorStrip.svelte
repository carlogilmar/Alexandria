<script lang="ts">
  // The colour strip that floats above a selected Blueprint element (Sprint 86:
  // shared by the shape and icon nodes; BlueprintCardNode keeps its own copy).
  import { app } from "$lib/stores/app.svelte";
  import { CARD_COLORS, cardAccent } from "$lib/cardColors";

  let { nodeId, color }: { nodeId: number; color: string | null } = $props();

  function pick(e: MouseEvent, name: string | null) {
    e.stopPropagation();
    void app.setBlueprintCardColor(nodeId, name);
  }
</script>

<div class="bp-strip nodrag bp-card-colors">
  {#each CARD_COLORS as c (c.name)}
    <button
      type="button"
      class="dot"
      class:active={color === c.name}
      style:background={cardAccent(c.name)}
      title={c.name}
      aria-label={`Color: ${c.name}`}
      onclick={(e) => pick(e, color === c.name ? null : c.name)}
    ></button>
  {/each}
  <button type="button" class="dot clear" title="No color" aria-label="Clear color" onclick={(e) => pick(e, null)}>
    ×
  </button>
</div>

<style>
  .bp-strip {
    position: absolute;
    top: -34px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 4px;
    padding: 5px 6px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.95);
    box-shadow:
      0 2px 8px rgba(0, 0, 0, 0.12),
      0 0 0 1px rgba(0, 0, 0, 0.08);
    z-index: 5;
  }
  :global(html.dark) .bp-strip {
    background: rgba(23, 23, 23, 0.95);
    box-shadow:
      0 2px 8px rgba(0, 0, 0, 0.5),
      0 0 0 1px rgba(255, 255, 255, 0.12);
  }
  .dot {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 1px solid rgba(0, 0, 0, 0.15);
    cursor: pointer;
    padding: 0;
    transition: transform 100ms;
  }
  .dot:hover {
    transform: scale(1.2);
  }
  .dot.active {
    outline: 2px solid rgba(0, 0, 0, 0.55);
    outline-offset: 1px;
  }
  :global(html.dark) .dot.active {
    outline-color: rgba(255, 255, 255, 0.7);
  }
  .clear {
    background: transparent;
    color: rgba(0, 0, 0, 0.5);
    font-size: 12px;
    font-weight: 700;
    line-height: 1;
  }
  :global(html.dark) .clear {
    color: rgba(255, 255, 255, 0.5);
  }
</style>
