<script lang="ts">
  // Full-screen image viewer. Opened by the corner expand button on any
  // markdown image (the "md-image-zoom" window event from markdownit.ts).
  // Wheel / pinch zooms at the cursor, drag pans, double-click flips between
  // "fit" and 100 %, Esc or a click on the backdrop closes.
  import { fade } from "svelte/transition";

  let src = $state<string | null>(null);
  let alt = $state("");
  let natW = $state(0);
  let natH = $state(0);
  let scale = $state(1);
  let tx = $state(0);
  let ty = $state(0);
  let stage = $state<HTMLDivElement>();
  let panning = $state(false);
  let drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;

  const MIN = 0.1;
  const MAX = 8;

  $effect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent<{ src: string; alt: string }>).detail;
      if (!d?.src) return;
      natW = natH = 0;
      alt = d.alt ?? "";
      src = d.src;
    };
    window.addEventListener("md-image-zoom", open);
    return () => window.removeEventListener("md-image-zoom", open);
  });

  function close() {
    src = null;
  }

  function fitScale() {
    if (!stage || !natW) return 1;
    const r = stage.getBoundingClientRect();
    return Math.min(1, (r.width - 64) / natW, (r.height - 64) / natH);
  }
  function fit() {
    scale = fitScale();
    tx = ty = 0;
  }
  function onLoad(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    natW = img.naturalWidth;
    natH = img.naturalHeight;
    fit();
  }

  // Zoom keeping the point under (cx, cy) (relative to the stage centre) still.
  function zoomTo(next: number, cx = 0, cy = 0) {
    const s = Math.min(MAX, Math.max(MIN, next));
    const k = s / scale;
    tx = cx - (cx - tx) * k;
    ty = cy - (cy - ty) * k;
    scale = s;
  }
  function centreOffset(e: { clientX: number; clientY: number }) {
    const r = stage!.getBoundingClientRect();
    return [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)] as const;
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const [cx, cy] = centreOffset(e);
    // trackpad pinch arrives as ctrl+wheel with small deltas
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
    zoomTo(scale * f, cx, cy);
  }
  function onDown(e: PointerEvent) {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, tx, ty, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    panning = true;
    tx = drag.tx + dx;
    ty = drag.ty + dy;
  }
  function onUp(e: PointerEvent) {
    const d = drag;
    drag = null;
    panning = false;
    // A plain click (no drag) never closes — it zooms: in at the clicked spot
    // when the image is fitted, back to fit otherwise.
    if (d && !d.moved) clickZoom(e);
  }
  let fitted = $derived(Math.abs(scale - fitScale()) < 0.005);
  function clickZoom(e: { clientX: number; clientY: number }) {
    if (!fitted) return fit();
    const [cx, cy] = centreOffset(e);
    zoomTo(Math.min(MAX, Math.max(1, scale * 2.5)), cx, cy);
  }

  function onKey(e: KeyboardEvent) {
    if (!src) return;
    const handled = ["Escape", "+", "=", "-", "0", "1"];
    if (!handled.includes(e.key) || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (e.key === "+" || e.key === "=") zoomTo(scale * 1.25);
    else if (e.key === "-") zoomTo(scale / 1.25);
    else if (e.key === "0") fit();
    else zoomTo(1);
  }
</script>

<svelte:window onkeydowncapture={onKey} onresize={() => src && fit()} />

{#if src}
  <div class="viewer" transition:fade={{ duration: 120 }} role="dialog" aria-modal="true" aria-label="Image viewer">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      bind:this={stage}
      class="stage"
      class:grabbing={panning}
      class:zoomed={!fitted}
      onwheel={onWheel}
      onpointerdown={onDown}
      onpointermove={onMove}
      onpointerup={onUp}
    >
      <img
        {src}
        {alt}
        draggable="false"
        onload={onLoad}
        style:transform="translate(-50%, -50%) translate({tx}px, {ty}px) scale({scale})"
        style:width={natW ? `${natW}px` : undefined}
        style:height={natH ? `${natH}px` : undefined}
      />
    </div>

    <div class="bar">
      <button type="button" title="Zoom out (−)" onclick={() => zoomTo(scale / 1.25)}>−</button>
      <span class="pct">{Math.round(scale * 100)}%</span>
      <button type="button" title="Zoom in (+)" onclick={() => zoomTo(scale * 1.25)}>+</button>
      <span class="sep"></span>
      <button type="button" class="txt" title="Fit to screen (0)" onclick={fit}>Fit</button>
      <button type="button" class="txt" title="Actual size (1)" onclick={() => zoomTo(1)}>100%</button>
      <span class="sep"></span>
      <span class="hint">{fitted ? "Click to zoom in" : "Click to fit · drag to move"}</span>
    </div>

    <button type="button" class="close" title="Close (Esc)" onclick={close}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
      <span>Close</span><kbd>Esc</kbd>
    </button>
    {#if alt}<p class="caption">{alt}</p>{/if}
  </div>
{/if}

<style>
  .viewer { position: fixed; inset: 0; z-index: 90; background: rgb(10 10 12 / 0.92); }
  .stage {
    position: absolute; inset: 0; overflow: hidden;
    cursor: zoom-in; touch-action: none; user-select: none;
  }
  .stage.zoomed { cursor: zoom-out; }
  .stage.grabbing { cursor: grabbing; }
  .stage img {
    position: absolute; left: 50%; top: 50%; max-width: none; transform-origin: center;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.5); border-radius: 4px; background: #fff;
    image-rendering: auto;
  }
  .bar {
    position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%);
    display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 999px;
    background: rgb(30 30 34 / 0.9); border: 1px solid rgb(255 255 255 / 0.1); color: #f4f4f5;
    font-size: 13px;
  }
  .bar button {
    min-width: 30px; height: 30px; padding: 0 8px; border-radius: 999px; font-size: 17px; line-height: 1;
    color: inherit; background: transparent; cursor: pointer;
  }
  .bar button.txt { font-size: 12.5px; font-weight: 600; }
  .bar button:hover { background: rgb(255 255 255 / 0.12); }
  .hint { padding: 0 8px 0 2px; color: #a1a1aa; font-size: 12px; white-space: nowrap; }
  .pct { min-width: 46px; text-align: center; font-variant-numeric: tabular-nums; color: #d4d4d8; }
  .sep { width: 1px; height: 18px; margin: 0 4px; background: rgb(255 255 255 / 0.15); }
  .close {
    position: absolute; top: 16px; right: 16px; display: flex; align-items: center; gap: 7px;
    height: 38px; padding: 0 10px 0 12px; border-radius: 999px; color: #fff; cursor: pointer; font-size: 13px; font-weight: 600;
    background: rgb(30 30 34 / 0.9); border: 1px solid rgb(255 255 255 / 0.12);
  }
  .close kbd {
    padding: 1px 6px; border-radius: 5px; font: inherit; font-size: 11px; font-weight: 500;
    color: #d4d4d8; background: rgb(255 255 255 / 0.1);
  }
  .close:hover { background: var(--accent, #2563eb); }
  .close svg { width: 16px; height: 16px; }
  .caption {
    position: absolute; top: 24px; left: 50%; transform: translateX(-50%); max-width: 60%;
    margin: 0; color: #d4d4d8; font-size: 13px; text-align: center;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none;
  }
</style>
