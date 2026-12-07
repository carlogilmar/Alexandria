<script lang="ts">
  // "Go to" (Sprint 82; a hover-open compass circle since Sprint 83): one accent button in the toolbar that opens every
  // destination with a label, a one-line description and its shortcut, plus
  // split view, light/dark and the sidebar colour at its foot. Replaced the
  // TopNav pill of nine unlabelled round icons.
  import { app } from "$lib/stores/app.svelte";
  import { theme, SIDEBAR_TINTS } from "$lib/stores/theme.svelte";

  type Dest = { key: string; label: string; sub: string; sc: string; d: string; go: () => void; active: (v: string) => boolean };
  const DEST: Dest[] = [
    { key: "projects", label: "Projects", sub: "Work grouped by project", sc: "⌘5", d: "M3 6.5h5l1.5 2H17v7.5H3zM3 6.5V4.5h4.5l1.5 2", go: () => app.openProjects(), active: (v) => v === "projects" || v === "project" },
    { key: "index", label: "Library", sub: "Every note, blueprint and board", sc: "", d: "M4 4h3v12H4zM8.5 4h3v12h-3zM13 5l2.8-.8 2.6 11.3-2.8.8z", go: () => app.openIndex(), active: (v) => v === "index" || v === "blueprints" || v === "feedback" },
    { key: "atlas", label: "The Atlas", sub: "Your knowledge as a map", sc: "", d: "M6 3.5l2.6 1.5v3L6 9.5 3.4 8V5zM14 3.5l2.6 1.5v3L14 9.5 11.4 8V5zM10 10.5l2.6 1.5v3L10 16.5 7.4 15v-3z", go: () => app.openAtlas(), active: (v) => v === "atlas" },
    { key: "mirror", label: "The Mirror", sub: "Everything you made, over time", sc: "", d: "M10 3v2M10 15v2M3 10h2M15 10h2M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", go: () => app.openMirror(), active: (v) => v === "mirror" },
    { key: "ledger", label: "The Ledger", sub: "Your work, week by week", sc: "⌘4", d: "M3 13h4v3H3zM8 13h4v3H8zM8 9h4v3H8zM13 13h4v3h-4zM13 9h4v3h-4zM13 5h4v3h-4z", go: () => app.openLedger(), active: (v) => v === "ledger" },
    { key: "activity", label: "Activity", sub: "Your camera check-ins", sc: "", d: "M3 7a1.5 1.5 0 0 1 1.5-1.5h2L8 4h4l1.5 1.5h2A1.5 1.5 0 0 1 17 7v7.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5zM10 8a2.75 2.75 0 1 0 0 5.5A2.75 2.75 0 0 0 10 8z", go: () => app.openActivity(), active: (v) => v === "activity" },
    { key: "passwords", label: "Passwords", sub: "The encrypted vault", sc: "", d: "M6 9V7a4 4 0 0 1 8 0v2M5 9h10v8H5z", go: () => app.openPasswords(), active: (v) => v === "passwords" },
  ];

  let open = $state(false);
  let tints = $state(false);
  let btn = $state<HTMLButtonElement>();

  // Hover opens and closes the menu (Sprint 83). A short grace period on
  // leave lets the pointer cross the gap to the menu without it closing.
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  function enter() {
    clearTimeout(leaveTimer);
    open = true;
  }
  function leave() {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(close, 220);
  }

  function go(d: Dest) {
    open = false;
    d.go();
  }
  function close() {
    open = false;
    tints = false;
  }
  function onKey(e: KeyboardEvent) {
    if (open && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      btn?.focus();
    }
  }
  const THEME_LABEL: Record<string, string> = { light: "Light", dark: "Dark", system: "System" };

  function swatch(t: (typeof SIDEBAR_TINTS)[number]): string {
    const tint = t as { hue: number | null; dark?: boolean; aurora?: string[]; fx?: string };
    if (tint.fx) return "linear-gradient(135deg, #0a1030, #7c9bff 60%, #ffd166)";
    if (tint.aurora) return `linear-gradient(135deg, ${tint.aurora.join(", ")})`;
    if (tint.dark) return tint.hue == null ? "#1c1c1e" : `hsl(${tint.hue} 32% 22%)`;
    return tint.hue == null ? "#9ca3af" : `hsl(${tint.hue} 65% 55%)`;
  }
</script>

<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="relative" onmouseenter={enter} onmouseleave={leave}>
  <button
    bind:this={btn}
    type="button"
    class="goto"
    class:open
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label="Go to"
    title="Go to"
    onclick={() => (open ? close() : enter())}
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
        <button type="button" class="fbtn" class:on={app.splitOpen} onclick={() => { app.toggleSplit(); close(); }} title="Split view">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" class="h-4 w-4"><rect x="2.5" y="4" width="15" height="12" rx="2" /><line x1="11.5" y1="4" x2="11.5" y2="16" /></svg>
          Split view
        </button>
        <button type="button" class="fbtn" onclick={() => theme.cycle()} title="Switch between light, dark and system">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" class="h-4 w-4"><path d="M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1 1M14.7 14.7l1 1M4.3 15.7l1-1M14.7 5.3l1-1" /></svg>
          {THEME_LABEL[theme.preference] ?? "Theme"}
        </button>
        <button type="button" class="fbtn" class:on={tints} onclick={() => (tints = !tints)} title="Sidebar colour (also sets the accent)">
          <span class="h-3.5 w-3.5 rounded-full" style:background="var(--accent)"></span>
          Colour
        </button>
      </div>

      {#if tints}
        <div class="tints">
          {#each SIDEBAR_TINTS as t (t.name)}
            <button type="button" class="tint" class:on={theme.sidebarTint === t.name} onclick={() => theme.setSidebarTint(t.name)} title={t.label}>
              <span class="h-4 w-4 shrink-0 rounded-full border border-black/10 dark:border-white/20" style:background={swatch(t)}></span>
              <span class="truncate">{t.label}</span>
            </button>
          {/each}
          <button type="button" class="tint surprise" onclick={() => theme.randomSidebarTint()} title="Random sidebar colour">Surprise me</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .goto {
    width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0;
    border-radius: 9999px; color: #fff; background: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent);
    transition: filter 0.15s, box-shadow 0.15s;
  }
  .goto:hover, .goto.open { filter: brightness(1.08); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 30%, transparent); }
  .needle { transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1); }
  .goto.open .needle { transform: rotate(90deg); }
  .menu {
    position: absolute; right: 0; top: calc(100% + 8px); z-index: 50; width: 440px; padding: 8px; border-radius: 14px;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16);
    animation: pop 0.14s ease-out both;
  }
  /* an invisible bridge over the gap so hovering across it keeps the menu open */
  .menu::before { content: ""; position: absolute; left: 0; right: 0; top: -10px; height: 10px; }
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
  .fbtn.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); }
  .tints { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px; max-height: 40vh; overflow-y: auto; margin-top: 6px; padding-top: 6px; border-top: 1px solid #f0f0f2; }
  :global(.dark) .tints { border-color: #2a2a2e; }
  .tint { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border: 0; border-radius: 7px; background: transparent; color: inherit; font-size: 12.5px; text-align: left; }
  .tint:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .tint.on { background: color-mix(in srgb, var(--accent) 14%, transparent); font-weight: 600; }
  .tint.surprise { grid-column: 1 / -1; justify-content: center; margin-top: 4px; border: 1px dashed #d4d4d8; color: #6b6b73; }
  @keyframes pop { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .menu, .needle { animation: none; transition: none; } }
</style>
