<script lang="ts">
  // Projects (Sprint 83): the index. A card per project — colour, status, its
  // brief, a 14-week strip of finished work, counts, and its last activity
  // (an active project with open work that went quiet says so, in orange).
  import { app } from "$lib/stores/app.svelte";
  import type { Project } from "$lib/ipc";
  import { agoText, contentOf, initials, lastActivity, STATUS_LABEL, weeklyBricks } from "$lib/projects";

  type Status = Project["status"];
  const STATUSES: Status[] = ["active", "paused", "done"];
  let status = $state<Status>("active");

  // creating: an inline field (window.prompt is a no-op in the Tauri webview)
  let creating = $state(false);
  let draft = $state("");
  let nameInput = $state<HTMLInputElement>();

  $effect(() => {
    if (app.taskRowsStale) void app.loadTaskRows();
  });

  let cards = $derived.by(() =>
    app.projects.map((p) => {
      const c = contentOf(p.id, app.projectLinks, {
        tasks: app.taskRows,
        notes: app.notes,
        blueprints: app.blueprints,
        boards: app.feedbackBoards,
      });
      const open = c.tasks.filter((t) => t.status !== "done").length;
      const done = c.tasks.length - open;
      const weeks = weeklyBricks(c.tasks, 14);
      const peak = Math.max(1, ...weeks.map((w) => w.done));
      const last = lastActivity(c);
      const quietDays = last ? Math.floor((Date.now() - last) / 86_400_000) : null;
      let lastText: string;
      let warn = false;
      if (p.status === "paused") lastText = `Paused${last ? ` · last activity ${agoText(last)}` : ""}`;
      else if (p.status === "done") lastText = `Finished${last ? ` · last activity ${agoText(last)}` : ""}`;
      else if (!last) lastText = "Nothing here yet";
      else if (open > 0 && quietDays !== null && quietDays >= 21) {
        lastText = `Quiet for ${Math.floor(quietDays / 7)} weeks · ${open} ${open === 1 ? "task" : "tasks"} still open`;
        warn = true;
      } else lastText = `Last activity ${agoText(last)}`;
      return { p, c, open, done, weeks, peak, lastText, warn };
    }),
  );

  let counts = $derived(
    Object.fromEntries(STATUSES.map((s) => [s, app.projects.filter((p) => p.status === s).length])) as Record<Status, number>,
  );
  let shown = $derived(cards.filter((x) => x.p.status === status));

  function startCreate() {
    creating = true;
    draft = "";
    queueMicrotask(() => nameInput?.focus());
  }
  async function commitCreate() {
    const name = draft.trim();
    creating = false;
    if (!name) return;
    const p = await app.newProject(name);
    if (p) app.openProject(p.id);
  }
  function onNameKey(e: KeyboardEvent) {
    if (e.key === "Enter") commitCreate();
    else if (e.key === "Escape") creating = false;
  }
</script>

<div class="h-full min-h-0 overflow-y-auto">
  <div class="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:px-10">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">Projects</h1>
        <p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Where each piece of work belongs. Tasks, notes, blueprints and boards can each join one project.
        </p>
      </div>
      {#if creating}
        <input
          bind:this={nameInput}
          bind:value={draft}
          onkeydown={onNameKey}
          onblur={commitCreate}
          placeholder="Project name, then Enter"
          class="h-10 w-72 rounded-lg border border-neutral-300 bg-white px-3 text-sm outline-none focus:border-[var(--accent)] dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        />
      {:else}
        <button type="button" class="btn-accent h-10 rounded-lg px-4 text-sm font-semibold" onclick={startCreate}>＋ New project</button>
      {/if}
    </div>

    {#if app.projects.length > 0}
      <div class="flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
        {#each STATUSES as s (s)}
          {@const on = status === s}
          <button
            type="button"
            role="tab"
            aria-selected={on}
            class="inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors {on
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'}"
            onclick={() => (status = s)}
          >
            {STATUS_LABEL[s]} <span class="text-xs font-medium opacity-70">{counts[s]}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if app.projects.length === 0}
      <div class="rounded-2xl border border-dashed border-neutral-300 px-8 py-16 text-center dark:border-neutral-700">
        <p class="text-base font-semibold text-neutral-800 dark:text-neutral-100">No projects yet</p>
        <p class="mx-auto mt-2 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
          Create one, then file work under it from the chip on a note, a task, a blueprint or a board — or in one pass from the Library's <b>No project</b> filter.
        </p>
        <button type="button" class="btn-accent mt-5 h-10 rounded-lg px-4 text-sm font-semibold" onclick={startCreate}>＋ New project</button>
      </div>
    {:else if shown.length === 0}
      <p class="py-12 text-center text-sm text-neutral-400 dark:text-neutral-500">No {STATUS_LABEL[status].toLowerCase()} projects.</p>
    {:else}
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {#each shown as x (x.p.id)}
          <button type="button" class="card" style:--pc={x.p.color} onclick={() => app.openProject(x.p.id)}>
            <span class="bar"></span>
            <span class="flex items-center gap-2.5">
              <span class="tile">{initials(x.p.name)}</span>
              <span class="min-w-0 flex-1 truncate text-base font-bold text-neutral-900 dark:text-neutral-100">{x.p.name}</span>
              <span class="status {x.p.status}">{STATUS_LABEL[x.p.status]}</span>
            </span>
            <span class="brief">{x.p.brief || "No brief yet."}</span>
            <span class="spark" aria-label="Finished tasks per week, last 14 weeks">
              {#each x.weeks as w, i (i)}
                <span class="wk" class:empty={w.done === 0} style:height="{w.done === 0 ? 3 : 6 + (w.done / x.peak) * 28}px"></span>
              {/each}
            </span>
            <span class="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
              <span><b>{x.open}</b> open</span>
              <span><b>{x.done}</b> done</span>
              <span><b>{x.c.notes.length}</b> notes</span>
              <span><b>{x.c.blueprints.length}</b> blueprints</span>
              <span><b>{x.c.boards.length}</b> boards</span>
            </span>
            <span class="last" class:warn={x.warn}><i></i>{x.lastText}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .card {
    position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 12px; padding: 18px; text-align: left;
    border-radius: 14px; border: 1px solid #e4e4e7; background: #fff;
    transition: box-shadow 0.15s, transform 0.15s;
  }
  :global(.dark) .card { background: #18181b; border-color: #2e2e33; }
  .card:hover { box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08); transform: translateY(-1px); }
  .bar { position: absolute; left: 0; right: 0; top: 0; height: 4px; background: var(--pc); }
  .tile {
    width: 30px; height: 30px; flex-shrink: 0; display: grid; place-items: center; border-radius: 9px;
    font-size: 12px; font-weight: 800; color: var(--pc); background: color-mix(in srgb, var(--pc) 15%, transparent);
  }
  .status { font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 999px; }
  .status.active { background: color-mix(in srgb, var(--accent) 14%, transparent); color: color-mix(in srgb, var(--accent) 78%, #000); }
  .status.paused { background: color-mix(in srgb, var(--accent) 7%, #f4f4f5); color: color-mix(in srgb, var(--accent) 45%, #52525b); border: 1px dashed color-mix(in srgb, var(--accent) 35%, #a1a1aa); }
  .status.done { background: #f4f4f5; color: #52525b; }
  :global(.dark) .status.active { background: color-mix(in srgb, var(--accent) 22%, transparent); color: color-mix(in srgb, var(--accent) 60%, #fff); }
  :global(.dark) .status.paused { background: color-mix(in srgb, var(--accent) 8%, #27272a); color: color-mix(in srgb, var(--accent) 40%, #d4d4d8); border: 1px dashed color-mix(in srgb, var(--accent) 35%, #52525b); }
  :global(.dark) .status.done { background: #27272a; color: #a1a1aa; }
  .brief {
    font-size: 13px; line-height: 1.45; color: #52525b; height: 38px; overflow: hidden;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
  }
  :global(.dark) .brief { color: #a1a1aa; }
  .spark { display: flex; align-items: flex-end; gap: 3px; height: 34px; }
  .wk { flex: 1; border-radius: 2px; background: var(--accent); }
  .wk.empty { background: #e4e4e7; }
  :global(.dark) .wk.empty { background: #2e2e33; }
  b { color: #18181b; font-weight: 700; }
  :global(.dark) b { color: #f4f4f5; }
  .last { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #71717a; }
  .last i { width: 6px; height: 6px; border-radius: 99px; background: currentColor; }
  .last.warn { color: #c2410c; font-weight: 600; }
  :global(.dark) .last.warn { color: #fb923c; }
</style>
