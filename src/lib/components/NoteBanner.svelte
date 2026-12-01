<script lang="ts">
  // The banner at the top of a note (Sprint 82): an animated pattern in the
  // theme accent, with the note's title and details laid over a soft fade at
  // the bottom-left and its actions at the top-right. Each time a note opens
  // it gets a random pattern (one of four) and layout.
  import type { Snippet } from "svelte";
  import { BANNER_H, BANNER_W, bannerFor, randomSeed } from "$lib/banner";

  let { children, actions }: { children: Snippet; actions?: Snippet } = $props();

  // drawn once per mount; NoteView keys the banner on the note id, so a new
  // note (or reopening one) gets a fresh draw
  const banner = bannerFor(randomSeed());
</script>

<div class="banner" data-kind={banner.kind}>
  <svg viewBox="0 0 {BANNER_W} {BANNER_H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {#if banner.kind === "waves"}
      {#each banner.waves as w, i (i)}
        <path class="wave" d={w.d} fill="none" stroke="currentColor" stroke-width={w.width} stroke-opacity={w.opacity} stroke-linecap="round" style:--l={w.shift} style:--t="{w.secs}s" />
      {/each}
    {:else if banner.kind === "dots"}
      {#each banner.dots as d, i (i)}
        <circle class="dot" cx={d.x} cy={d.y} r="2.1" fill="currentColor" style:--d="{d.delay}ms" />
      {/each}
    {:else if banner.kind === "hex"}
      {#each banner.hexes as h, i (i)}
        <polygon class:glow={h.glow !== null} points={h.points} fill="currentColor" fill-opacity={h.opacity} style:--o={h.opacity} style:--d="{h.glow ?? 0}ms" />
      {/each}
    {:else}
      {#each banner.rings as r, i (i)}
        <path class="ring" class:rev={r.reverse} d={r.d} fill="none" stroke="currentColor" stroke-width="1.4" stroke-opacity={r.opacity} style:--cx="{banner.cx}px" style:--cy="{banner.cy}px" style:--t="{r.secs}s" />
      {/each}
    {/if}
  </svg>
  <div class="scrim"></div>

  <div class="acts">
    {@render actions?.()}
  </div>

  <div class="info">
    {@render children()}
  </div>
</div>

<style>
  .banner {
    --page: #ffffff;
    position: relative;
    height: 208px;
    overflow: hidden;
    border-radius: 16px;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 9%, var(--page));
    border: 1px solid color-mix(in srgb, var(--accent) 18%, transparent);
  }
  :global(.dark) .banner {
    --page: #0a0a0a;
    background: color-mix(in srgb, var(--accent) 16%, #161618);
  }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  /* the fade behind the title, in the page colour, so text reads over any pattern */
  .scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top,
      var(--page) 0%,
      color-mix(in srgb, var(--page) 78%, transparent) 34%,
      transparent 80%
    );
  }
  .info { position: absolute; left: 28px; right: 28px; bottom: 20px; color: #18181b; }
  :global(.dark) .info { color: #f5f5f7; }
  .acts { position: absolute; top: 12px; right: 12px; display: flex; gap: 4px; }
  .acts :global(.act) {
    width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;
    border: 0; border-radius: 8px; color: #52525b;
    background: color-mix(in srgb, var(--page) 80%, transparent); backdrop-filter: blur(6px);
    transition: color 0.15s, background 0.15s;
  }
  :global(.dark) .acts :global(.act) { color: #c4c4cb; }
  .acts :global(.act:hover) { color: var(--accent); background: var(--page); }
  .acts :global(.act.danger:hover) { color: #ef4444; }

  .wave { animation: drift var(--t) linear infinite; }
  .dot { transform-box: fill-box; transform-origin: center; animation: ripple 3.4s ease-in-out infinite; animation-delay: var(--d); }
  .glow { animation: glow 4.2s ease-in-out infinite; animation-delay: var(--d); }
  .ring { transform-origin: var(--cx) var(--cy); animation: turn var(--t) linear infinite; }
  .ring.rev { animation-direction: reverse; }
  @keyframes drift { from { transform: translateX(0); } to { transform: translateX(calc(-1px * var(--l))); } }
  @keyframes ripple { 0%, 100% { transform: scale(0.55); opacity: 0.25; } 50% { transform: scale(1.35); opacity: 0.95; } }
  @keyframes glow { 0%, 100% { fill-opacity: var(--o); } 50% { fill-opacity: 0.85; } }
  @keyframes turn { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .wave, .dot, .glow, .ring { animation: none; }
  }
</style>
