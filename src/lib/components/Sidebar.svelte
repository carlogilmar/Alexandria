<script lang="ts">
  import { flip } from "svelte/animate";
  import { app, todayIso } from "$lib/stores/app.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import TagBadges from "$lib/components/TagBadges.svelte";
  import SidebarFx from "$lib/components/SidebarFx.svelte";
  import TaskQuickAdd from "$lib/components/TaskQuickAdd.svelte";
  import { reveal } from "$lib/anim";

  let query = $state("");
  let searchInput: HTMLInputElement | undefined = $state();
  let logoFailed = $state(false);

  // Editable app-brand label (Sprint 31).
  let editingBrand = $state(false);
  let brandDraft = $state("");
  let brandInput: HTMLInputElement | undefined = $state();

  function startBrandEdit() {
    brandDraft = theme.brandLabel;
    editingBrand = true;
    queueMicrotask(() => {
      brandInput?.focus();
      brandInput?.select();
    });
  }
  function commitBrandEdit() {
    if (!editingBrand) return;
    editingBrand = false;
    theme.setBrandLabel(brandDraft);
  }
  function onBrandKey(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commitBrandEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      editingBrand = false;
    }
  }


  // Debounced search
  $effect(() => {
    const q = query.trim();
    if (q.length === 0) {
      app.clearSearch();
      return;
    }
    const timer = setTimeout(() => app.runSearch(q), 150);
    return () => clearTimeout(timer);
  });

  export function focus() {
    searchInput?.focus();
    searchInput?.select();
  }
  let isSearching = $derived(query.trim().length > 0);

  // ----- Today's-list quick access (unchanged detection) -----
  let today = $state(todayIso());
  $effect(() => {
    const sync = () => {
      const now = todayIso();
      if (now !== today) today = now;
    };
    const interval = setInterval(sync, 30_000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  });
  let todaysList = $derived.by(() => {
    const candidates = app.lists.filter((l) => l.date === today && !l.archived);
    if (candidates.length === 0) return null;
    return candidates.reduce((a, b) => (b.id < a.id ? b : a));
  });

  // ----- Unified Pinned list (Sprint 49) -----
  type PinKind = "note" | "blueprint" | "board" | "project";
  type Pin = {
    key: string;
    kind: PinKind;
    id: number;
    title: string;
    meta: string;
    hue: number;
    badge: boolean;
    selected: boolean;
    color?: string; // projects: their own colour instead of a kind hue
  };
  const ICON: Record<PinKind, string> = {
    note: '<path d="M5 3h7l3 3v11H5z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 8h5M8 11h5M8 14h3" stroke="currentColor" stroke-width="1.5"/>',
    blueprint: '<rect x="3" y="3" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="12" y="12" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 5.5h4v6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    project: '<path d="M3 6.5h5l1.5 2H17v7.5H3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 6.5V4.5h4.5l1.5 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    board: '<rect x="3" y="3" width="4" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="8.5" y="3" width="4" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="14" y="3" width="3.5" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  };

  let allPins = $derived<Pin[]>([
    ...app.notes.filter((n) => n.pinned && !n.archived).map((n) => ({ key: `note:${n.id}`, kind: "note" as const, id: n.id, title: n.title, meta: n.date.slice(5), hue: 217, badge: false, selected: app.view === "note" && app.selectedNote?.id === n.id })),
    ...app.blueprints.filter((b) => b.pinned && !b.archived).map((b) => ({ key: `blueprint:${b.id}`, kind: "blueprint" as const, id: b.id, title: b.title, meta: "", hue: 200, badge: false, selected: app.view === "blueprint" && app.selectedBlueprint?.id === b.id })),
    ...app.feedbackBoards.filter((b) => b.pinned && !b.archived).map((b) => ({ key: `board:${b.id}`, kind: "board" as const, id: b.id, title: b.title, meta: "", hue: 350, badge: true, selected: app.view === "feedback-board" && app.selectedFeedbackBoardId === b.id })),
    ...app.projects.filter((p) => p.pinned).map((p) => ({ key: `project:${p.id}`, kind: "project" as const, id: p.id, title: p.name, meta: "", hue: 0, color: p.color, badge: false, selected: app.view === "project" && app.selectedProjectId === p.id })),
  ]);
  let pinMap = $derived(new Map(allPins.map((p) => [p.key, p])));
  let baseOrder = $derived(
    [...allPins]
      .sort((a, b) => {
        const pa = app.pinOrder[a.key] ?? Infinity;
        const pb = app.pinOrder[b.key] ?? Infinity;
        return pa !== pb ? pa - pb : a.key < b.key ? -1 : 1;
      })
      .map((p) => p.key),
  );

  // Local display order — mirrors baseOrder except during an active drag.
  let order = $state<string[]>([]);
  $effect(() => {
    if (dragKey === null) order = baseOrder;
  });
  let pinsToRender = $derived(order.map((k) => pinMap.get(k)).filter((p): p is Pin => !!p));

  function openPin(p: Pin) {
    if (p.kind === "note") app.selectNote(p.id);
    else if (p.kind === "blueprint") app.openBlueprint(p.id);
    else if (p.kind === "project") app.openProject(p.id);
    else app.openFeedbackBoard(p.id);
  }
  function unpin(p: Pin) {
    if (p.kind === "note") app.setNotePinnedById(p.id, false);
    else if (p.kind === "blueprint") app.setBlueprintPinned(p.id, false);
    else if (p.kind === "project") app.setProjectPinned(p.id, false);
    else app.setFeedbackBoardPinned(p.id, false);
  }

  // ----- Pointer-based drag reorder (HTML5 DnD is unreliable in WKWebView) -----
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flipDur = reduced ? 0 : 200;
  let listEl: HTMLElement | undefined = $state();
  let dragKey = $state<string | null>(null);
  let potentialKey: string | null = null;
  let startX = 0;
  let startY = 0;

  function reorderFromPointer(clientY: number) {
    if (!listEl || dragKey === null) return;
    const rows = Array.from(listEl.querySelectorAll<HTMLElement>("[data-pin-key]"));
    let above = 0;
    for (const row of rows) {
      if (row.dataset.pinKey === dragKey) continue;
      const r = row.getBoundingClientRect();
      if (r.top + r.height / 2 < clientY) above++;
    }
    const without = order.filter((k) => k !== dragKey);
    const target = Math.max(0, Math.min(without.length, above));
    const next = [...without.slice(0, target), dragKey, ...without.slice(target)];
    if (next.length !== order.length || next.some((k, i) => k !== order[i])) order = next;
  }
  function rowDown(e: PointerEvent, key: string) {
    if (e.button !== 0) return;
    potentialKey = key;
    startX = e.clientX;
    startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function rowMove(e: PointerEvent) {
    if (potentialKey === null) return;
    if (dragKey === null) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
      dragKey = potentialKey;
    }
    reorderFromPointer(e.clientY);
  }
  function rowUp(e: PointerEvent) {
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    if (dragKey !== null) {
      void app.reorderPins(order);
      dragKey = null;
    } else if (potentialKey !== null) {
      const p = pinMap.get(potentialKey);
      if (p) openPin(p);
    }
    potentialKey = null;
  }
  function rowKey(e: KeyboardEvent, p: Pin) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPin(p);
    }
  }
</script>

<aside
  class="relative isolate flex h-screen w-60 shrink-0 flex-col overflow-hidden border-r px-3 pb-2 pt-12"
  class:fx-bauhaus={theme.sidebarFx === "bauhaus"}
  class:fx-ripple={theme.sidebarFx === "ripple" || theme.sidebarFx === "bauhaus-night"}
  class:dark={theme.isSidebarDark}
  style="background-color: var(--sidebar-bg); border-color: var(--sidebar-border);"
  data-tauri-drag-region
>
  {#if theme.sidebarFx}
    {#key theme.sidebarFx}
      <SidebarFx fx={theme.sidebarFx} />
    {/key}
  {/if}

  <div class="relative mb-3 flex flex-col items-center pt-0.5" use:reveal={{ delay: 30 }}>
    <button type="button" onclick={() => app.goHome(true)} aria-label={app.weekOpenCount > 0 ? `Go to home — ${app.weekOpenCount} open this week` : "Go to home — today"} class="flex flex-col items-center gap-2 rounded-xl px-4 py-1.5 transition-colors hover:bg-neutral-200/30 dark:hover:bg-neutral-700/25">
      {#if !logoFailed}
        <span class="relative">
          <img src={theme.resolved === "dark" || theme.isSidebarDark ? "/logo-dark.png" : "/logo.png"} alt="Alexandria logo" class="pointer-events-none h-16 w-16 select-none rounded-2xl shadow-sm" draggable="false" onerror={() => (logoFailed = true)} />
          <!-- Open tasks across this week's Mon–Fri lists (Sprint 79), like the Dock badge. -->
          {#if app.weekOpenCount > 0}
            <span
              class="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums text-white shadow-md"
              style="background: var(--accent, #4f46e5); box-shadow: 0 0 0 2px var(--sidebar-bg, #fff), 0 2px 6px rgb(0 0 0 / 0.2)"
              title="{app.weekOpenCount} open {app.weekOpenCount === 1 ? 'task' : 'tasks'} this week"
            >{app.weekOpenCount > 99 ? "99+" : app.weekOpenCount}</span>
          {/if}
        </span>
      {/if}
      <span class="app-title text-neutral-700 dark:text-neutral-100">Alexandria</span>
    </button>
    <button type="button" class="absolute right-0 top-0 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-200/60 hover:text-neutral-700 dark:text-neutral-500 dark:hover:bg-neutral-700/40 dark:hover:text-neutral-200" title="Hide sidebar — ⌘\" aria-label="Collapse sidebar" onclick={() => app.toggleSidebar()}>
      <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4"><path fill-rule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clip-rule="evenodd" /></svg>
    </button>
  </div>

  <button
    type="button"
    class="mb-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-[transform,box-shadow,filter] hover:-translate-y-px hover:shadow-md hover:brightness-105 active:translate-y-0"
    style={`background-image: linear-gradient(135deg, var(--accent, #4f46e5), var(--hub-to, color-mix(in srgb, var(--accent, #4f46e5) 45%, #7c3aed)));${app.view === "hub" ? " box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent, #4f46e5) 35%, transparent), 0 4px 14px rgba(16,22,38,.14);" : ""}`}
    onclick={() => app.openHub()}
    title="The Hub — your editable knowledge index (⌘3)"
    use:reveal={{ delay: 55 }}
  >
    <!-- Open-book glyph (knowledge index) — distinct from the "+ New" button. -->
    <svg viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5 shrink-0"><path d="M9 4.8C7.6 3.9 5.6 3.5 3.5 3.6a1 1 0 00-.9 1v9.6a1 1 0 001.1 1c1.9-.1 3.7.3 5.3 1.2V4.8zM11 16.4c1.6-.9 3.4-1.3 5.3-1.2a1 1 0 001.1-1V4.6a1 1 0 00-.9-1c-2.1-.1-4.1.3-5.5 1.2v11.6z"/></svg>
    The Hub
  </button>

  <div class="mb-2 px-1" use:reveal={{ delay: 70 }}>
    <input bind:this={searchInput} bind:value={query} type="search" placeholder="Search todos…" title="Searches todos. Press ⌘K to search everything." class="w-full rounded-md border border-neutral-300/60 bg-white/60 px-2 py-1 text-xs outline-none transition-shadow placeholder:text-neutral-400 focus:border-blue-300 focus:ring-2 focus:ring-blue-500/20 dark:border-neutral-700/60 dark:bg-neutral-900/40 dark:text-neutral-100 dark:placeholder:text-neutral-500" />
    <button type="button" class="mt-1 flex w-full items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] text-neutral-400 transition-colors hover:bg-neutral-200/50 hover:text-neutral-600 dark:text-neutral-500 dark:hover:bg-neutral-700/40 dark:hover:text-neutral-300" onclick={() => (app.paletteOpen = true)}>
      Search everything
      <kbd class="rounded border border-neutral-300/70 px-1 font-mono text-[10px] dark:border-neutral-600/70">⌘K</kbd>
    </button>
  </div>

  <nav class="flex-1 overflow-y-auto">
    {#if isSearching}
      <div class="mb-2 px-2 pt-1">
        <p class="pb-1 text-[11px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-500">{app.searchResults.length === 0 ? "No results" : "Results"}</p>
      </div>
      {#each app.searchResults as hit (hit.id)}
        <button type="button" class="mb-1 w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-neutral-200 dark:hover:bg-neutral-800" onclick={() => { query = ""; app.goToHit(hit); }}>
          <div class="flex items-center gap-2">
            {#if hit.completed}<span class="text-[10px] text-neutral-400">✓</span>{/if}
            <span class="truncate text-sm text-neutral-700 dark:text-neutral-300" class:line-through={hit.completed} class:text-neutral-400={hit.completed}>{hit.text}</span>
          </div>
          <p class="text-[11px] text-neutral-400 dark:text-neutral-500">{hit.listDate} · {hit.listTitle}</p>
        </button>
      {/each}
    {:else}
      <!-- Today · Week — two LABELLED buttons with distinct glyphs: a single day
           tile (today's date number) vs a five-column week. The backlog lives
           in the Planner now (and the palette), so it has no button here. -->
      {@const todayActive = app.view === "list" && todaysList != null && app.selected?.id === todaysList.id}
      {@const plannerActive = app.view === "planner"}
      {@const navBase = "nav-btn relative flex h-12 flex-1 items-center gap-2.5 rounded-xl border px-3 text-left transition-colors"}
      {@const navOff = "border-neutral-200 bg-white hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:bg-neutral-800"}
      <div class="mb-3 flex gap-2" use:reveal={{ delay: 110 }}>
        <button
          type="button"
          class="{navBase} {todayActive ? 'border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-950' : navOff}"
          onclick={() => (todaysList ? app.select(todaysList.id) : app.newList())}
          title={todaysList ? `Today's list — ${todaysList.done}/${todaysList.total === 0 ? "—" : todaysList.total} done (⌘1)` : "Create today's list"}
          aria-label="Today's list"
        >
          <!-- Day tile: today's date number -->
          <span class="nav-ico flex h-8 w-7 shrink-0 flex-col overflow-hidden rounded-md border border-blue-200 bg-white text-center dark:border-blue-800 dark:bg-neutral-900">
            <span class="h-2 bg-blue-600 dark:bg-blue-500"></span>
            <span class="flex-1 text-[13px] font-bold leading-[22px] tabular-nums text-blue-700 dark:text-blue-300">{new Date().getDate()}</span>
          </span>
          <span class="text-[13px] font-semibold text-neutral-800 dark:text-neutral-100">Today</span>
        </button>

        <button
          type="button"
          class="{navBase} {plannerActive ? 'border-teal-500 bg-teal-50 dark:border-teal-500 dark:bg-teal-950' : navOff}"
          onclick={() => app.openPlanner()}
          title="Week planner — Mon–Fri + backlog (⌘2)"
          aria-label="Week planner"
        >
          <!-- Week glyph: five day columns -->
          <span class="nav-ico flex h-8 w-7 shrink-0 items-end justify-center gap-[2px] rounded-md border border-teal-200 bg-white px-[3px] pb-[4px] pt-[6px] dark:border-teal-800 dark:bg-neutral-900">
            {#each [10, 16, 12, 18, 8] as h, i (i)}
              <span class="w-[3px] rounded-sm bg-teal-500 dark:bg-teal-400" style="height:{h}px"></span>
            {/each}
          </span>
          <span class="text-[13px] font-semibold text-neutral-800 dark:text-neutral-100">Week</span>
        </button>
      </div>

      <!-- Quick add to TODAY's list from anywhere (#tag / @project work here
           too). Creates today's list on the first task if there isn't one. -->
      <div class="quick-add mb-3" use:reveal={{ delay: 150 }}>
        <TaskQuickAdd compact placeholder="＋ Add a task for today…" onAdd={(raw) => app.quickAddToday(raw)} />
      </div>

      <!-- + New — deliberately a quiet dashed OUTLINE so it never reads like
           the filled Hub button above. -->
      <button type="button" title="Create a new note, blueprint, board…" class="add-btn mb-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 px-2 py-2 text-sm font-medium text-neutral-600 transition-colors hover:border-solid hover:bg-white hover:text-neutral-900 dark:border-neutral-600 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100" onclick={() => (app.addModalOpen = true)} use:reveal={{ delay: 190 }}>
        <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" style="color: var(--accent,#4f46e5)"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" /></svg>
        New…
      </button>

      <!-- Pinned (unified, drag-to-reorder) -->
      <div class="mb-1 flex items-center gap-2 px-2" use:reveal={{ delay: 230 }}>
        <h2 class="text-[11px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-500">Pinned</h2>
        {#if allPins.length > 0}<span class="font-mono text-[10.5px] text-neutral-300 dark:text-neutral-600">{allPins.length}</span>{/if}
      </div>

      {#if allPins.length === 0}
        <p class="px-2 text-[11px] italic text-neutral-400 dark:text-neutral-500" use:reveal={{ delay: 260 }}>
          Pin items from the Hub to keep them one click away here. Drag to reorder.
        </p>
      {:else}
        <div class="pin-list -mx-1 px-1" class:is-dragging={dragKey !== null} bind:this={listEl}>
          {#each pinsToRender as p, i (p.key)}
            <div
              data-pin-key={p.key}
              role="button"
              tabindex="0"
              class="pin-row group flex items-center gap-2 rounded-lg px-2 py-1.5"
              class:selected={p.selected}
              class:dragging={dragKey === p.key}
              onpointerdown={(e) => rowDown(e, p.key)}
              onpointermove={rowMove}
              onpointerup={rowUp}
              onkeydown={(e) => rowKey(e, p)}
              animate:flip={{ duration: flipDur }}
              use:reveal={{ delay: 270 + i * 30, y: 6 }}
            >
              <span class="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md" style={p.color ? `background: color-mix(in srgb, ${p.color} 16%, transparent); color: ${p.color};` : `background: hsl(${p.hue} 70% 55% / 0.16); color: hsl(${p.hue} 70% ${theme.isSidebarDark || theme.resolved === 'dark' ? '68%' : '46%'});`}>
                <svg viewBox="0 0 20 20" class="h-3.5 w-3.5">{@html ICON[p.kind]}</svg>
              </span>
              <span class="min-w-0 flex-1 truncate text-sm text-neutral-700 dark:text-neutral-300">
                {#if p.badge}<TagBadges text={p.title} />{:else}{p.title || "Untitled"}{/if}
              </span>
              {#if p.meta}<span class="shrink-0 text-[11px] text-neutral-400 dark:text-neutral-500">{p.meta}</span>{/if}
              <button
                type="button"
                class="unpin-btn grid h-5 w-5 shrink-0 place-items-center rounded text-neutral-300 opacity-0 transition-opacity hover:bg-neutral-200/60 hover:text-red-500 group-hover:opacity-100 dark:text-neutral-600 dark:hover:bg-neutral-700/50 dark:hover:text-red-400"
                title="Unpin"
                aria-label="Unpin"
                onpointerdown={(e) => e.stopPropagation()}
                onclick={(e) => { e.stopPropagation(); unpin(p); }}
              >
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
              </button>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </nav>

  <button type="button" class="btn-accent mt-2 flex w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-[11px] font-semibold uppercase tracking-wide shadow-sm transition-all hover:shadow-md" title="Enter Focus mode / screensaver — ⌘0" onclick={() => app.enterFocus()}>
    <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4 shrink-0"><path d="M10 2.5l1.6 3.9 4.2.3-3.2 2.7 1 4.1L10 11.9l-3.6 2.3 1-4.1-3.2-2.7 4.2-.3L10 2.5zM4 14.5l.7 1.7 1.8.1-1.4 1.2.5 1.8L4 18.3l-1.6 1 .5-1.8-1.4-1.2 1.8-.1.7-1.7zM16 13l.6 1.4 1.5.1-1.2 1 .4 1.5-1.3-.8-1.3.8.4-1.5-1.2-1 1.5-.1.6-1.4z" /></svg>
    <span>Enter Focus</span>
  </button>

  <div class="mt-2 border-t border-neutral-300/40 px-2 pt-2 text-[11px] text-neutral-400 dark:border-neutral-700/40 dark:text-neutral-500">
    <div class="group relative mb-2 flex items-center justify-center">
      {#if editingBrand}
        <input bind:this={brandInput} bind:value={brandDraft} onblur={commitBrandEdit} onkeydown={onBrandKey} maxlength="60" class="brand-label w-full rounded border-none bg-transparent px-0.5 py-0 text-center uppercase text-neutral-400 outline-none ring-1 ring-blue-500/40 focus:ring-blue-500 dark:text-neutral-500" aria-label="App name" />
      {:else}
        <span class="brand-label uppercase text-center text-neutral-400 dark:text-neutral-500">{theme.brandLabel}</span>
        <button type="button" class="absolute right-0 top-1/2 -translate-y-1/2 shrink-0 rounded p-0.5 text-neutral-300 opacity-0 transition-opacity hover:bg-neutral-200/60 hover:text-neutral-600 group-hover:opacity-100 focus:opacity-100 dark:text-neutral-600 dark:hover:bg-neutral-700/40 dark:hover:text-neutral-300" title="Rename this app" aria-label="Rename this app" onclick={startBrandEdit}>
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-3 w-3"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" /></svg>
        </button>
      {/if}
    </div>
    <button type="button" class="mt-1.5 flex w-full items-center justify-between rounded px-1 py-1 text-left text-neutral-400 transition-colors hover:bg-neutral-200/60 hover:text-neutral-700 dark:text-neutral-500 dark:hover:bg-neutral-700/40 dark:hover:text-neutral-200" onclick={() => (app.helpOpen = true)}>
      <span>Shortcuts</span>
      <span class="font-mono text-[10px]">?</span>
    </button>
  </div>
</aside>

<style>
  .brand-label {
    font-family: "Oswald", var(--font-sans);
    font-weight: 600;
    font-size: 15px;
    line-height: 1.15;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  /* Product wordmark at the top of the sidebar (the logo is a mark, not a
     wordmark, so the name lives here). Oswald, the bundled brand face. */
  .app-title {
    font-family: "Oswald", var(--font-sans);
    font-weight: 600;
    font-size: 18px;
    letter-spacing: 0.14em;
    line-height: 1;
    text-transform: uppercase;
  }

  /* Pinned rows: pointer-drag reorder. `touch-action: none` so pointer
     capture drags rather than scrolls; disabling text selection (with the
     -webkit- prefix, required by Tauri's WKWebView) stops the stray
     highlight while dragging. `grab`/`grabbing` cursors signal draggability. */
  .pin-row {
    /* the pointing hand: rows open on click; the grab hand shows only while
       a row is being dragged to reorder */
    cursor: pointer;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    transition: background 0.12s;
  }
  .pin-row:hover { background: rgba(120, 120, 120, 0.12); }
  .pin-row.selected { background: rgba(59, 130, 246, 0.16); }
  .pin-row.dragging {
    cursor: grabbing;
    background: var(--sidebar-bg, rgba(30, 30, 30, 0.9));
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.35);
    transform: scale(1.02);
    position: relative;
    z-index: 5;
  }
  /* While a drag is in progress force the grabbing cursor everywhere in the
     list, and belt-and-braces block selection. */
  .pin-list.is-dragging,
  .pin-list.is-dragging * {
    cursor: grabbing !important;
    -webkit-user-select: none;
    user-select: none;
  }

  /* + Add flourish: the icon rotates on hover. */
  .add-btn svg { transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1); }
  .add-btn:hover svg { transform: rotate(90deg); }
  @media (prefers-reduced-motion: reduce) {
    .add-btn svg { transition: none; }
  }

  /* Bauhaus (Sprint 84): the shapes run behind the menu, so each pinned row
     sits on a white card to stay readable, and New… is a solid blue button
     (the theme's second colour; Enter Focus is the red one). */
  .fx-bauhaus .pin-row { background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); margin-bottom: 3px; }
  .fx-bauhaus .pin-row:hover { background: #f4f4f5; }
  .fx-bauhaus .pin-row.selected { background: #e8efff; }
  .fx-bauhaus .add-btn {
    background: var(--accent-2); color: #fff; border-style: solid; border-color: transparent;
    box-shadow: 0 2px 6px color-mix(in srgb, var(--accent-2) 35%, transparent);
  }
  .fx-bauhaus .add-btn:hover { background: color-mix(in srgb, var(--accent-2) 88%, #000); color: #fff; }
  /* Ripple and Bauhaus night (both get .fx-ripple): the animation shows behind the lower rail, so pinned rows sit on
     solid near-black cards (the dark twin of the Bauhaus white cards). */
  .fx-ripple .pin-row { background: #0b0d10; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5); margin-bottom: 3px; }
  .fx-ripple .pin-row:hover { background: #1a1e24; }
  .fx-ripple .pin-row.selected { background: color-mix(in srgb, var(--accent) 26%, #0b0d10); }
  /* …and Today / Week use the same black, with the border in a quiet grey. */
  .fx-ripple .nav-btn { background: #0b0d10; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5); }
  /* the open one keeps its blue / teal border */
  .fx-ripple .nav-btn:not(.border-blue-500):not(.border-teal-500) { border-color: #262b33; }
  .fx-ripple .nav-btn:hover { background: #1a1e24; }
  /* Sidebar quick add: a solid field so it reads over every theme's canvas. */
  .quick-add :global(input) { background-color: #fff; }
  .dark .quick-add :global(input) { background-color: #171717; }
  .fx-ripple .quick-add :global(input) { background-color: #0b0d10; border-color: #262b33; }
  .fx-ripple .nav-ico { background: #0b0d10; }
</style>
