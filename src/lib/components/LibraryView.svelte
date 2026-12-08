<script lang="ts">
  import { untrack } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import TagBadges from "$lib/components/TagBadges.svelte";
  import ProjectPicker from "$lib/components/ProjectPicker.svelte";
  import { parseSqlUtc, taskTitleHtml } from "$lib/tasktime";

  // The Library (Sprint 47, simplified in Sprint 78): the place to see what
  // you've made. Counting chips (which double as filters) + the latest ten
  // items by last edit, then "Show all". Creating lives in the sidebar's New…
  // button only. `initialKind` seeds the filter (the `blueprints`/`feedback` views
  // open it pre-filtered). Since the Hub merge (Sprint 84) it lives at the
  // bottom of the Hub (`embedded`): no own scroller, page padding or title.
  let { initialKind = "all", embedded = false }: { initialKind?: Filter; embedded?: boolean } = $props();

  type Kind = "note" | "blueprint" | "board";
  type Filter = Kind | "all" | "archived";

  const KINDS: { key: Kind; label: string; one: string; color: string; letter: string }[] = [
    { key: "note", label: "Notes", one: "Note", color: "#2563eb", letter: "N" },
    { key: "blueprint", label: "Blueprints", one: "Blueprint", color: "#0284c7", letter: "B" },
    { key: "board", label: "Boards", one: "Board", color: "#e11d48", letter: "K" },
  ];
  const KINDMAP = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<Kind, (typeof KINDS)[number]>;
  const PAGE = 10;

  type Row = {
    kind: Kind;
    id: number;
    title: string;
    metric: string;
    pinned: boolean;
    archived: boolean;
    badge: boolean; // render title through TagBadges (#tags)
    updatedAt: string;
  };
  const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w + "s"}`;

  let rows = $derived<Row[]>([
    ...app.notes.map((n) => ({ kind: "note" as const, id: n.id, title: n.title, metric: "", pinned: n.pinned, archived: n.archived, badge: false, updatedAt: n.updatedAt })),
    ...app.blueprints.map((b) => ({ kind: "blueprint" as const, id: b.id, title: b.title, metric: plural(b.nodeCount, "node"), pinned: b.pinned, archived: b.archived, badge: false, updatedAt: b.updatedAt })),
    ...app.feedbackBoards.map((b) => ({ kind: "board" as const, id: b.id, title: b.title, metric: plural(b.cardCount, "card"), pinned: b.pinned, archived: b.archived, badge: true, updatedAt: b.updatedAt })),
  ]);

  let counts = $derived.by(() => {
    const c: Record<Filter, number> = { all: 0, archived: 0, note: 0, blueprint: 0, board: 0 };
    for (const r of rows) {
      if (r.archived) { c.archived++; continue; }
      c.all++;
      c[r.kind]++;
    }
    return c;
  });

  const CHIPS: { key: Filter; label: string; dot: string | null }[] = [
    { key: "all", label: "All", dot: null },
    ...KINDS.map((k) => ({ key: k.key as Filter, label: k.label, dot: k.color })),
  ];

  // ----- view state -----
  let filter = $state<Filter>(untrack(() => initialKind));
  let q = $state("");
  let showAll = $state(false);
  // Changing the filter or the search collapses back to the latest ten.
  $effect(() => {
    void filter;
    void q;
    showAll = false;
  });

  // Projects (Sprint 83): "Every task" switches the list to every task (a
  // separate button, not a type chip — tasks are ephemeral), and "No project"
  // narrows either list to what is still unfiled, for filing in one pass.
  let tasksMode = $state(false);
  let unfiledOnly = $state(false);
  $effect(() => {
    void tasksMode;
    void unfiledOnly;
    showAll = false;
  });
  // Load (or reload after a change) the task rows while the task list shows.
  $effect(() => {
    if (tasksMode && app.taskRowsStale) void app.loadTaskRows();
  });

  let pool = $derived.by<Row[]>(() =>
    rows
      .filter((r) => {
        if (filter === "archived") return r.archived;
        if (r.archived) return false;
        return filter === "all" || r.kind === filter;
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)),
  );
  let filtered = $derived.by<Row[]>(() => {
    const query = q.trim().toLowerCase();
    return pool
      .filter((r) => !unfiledOnly || app.projectIdOf(r.kind, r.id) === null)
      .filter((r) => !query || r.title.toLowerCase().includes(query));
  });
  let visible = $derived(showAll ? filtered : filtered.slice(0, PAGE));

  let tasksFiltered = $derived.by(() => {
    const query = q.trim().toLowerCase();
    return app.taskRows
      .filter((t) => !unfiledOnly || app.projectIdOf("task", t.id) === null)
      .filter((t) => !query || t.text.toLowerCase().includes(query));
  });
  const TASK_PAGE = 25;
  let tasksVisible = $derived(showAll ? tasksFiltered : tasksFiltered.slice(0, TASK_PAGE));
  let taskCount = $derived(app.taskRowsLoaded ? app.taskRows.length : app.allTodos.length);

  let unfiledCount = $derived(
    tasksMode
      ? app.taskRows.filter((t) => app.projectIdOf("task", t.id) === null).length
      : pool.filter((r) => app.projectIdOf(r.kind, r.id) === null).length,
  );

  let heading = $derived(
    tasksMode
      ? unfiledOnly ? "Tasks with no project" : "Every task"
      : filter === "archived" ? "Archived" : q.trim() ? "Matches" : unfiledOnly ? "No project yet" : "Latest activity",
  );

  function taskDate(t: { listDate: string; isBacklog: boolean }): string {
    if (t.isBacklog) return "Backlog";
    const d = new Date(t.listDate + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    const now = new Date();
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
    });
  }

  // "12 min ago" · "3 h ago" · "Yesterday" · "Mon" · "Nov 21"
  function when(raw: string): string {
    const d = parseSqlUtc(raw);
    if (!d) return "";
    const now = new Date();
    const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((startOf(now) - startOf(d)) / 86400000);
    if (days === 0) return `${Math.floor(mins / 60)} h ago`;
    if (days === 1) return "Yesterday";
    if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
    });
  }

  // ----- actions -----
  function openItem(k: Kind, id: number) {
    if (k === "note") app.selectNote(id);
    else if (k === "board") app.openFeedbackBoard(id);
    else app.openBlueprint(id);
  }
  function togglePin(k: Kind, id: number, pinned: boolean) {
    const next = !pinned;
    if (k === "note") app.setNotePinnedById(id, next);
    else if (k === "board") app.setFeedbackBoardPinned(id, next);
    else app.setBlueprintPinned(id, next);
  }
  function setArchived(k: Kind, id: number, val: boolean) {
    if (k === "note") app.setNoteArchived(id, val);
    else if (k === "board") app.setFeedbackBoardArchived(id, val);
    else app.setBlueprintArchived(id, val);
  }
  function deleteItem(k: Kind, id: number) {
    if (k === "note") app.deleteNoteById(id);
    else if (k === "board") app.deleteFeedbackBoard(id);
    else app.deleteBlueprint(id);
  }
</script>

<div class={embedded ? "" : "h-full min-h-0 overflow-y-auto"}>
  <div class={embedded ? "flex flex-col gap-5" : "mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10 sm:px-10"}>
    <!-- header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        {#if embedded}
          <h2 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">Everything</h2>
        {:else}
          <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">Library</h1>
        {/if}
        <p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Every note, blueprint and board you've made, newest first.</p>
      </div>
      <label class="flex h-10 w-64 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-400 focus-within:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-900">
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="h-4 w-4 shrink-0"><circle cx="9" cy="9" r="5.5" /><path d="M13.5 13.5 17 17" /></svg>
        <input
          bind:value={q}
          type="search"
          placeholder="Find by title…"
          aria-label="Find by title"
          class="w-full border-0 bg-transparent text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-neutral-100"
        />
      </label>
    </div>

    <!-- counting chips: how much of each, and the filter -->
    <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by type">
      {#each CHIPS as c (c.key)}
        {@const on = !tasksMode && filter === c.key}
        <button
          type="button"
          role="tab"
          aria-selected={on}
          class="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors {on
            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-600'}"
          onclick={() => { filter = c.key; tasksMode = false; }}
        >
          {#if c.dot}<span class="h-2 w-2 rounded-full" style="background:{c.dot}"></span>{/if}
          {c.label}
          <span class="text-xs tabular-nums {on ? 'text-neutral-300 dark:text-neutral-500' : 'text-neutral-400'}">{counts[c.key]}</span>
        </button>
      {/each}
      <span class="mx-1 h-6 w-px bg-neutral-200 dark:bg-neutral-700" aria-hidden="true"></span>
      <button
        type="button"
        class="tasks-btn"
        class:on={tasksMode}
        aria-pressed={tasksMode}
        title="Every task from every day and the backlog"
        onclick={() => (tasksMode = !tasksMode)}
      >
        <span class="tick" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="h-3 w-3"><path d="M4 10.5l3.5 3.5L16 6" /></svg></span>
        Every task
        <span class="text-xs font-medium tabular-nums opacity-70">{taskCount}</span>
      </button>
      {#if app.projects.length > 0 && (tasksMode || filter !== "archived")}
        <button
          type="button"
          class="unfiled"
          class:on={unfiledOnly}
          aria-pressed={unfiledOnly}
          title="Show only what isn't in a project yet"
          onclick={() => (unfiledOnly = !unfiledOnly)}
        >
          No project · <span class="tabular-nums">{unfiledCount}</span>
        </button>
      {/if}
      {#if !tasksMode && (counts.archived > 0 || filter === "archived")}
        <button
          type="button"
          class="ml-auto text-xs font-medium underline-offset-2 hover:underline {filter === 'archived' ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400'}"
          onclick={() => (filter = filter === "archived" ? "all" : "archived")}
        >
          {filter === "archived" ? "← Back" : `Archived · ${counts.archived}`}
        </button>
      {/if}
    </div>

    <!-- the list -->
    <div class="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <div class="flex items-center justify-between border-b border-neutral-100 px-5 py-3 dark:border-neutral-800">
        <span class="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{heading}</span>
        {#if tasksMode ? tasksFiltered.length > 0 : filtered.length > 0}
          <span class="text-xs tabular-nums text-neutral-500 dark:text-neutral-400">{tasksMode ? tasksVisible.length : visible.length} of {tasksMode ? tasksFiltered.length : filtered.length}</span>
        {/if}
      </div>

      {#if tasksMode}
        {#if !app.taskRowsLoaded}
          <p class="px-5 py-14 text-center text-sm text-neutral-400 dark:text-neutral-500">Loading tasks…</p>
        {:else if tasksFiltered.length === 0}
          <p class="px-5 py-14 text-center text-sm text-neutral-400 dark:text-neutral-500">
            {q.trim() ? "No tasks match." : unfiledOnly ? "Every task is in a project." : "No tasks yet."}
          </p>
        {:else}
          <div>
            {#each tasksVisible as t (t.id)}
              <div
                class="lib-row flex h-11 cursor-pointer items-center gap-3 border-b border-neutral-100 pl-5 pr-4 last:border-b-0 dark:border-neutral-800/70"
                role="button"
                tabindex="0"
                onclick={() => app.selectTodo(t.id)}
                onkeydown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) app.selectTodo(t.id); }}
              >
                <span
                  class="grid h-4 w-4 shrink-0 place-items-center rounded border-[1.5px] text-[10px] text-white"
                  style:border-color={t.status === "done" ? "var(--accent)" : t.status === "wip" ? "#d97706" : "#d4d4d8"}
                  style:background={t.status === "done" ? "var(--accent)" : "transparent"}
                  aria-hidden="true"
                >{t.status === "done" ? "✓" : ""}</span>
                <span
                  class="task-title min-w-0 truncate text-sm {t.status === 'done' ? 'text-neutral-500 dark:text-neutral-400' : 'text-neutral-900 dark:text-neutral-100'}"
                >{@html taskTitleHtml(t.text)}</span>
                <ProjectPicker kind="task" id={t.id} />
                <span class="flex-1"></span>
                {#if t.status === "wip"}
                  <span class="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">In progress</span>
                {/if}
                <span class="w-24 shrink-0 text-right text-xs tabular-nums text-neutral-500 dark:text-neutral-400">{taskDate(t)}</span>
              </div>
            {/each}
          </div>
          {#if tasksFiltered.length > TASK_PAGE}
            <button
              type="button"
              class="w-full border-t border-neutral-100 px-5 py-3 text-left text-sm font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800/40 dark:hover:text-neutral-100"
              onclick={() => (showAll = !showAll)}
            >
              {showAll ? `Show only the latest ${TASK_PAGE}` : `Show all ${tasksFiltered.length} →`}
            </button>
          {/if}
        {/if}
      {:else if filtered.length === 0}
        <p class="px-5 py-14 text-center text-sm text-neutral-400 dark:text-neutral-500">
          {q.trim() ? "No titles match." : filter === "archived" ? "Nothing archived." : unfiledOnly ? "Everything here is in a project." : "Nothing here yet — use New… in the sidebar."}
        </p>
      {:else}
        <ul>
          {#each visible as r (r.kind + r.id)}
            {@const k = KINDMAP[r.kind]}
            <li class="group relative flex items-center border-b border-neutral-100 last:border-b-0 hover:bg-neutral-50 dark:border-neutral-800/70 dark:hover:bg-neutral-800/40">
              <div
                class="flex h-12 min-w-0 flex-1 cursor-pointer items-center gap-3.5 pl-5 pr-2 text-left"
                role="button"
                tabindex="0"
                onclick={() => openItem(r.kind, r.id)}
                onkeydown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) openItem(r.kind, r.id); }}
              >
                <span class="grid h-7 w-7 shrink-0 place-items-center rounded-md text-xs font-bold text-white" style="background:{k.color}" aria-hidden="true">{k.letter}</span>
                <span class="min-w-0 truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  {#if r.badge}<TagBadges text={r.title} />{:else}{r.title || "Untitled"}{/if}
                </span>
                {#if filter !== "archived"}<ProjectPicker kind={r.kind} id={r.id} />{/if}
                <span class="flex-1"></span>
                {#if r.pinned}
                  <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5 shrink-0 text-amber-500" role="img" aria-label="Pinned"><path d="M10 1.5a.75.75 0 01.75.75v1.29l3.12 3.12a.75.75 0 01.18.74l-.84 2.53L15 11.5v.75a.75.75 0 01-.75.75H11v4l-1 1-1-1v-4H5.75A.75.75 0 015 12.25v-.75l1.79-1.58-.84-2.53a.75.75 0 01.18-.74L9.25 3.54V2.25A.75.75 0 0110 1.5z"/></svg>
                {/if}
                <span class="hidden w-24 shrink-0 text-xs text-neutral-500 sm:block dark:text-neutral-400">{k.one}</span>
                <span class="hidden w-24 shrink-0 text-xs text-neutral-500 md:block dark:text-neutral-400">{r.metric}</span>
                <span class="w-24 shrink-0 text-right text-xs tabular-nums text-neutral-600 group-hover:invisible dark:text-neutral-300">{when(r.updatedAt)}</span>
              </div>
              <!-- hover actions sit over the date column -->
              <span class="pointer-events-none absolute right-3 flex gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                {#if filter === "archived"}
                  {@render actionBtn("restore", () => setArchived(r.kind, r.id, false), "Restore")}
                  {@render actionBtn("trash", () => deleteItem(r.kind, r.id), "Delete")}
                {:else}
                  {@render actionBtn(r.pinned ? "unpin" : "pin", () => togglePin(r.kind, r.id, r.pinned), r.pinned ? "Unpin from sidebar" : "Pin to sidebar")}
                  {@render actionBtn("archive", () => setArchived(r.kind, r.id, true), "Archive")}
                  {@render actionBtn("trash", () => deleteItem(r.kind, r.id), "Delete")}
                {/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if filtered.length > PAGE}
          <button
            type="button"
            class="w-full border-t border-neutral-100 px-5 py-3 text-left text-sm font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800/40 dark:hover:text-neutral-100"
            onclick={() => (showAll = !showAll)}
          >
            {showAll ? "Show only the latest ten" : `Show all ${filtered.length} →`}
          </button>
        {/if}
      {/if}
    </div>
  </div>
</div>

{#snippet actionBtn(icon: string, fn: () => void, label: string)}
  <button
    type="button"
    class="rounded-md border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-neutral-300 hover:text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
    title={label}
    aria-label={label}
    onclick={(e) => { e.stopPropagation(); fn(); }}
  >
    <svg viewBox="0 0 20 20" class="h-3.5 w-3.5" aria-hidden="true">
      {#if icon === "archive"}<path d="M3 4h14v3H3zM4 8h12v8H4z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 11h4" stroke="currentColor" stroke-width="1.4"/>
      {:else if icon === "trash"}<path d="M5 6h10M8 6V4h4v2M6 6l1 10h6l1-10" fill="none" stroke="currentColor" stroke-width="1.4"/>
      {:else if icon === "restore"}<path d="M4 9a6 6 0 116 6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 5v4h4" fill="none" stroke="currentColor" stroke-width="1.4"/>
      {:else}<path d="M10 2.5v3.5l3 3-1 2.5H8L7 9l3-3M10 11.5V17" fill={icon === "unpin" ? "currentColor" : "none"} stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>{/if}
    </svg>
  </button>
{/snippet}

<style>
  .tasks-btn {
    display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px 0 10px; border-radius: 11px;
    font-size: 14px; font-weight: 700; color: color-mix(in srgb, var(--accent) 75%, #000);
    background: color-mix(in srgb, var(--accent) 8%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
    transition: background 0.15s;
  }
  :global(.dark) .tasks-btn { color: color-mix(in srgb, var(--accent) 60%, #fff); }
  .tasks-btn:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .tasks-btn .tick { width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; color: #fff; background: var(--accent); }
  .tasks-btn.on { color: #fff; background: var(--accent); border-color: var(--accent); }
  .tasks-btn.on .tick { background: rgba(255, 255, 255, 0.22); }
  .unfiled {
    height: 32px; padding: 0 12px; border-radius: 9px; font-size: 12.5px; font-weight: 600;
    color: #52525b; background: transparent; border: 1px dashed #a1a1aa;
  }
  :global(.dark) .unfiled { color: #c4c4cb; border-color: #52525b; }
  .unfiled.on {
    color: color-mix(in srgb, var(--accent) 75%, #000); border-style: solid; border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  :global(.dark) .unfiled.on { color: color-mix(in srgb, var(--accent) 60%, #fff); }
  .lib-row:hover { background: color-mix(in srgb, var(--accent) 5%, transparent); }
</style>
