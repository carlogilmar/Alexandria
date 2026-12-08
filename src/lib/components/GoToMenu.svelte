<script lang="ts">
  // "Go to" (Sprint 82; a hover-open compass circle since Sprint 83): one accent button in the toolbar that opens every
  // destination with a label, a one-line description and its shortcut, plus
  // split view, light/dark and the sidebar colour at its foot. Replaced the
  // TopNav pill of nine unlabelled round icons.
  import { app } from "$lib/stores/app.svelte";
  import { theme, SIDEBAR_TINTS, inDarkWindow } from "$lib/stores/theme.svelte";

  type Dest = { key: string; label: string; sub: string; sc: string; d: string; go: () => void; active: (v: string) => boolean };
  const DEST: Dest[] = [
    { key: "projects", label: "Projects", sub: "Work grouped by project", sc: "⌘5", d: "M3 6.5h5l1.5 2H17v7.5H3zM3 6.5V4.5h4.5l1.5 2", go: () => app.openProjects(), active: (v) => v === "projects" || v === "project" },
    { key: "atlas", label: "The Atlas", sub: "Your knowledge as a map", sc: "", d: "M6 3.5l2.6 1.5v3L6 9.5 3.4 8V5zM14 3.5l2.6 1.5v3L14 9.5 11.4 8V5zM10 10.5l2.6 1.5v3L10 16.5 7.4 15v-3z", go: () => app.openAtlas(), active: (v) => v === "atlas" },
    { key: "mirror", label: "The Mirror", sub: "Everything you made, over time", sc: "", d: "M10 3v2M10 15v2M3 10h2M15 10h2M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", go: () => app.openMirror(), active: (v) => v === "mirror" },
    { key: "ledger", label: "The Ledger", sub: "Your work, week by week", sc: "⌘4", d: "M3 13h4v3H3zM8 13h4v3H8zM8 9h4v3H8zM13 13h4v3h-4zM13 9h4v3h-4zM13 5h4v3h-4z", go: () => app.openLedger(), active: (v) => v === "ledger" },
    { key: "activity", label: "Activity", sub: "Your camera check-ins", sc: "", d: "M3 7a1.5 1.5 0 0 1 1.5-1.5h2L8 4h4l1.5 1.5h2A1.5 1.5 0 0 1 17 7v7.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5zM10 8a2.75 2.75 0 1 0 0 5.5A2.75 2.75 0 0 0 10 8z", go: () => app.openActivity(), active: (v) => v === "activity" },
    { key: "passwords", label: "Passwords", sub: "The encrypted vault", sc: "", d: "M6 9V7a4 4 0 0 1 8 0v2M5 9h10v8H5z", go: () => app.openPasswords(), active: (v) => v === "passwords" },
  ];

  let open = $state(false);
  let tints = $state(false);
  // Dark mode panel: On, or a schedule. Choosing Scheduled only opens the time
  // fields; nothing changes until "Start schedule" (so half-set times never
  // flip the app dark by surprise). The preview says if it would go dark now.
  let darkPanel = $state(false);
  let schedOpen = $state(false);
  let fromDraft = $state("16:00");
  let toDraft = $state("07:00");
  function openSchedule() {
    fromDraft = theme.darkFrom;
    toDraft = theme.darkTo;
    schedOpen = true;
  }
  function startSchedule() {
    theme.setDarkSchedule(fromDraft || "16:00", toDraft || "07:00");
    theme.setDarkSetting("scheduled");
  }
  let draftChanged = $derived(fromDraft !== theme.darkFrom || toDraft !== theme.darkTo);
  let wouldBeDark = $derived(inDarkWindow(fromDraft, toDraft));
  // "16:00" → "4:00 PM" (the note spells the schedule out, so noon vs midnight is obvious)
  function clock(hm: string): string {
    const [h, m] = hm.split(":").map(Number);
    const d = new Date();
    d.setHours(h || 0, m || 0, 0, 0);
    const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return h === 12 && !m ? `${t} (noon)` : h === 0 && !m ? `${t} (midnight)` : t;
  }
  let btn = $state<HTMLButtonElement>();

  // Hover opens the menu (Sprint 83). Easier to keep open (Sprint 84): a
  // bigger button with an invisible hover pad, a longer grace period on leave,
  // and once you CLICK (the button or anything in the menu) it stays open
  // until you click outside, press Esc or pick something.
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let sticky = $state(false);
  let wrap = $state<HTMLElement>();
  function enter() {
    clearTimeout(leaveTimer);
    open = true;
  }
  function leave() {
    clearTimeout(leaveTimer);
    if (sticky) return;
    leaveTimer = setTimeout(close, 500);
  }
  function onWindowDown(e: PointerEvent) {
    if (open && wrap && !wrap.contains(e.target as Node)) close();
  }

  function go(d: Dest) {
    close();
    d.go();
  }
  function close() {
    open = false;
    sticky = false;
    tints = false;
    darkPanel = false;
    schedOpen = false;
  }
  function onKey(e: KeyboardEvent) {
    if (open && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      btn?.focus();
    }
  }

  function swatch(t: (typeof SIDEBAR_TINTS)[number]): string {
    const tint = t as { hue: number | null; dark?: boolean; fx?: string; accent?: string; accent2?: string; base?: string };
    if (tint.fx && tint.accent2) return `linear-gradient(135deg, ${tint.base ?? "#0a1030"} 30%, ${tint.accent} 30% 65%, ${tint.accent2} 65%)`;
    if (tint.fx) return `linear-gradient(135deg, #0a1030 35%, ${tint.accent ?? "#7c9bff"})`;
    if (tint.dark) return tint.hue == null ? "#1c1c1e" : `hsl(${tint.hue} 32% 22%)`;
    return tint.hue == null ? "#9ca3af" : `hsl(${tint.hue} 65% 55%)`;
  }
</script>

<svelte:window onkeydown={onKey} onpointerdown={onWindowDown} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="hit relative" bind:this={wrap} onmouseenter={enter} onmouseleave={leave} onpointerdown={() => (sticky = true)}>
  <button
    bind:this={btn}
    type="button"
    class="goto"
    class:open
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label="Go to"
    title="Go to"
    onclick={() => { if (open && sticky) close(); else { enter(); sticky = true; } }}
  >
    <!-- compass -->
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" class="needle h-[18px] w-[18px]">
      <circle cx="10" cy="10" r="7.25" />
      <path d="M12.9 7.1 11.1 11.1 7.1 12.9 8.9 8.9z" fill="currentColor" />
    </svg>
  </button>

  {#if open}
    <div class="menu" role="menu">
      <div class="grid grid-cols-2 gap-1">
        {#each DEST as d (d.key)}
          {@const on = d.active(app.view)}
          <button type="button" role="menuitem" class="item" class:on onclick={() => go(d)}>
            <span class="tile">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d={d.d} /></svg>
            </span>
            <span class="flex min-w-0 flex-col">
              <span class="text-[13px] font-semibold">{d.label} {#if d.sc}<span class="ml-0.5 text-[11px] font-medium text-neutral-400">{d.sc}</span>{/if}</span>
              <span class="truncate text-[11.5px] text-neutral-500 dark:text-neutral-400">{d.sub}</span>
            </span>
          </button>
        {/each}
      </div>

      <div class="foot">
        <button type="button" class="fbtn" class:on={darkPanel || theme.darkMode} aria-expanded={darkPanel} onclick={() => { darkPanel = !darkPanel; tints = false; }} title="Dark mode: off, on, or on a schedule">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5z" /></svg>
          Dark
        </button>
        <button type="button" class="fbtn" class:on={tints} onclick={() => { tints = !tints; darkPanel = false; }} title={theme.darkMode ? "Pick a theme to leave Dark mode" : "Theme: the sidebar and the app's colours"}>
          <span class="h-3.5 w-3.5 rounded-full" style:background="var(--accent)"></span>
          Theme
        </button>
      </div>

      {#if darkPanel}
        <div class="dark-panel">
          <div class="seg" role="radiogroup" aria-label="Dark mode">
            <button type="button" role="radio" aria-checked={theme.darkSetting === "on"} class:on={theme.darkSetting === "on"} title={theme.darkSetting === "on" ? "Click again to turn it off" : "Turn Dark mode on now"} onclick={() => { schedOpen = false; theme.setDarkSetting(theme.darkSetting === "on" ? "off" : "on"); }}>On</button>
            <button type="button" role="radio" aria-checked={theme.darkSetting === "scheduled" || schedOpen} class:on={theme.darkSetting === "scheduled" || schedOpen} onclick={openSchedule}>Scheduled</button>
          </div>
          {#if schedOpen || theme.darkSetting === "scheduled"}
            <div class="sched">
              <label>From <input type="time" bind:value={fromDraft} onfocus={() => (schedOpen = true)} /></label>
              <label>to <input type="time" bind:value={toDraft} onfocus={() => (schedOpen = true)} /></label>
            </div>
            <p class="dark-note">
              Dark from {clock(fromDraft || "16:00")} to {clock(toDraft || "07:00")}{(toDraft || "07:00") <= (fromDraft || "16:00") ? " the next day" : ""}.
              {#if theme.darkSetting === "scheduled" && !draftChanged}
                {theme.darkMode ? "It's dark now." : theme.darkPausedUntil > Date.now() ? "Paused for today (you picked a theme)." : "It's light now."}
              {:else if wouldBeDark}
                <b class="warn">That window includes right now, so the app would go dark straight away.</b>
              {:else}
                It stays light until {clock(fromDraft || "16:00")}.
              {/if}
            </p>
            <div class="flex items-center gap-3">
              {#if theme.darkSetting !== "scheduled"}
                <button type="button" class="sbtn" onclick={startSchedule}>Start schedule</button>
                <button type="button" class="slink" onclick={() => (schedOpen = false)}>Cancel</button>
              {:else}
                {#if draftChanged}<button type="button" class="sbtn" onclick={startSchedule}>Save times</button>{/if}
                <button type="button" class="slink" onclick={() => { schedOpen = false; theme.setDarkSetting("off"); }}>Stop schedule</button>
              {/if}
            </div>
          {:else}
            <p class="dark-note">
              {theme.darkSetting === "on" ? "The whole app is black. Pick any theme to leave it." : "Turn it on now, or schedule it for later."}
            </p>
          {/if}
        </div>
      {/if}

      {#if tints}
        <div class="tints">
          {#each SIDEBAR_TINTS as t (t.name)}
            <button type="button" class="tint" class:on={!theme.darkMode && theme.sidebarTint === t.name} onclick={() => theme.setSidebarTint(t.name)} title={t.label}>
              <span class="h-4 w-4 shrink-0 rounded-full border border-black/10 dark:border-white/20" style:background={swatch(t)}></span>
              <span class="truncate">{t.label}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .goto {
    width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0;
    border-radius: 9999px; color: #fff; background: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent);
    transition: filter 0.15s, box-shadow 0.15s;
  }
  .goto:hover, .goto.open { filter: brightness(1.08); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 30%, transparent); }
  .needle { transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1); }
  .goto.open .needle { transform: rotate(90deg); }
  .menu {
    position: absolute; right: 6px; top: calc(100% + 2px); z-index: 50; width: 440px; padding: 8px; border-radius: 14px;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16);
    animation: pop 0.14s ease-out both;
  }
  /* an invisible bridge over the gap so hovering across it keeps the menu open */
  .menu::before { content: ""; position: absolute; left: 0; right: 0; top: -16px; height: 16px; }
  /* an invisible pad around the button: easier to land on, same layout */
  .hit { padding: 6px; margin: -6px; }
  :global(.dark) .menu { background: #18181b; border-color: #2e2e33; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5); }
  .item {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 9px; text-align: left;
    background: transparent; color: inherit;
  }
  .item:hover, .item:focus-visible { background: color-mix(in srgb, var(--accent) 8%, transparent); outline: none; }
  .item.on { background: color-mix(in srgb, var(--accent) 13%, transparent); }
  .tile {
    width: 32px; height: 32px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 9px;
    color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent);
  }
  .item.on .tile { color: #fff; background: var(--accent); }
  .foot { display: flex; gap: 6px; margin-top: 6px; padding-top: 8px; border-top: 1px solid #f0f0f2; }
  :global(.dark) .foot { border-color: #2a2a2e; }
  .fbtn {
    flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 32px; border: 0; border-radius: 8px;
    font-size: 12.5px; font-weight: 600; color: #52525b; background: #f4f4f5;
  }
  :global(.dark) .fbtn { color: #c4c4cb; background: #232326; }
  .fbtn:hover { color: var(--accent); }
  .fbtn:disabled { opacity: 0.45; cursor: not-allowed; }
  .dark-panel { display: flex; flex-direction: column; gap: 8px; padding: 10px 8px 4px; }
  .seg { display: inline-flex; align-self: flex-start; padding: 3px; gap: 2px; border-radius: 9px; background: #f4f4f5; }
  :global(.dark) .seg { background: #232326; }
  .seg button { padding: 5px 12px; border-radius: 7px; font-size: 12.5px; font-weight: 600; color: #71717a; }
  .seg button.on { background: #fff; color: #18181b; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1); }
  :global(.dark) .seg button.on { background: #3f3f46; color: #f4f4f5; }
  .sched { display: flex; gap: 12px; font-size: 12.5px; color: #52525b; }
  :global(.dark) .sched { color: #a1a1aa; }
  .sched label { display: inline-flex; align-items: center; gap: 6px; }
  .sched input { height: 28px; padding: 0 6px; border-radius: 7px; border: 1px solid #e4e4e7; background: #fff; color: inherit; font-size: 12.5px; }
  :global(.dark) .sched input { background: #18181b; border-color: #3f3f46; color-scheme: dark; }
  .dark-note { margin: 0; font-size: 11.5px; color: #a1a1aa; }
  .dark-note .warn { font-weight: 600; color: #c2410c; }
  :global(.dark) .dark-note .warn { color: #fdba74; }
  .sbtn { height: 28px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; font-weight: 600; color: #fff; background: var(--accent); }
  .sbtn:hover { filter: brightness(1.08); }
  .slink { font-size: 12px; color: #71717a; }
  .slink:hover { color: var(--accent); }
  .fbtn:disabled:hover { color: inherit; }
  .fbtn.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); }
  .tints { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px; max-height: 40vh; overflow-y: auto; margin-top: 6px; padding-top: 6px; border-top: 1px solid #f0f0f2; }
  :global(.dark) .tints { border-color: #2a2a2e; }
  .tint { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border: 0; border-radius: 7px; background: transparent; color: inherit; font-size: 12.5px; text-align: left; }
  .tint:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .tint.on { background: color-mix(in srgb, var(--accent) 14%, transparent); font-weight: 600; }
  @keyframes pop { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .menu, .needle { animation: none; transition: none; } }
</style>
