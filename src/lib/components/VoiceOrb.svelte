<script module lang="ts">
  // Only one voice note plays at a time across every orb.
  let active: { stop: () => void } | null = null;
</script>

<script lang="ts">
  // The voice-note ORB (Sprint 77): a round play button ringed by the note's
  // waveform. It "breathes" (accent pulse) until the note is first played,
  // and the ring fills clockwise with the accent as it plays.
  import { onDestroy } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import { voiceNoteSrc, type VoiceNote } from "$lib/ipc";
  import { parseSqlUtc } from "$lib/tasktime";
  import { fallbackPeaks, loadPeaks } from "$lib/voicewave";

  type Props = {
    note: VoiceNote;
    size?: "xl" | "lg" | "md" | "sm";
    /** Show the title/time label beside the orb (not on sm). */
    label?: boolean;
    /** Where the label sits relative to the orb. */
    labelSide?: "left" | "right" | "below";
    /** Optional: the label becomes a button (e.g. to list all notes). */
    onLabelClick?: () => void;
    labelHint?: string;
  };
  let { note, size = "lg", label = false, labelSide = "left", onLabelClick, labelHint = "" }: Props = $props();

  const G = {
    xl: { box: 128, btn: 68, r0: 42, min: 4, max: 20, n: 56, icon: "h-7 w-7" },
    lg: { box: 88, btn: 48, r0: 30, min: 3, max: 12, n: 40, icon: "h-5 w-5" },
    md: { box: 64, btn: 38, r0: 23, min: 2, max: 8, n: 36, icon: "h-4 w-4" },
    sm: { box: 34, btn: 22, r0: 13, min: 1.5, max: 4, n: 24, icon: "h-3 w-3" },
  } as const;
  let g = $derived(G[size]);
  let alignCls = $derived(
    labelSide === "below" ? "items-center text-center" : labelSide === "right" ? "items-start text-left" : "items-end text-right",
  );
  let c = $derived(g.box / 2);

  let src = $derived(voiceNoteSrc(note.path));
  let peaks = $state<number[]>([]);
  $effect(() => {
    const n = g.n;
    const s = src;
    peaks = fallbackPeaks(note.id, n);
    let alive = true;
    loadPeaks(s, n).then((p) => { if (alive) peaks = p; }).catch(() => {});
    return () => { alive = false; };
  });

  let playing = $state(false);
  let progress = $state(0); // 0..1
  let audio: HTMLAudioElement | null = null;
  let audioSrc = "";
  let raf = 0;

  function tick() {
    if (audio && audio.duration > 0 && Number.isFinite(audio.duration)) {
      progress = audio.currentTime / audio.duration;
    } else if (audio && note.durationMs > 0) {
      progress = Math.min(1, (audio.currentTime * 1000) / note.durationMs);
    }
    if (playing) raf = requestAnimationFrame(tick);
  }
  function stop(reset = true) {
    audio?.pause();
    playing = false;
    cancelAnimationFrame(raf);
    if (reset) { progress = 0; if (audio) audio.currentTime = 0; }
    if (active?.stop === stopHandle) active = null;
  }
  const stopHandle = () => stop(false);

  function toggle() {
    if (playing) { stop(false); return; }
    active?.stop();
    if (!audio || audioSrc !== src) {
      audio = new Audio(src);
      audioSrc = src;
      audio.onended = () => stop(true);
      audio.onerror = () => stop(true);
    }
    active = { stop: stopHandle };
    playing = true;
    void audio.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => stop(true));
    void app.markVoiceNotePlayed(note.id);
  }
  onDestroy(() => stop(false));

  let rays = $derived(
    peaks.map((p, i) => {
      const a = (i / peaks.length) * Math.PI * 2 - Math.PI / 2;
      const len = g.min + p * (g.max - g.min);
      const r1 = g.r0 + len;
      return {
        x1: c + Math.cos(a) * g.r0, y1: c + Math.sin(a) * g.r0,
        x2: c + Math.cos(a) * r1, y2: c + Math.sin(a) * r1,
        on: (i + 0.5) / peaks.length <= progress,
      };
    }),
  );

  const fmt = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  let unheard = $derived(!note.playedAt);
  let when = $derived(
    parseSqlUtc(note.createdAt)?.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) ?? "",
  );
  let sub = $derived(
    playing || progress > 0
      ? `${fmt(progress * note.durationMs)} / ${fmt(note.durationMs)}`
      : [when, note.durationMs > 0 ? fmt(note.durationMs) : ""].filter(Boolean).join(" · "),
  );
</script>

<div class="flex items-center {labelSide === 'below' ? 'flex-col-reverse gap-1.5' : labelSide === 'right' ? 'flex-row-reverse justify-end gap-3' : 'gap-3'}">
  {#if label && size !== "sm"}
    {#snippet text()}
      <span class="text-[13px] font-semibold" style="color: var(--accent,#4f46e5)">
        {unheard ? "New voice note" : "Voice note"}{labelHint ? ` ${labelHint}` : ""}
      </span>
      <span class="text-xs tabular-nums text-neutral-500 dark:text-neutral-400">{sub}</span>
    {/snippet}
    {#if onLabelClick}
      <button type="button" class="flex flex-col gap-0.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-neutral-200/50 dark:hover:bg-neutral-700/40 {alignCls}" title="Show all voice notes" onclick={onLabelClick}>
        {@render text()}
      </button>
    {:else}
      <div class="flex flex-col gap-0.5 {alignCls}">{@render text()}</div>
    {/if}
  {/if}

  <div class="relative shrink-0" style="width:{g.box}px;height:{g.box}px">
    <svg aria-hidden="true" class="absolute inset-0 text-neutral-300 dark:text-neutral-600" width={g.box} height={g.box} viewBox="0 0 {g.box} {g.box}">
      {#each rays as r, i (i)}
        <line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke-width={size === "xl" ? 2.5 : size === "lg" ? 2 : 1.5} stroke-linecap="round" style="stroke: {r.on ? 'var(--accent,#4f46e5)' : 'currentColor'}" />
      {/each}
    </svg>
    <button
      type="button"
      class="vo-btn absolute grid place-items-center rounded-full text-white shadow-md transition-transform hover:scale-105"
      class:vo-breathe={unheard && !playing}
      style="width:{g.btn}px;height:{g.btn}px;left:{c - g.btn / 2}px;top:{c - g.btn / 2}px;background:var(--accent,#4f46e5)"
      title={playing ? "Pause voice note" : `Play voice note${sub ? ` (${sub})` : ""}`}
      aria-label={playing ? "Pause voice note" : "Play voice note"}
      onclick={toggle}
    >
      {#if playing}
        <svg viewBox="0 0 20 20" fill="currentColor" class={g.icon}><rect x="5" y="4" width="3.5" height="12" rx="1"/><rect x="11.5" y="4" width="3.5" height="12" rx="1"/></svg>
      {:else}
        <!-- Play triangle: bbox x 5→17.5 (centre 11.25 of 20) — a slight right
             bias so the triangle reads optically centred in the circle. -->
        <svg viewBox="0 0 20 20" fill="currentColor" class={g.icon}><path d="M5 3.5v13a1 1 0 001.5.86l11-6.5a1 1 0 000-1.72l-11-6.5A1 1 0 005 3.5z"/></svg>
      {/if}
    </button>
  </div>
</div>

<style>
  @keyframes vo-breathe {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent, #4f46e5) 45%, transparent); }
    50% { box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent, #4f46e5) 0%, transparent); }
  }
  .vo-breathe { animation: vo-breathe 2.2s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { .vo-breathe { animation: none; } }
</style>
