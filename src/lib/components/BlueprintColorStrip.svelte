<script lang="ts">
  // The colour strip that floats above a selected Blueprint element (Sprint 86:
  // shared by cards, shapes and icon nodes). Row 1: light tints; row 2: dark
  // fills with white text.
  import { app } from "$lib/stores/app.svelte";
  import { CARD_COLORS, DARK_CARD_COLORS, cardAccent, darkCardFill } from "$lib/cardColors";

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
  {#each DARK_CARD_COLORS as c (c.name)}
    <button
      type="button"
      class="dot darkdot"
      class:active={color === c.name}
      style:background={darkCardFill(c.name)}
      style:--ring={cardAccent(c.name)}
      title="{c.label} (dark, white text)"
      aria-label={`Dark color: ${c.label}`}
      onclick={(e) => pick(e, color === c.name ? null : c.name)}
    ></button>
  {/each}
</div>

<style>
  .bp-strip {
    position: absolute;
    top: -55px;
    left: 50%;
    transform: translateX(-50%);
    display: grid;
    grid-template-columns: repeat(10, 16px);
    gap: 5px 4px;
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
  /* Dark fills: a bright inner ring in the card's accent, like the card. */
  .darkdot {
    border-color: transparent;
    box-shadow: inset 0 0 0 2px var(--ring);
  }
  :global(html.dark) .darkdot {
    box-shadow:
      inset 0 0 0 2px var(--ring),
      0 0 0 1px rgba(255, 255, 255, 0.2);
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
