<script lang="ts">
  // A project page (Sprint 83): a header band in the theme accent (name,
  // status, colour, brief), then two tabs. OVERVIEW (the default) is the
  // material — notes, blueprints and boards as cards, each section with ＋ to
  // attach existing ones. TASKS is the work list (in progress, to do with how
  // long each has waited, recently done) with the weekly bricks. Tasks are
  // secondary here: they're made and done in Today / the Week planner.
  import { app } from "$lib/stores/app.svelte";
  import type { Project, ProjectItemKind, TaskRow } from "$lib/ipc";
  import { taskTitleHtml } from "$lib/tasktime";
  import {
    PROJECT_COLORS,
    STATUS_LABEL,
    agoText,
    contentOf,
    initials,
    waitingDays,
    weeklyBricks,
  } from "$lib/projects";
  import { parseSqlUtc } from "$lib/tasktime";

  let p = $derived(app.selectedProject);

  $effect(() => {
    if (app.taskRowsStale) void app.loadTaskRows();
  });

  let c = $derived(
    p
      ? contentOf(p.id, app.projectLinks, {
          tasks: app.taskRows,
          notes: app.notes,
          blueprints: app.blueprints,
          boards: app.feedbackBoards,
        })
      : null,
  );

  let wip = $derived(c ? c.tasks.filter((t) => t.status === "wip") : []);
  let todo = $derived(c ? c.tasks.filter((t) => t.status === "open").sort((a, b) => waitingDays(b) - waitingDays(a)) : []);
  let done = $derived(
    c
      ? c.tasks
          .filter((t) => t.status === "done")
          .sort((a, b) => ((a.completedAt ?? "") < (b.completedAt ?? "") ? 1 : -1))
      : [],
  );
  let showAllDone = $state(false);
  let tab = $state<"overview" | "tasks">("overview");
  let openCount = $derived(wip.length + todo.length);
  // Overview: one filter over every title; each section shows its latest few
  // until expanded (a filter shows every match).
  const PEEK = 8;
  let find = $state("");
  let expanded = $state<Record<string, boolean>>({});
  let q = $derived(find.trim().toLowerCase());
  function shown<T extends { title: string; at: string }>(kind: string, items: T[]): { list: T[]; total: number } {
    const all = [...items]
      .filter((x) => !q || (x.title || "untitled").toLowerCase().includes(q))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    return { list: q || expanded[kind] ? all : all.slice(0, PEEK), total: all.length };
  }
  let doneShown = $derived(showAllDone ? done : done.slice(0, 6));

  const WEEKS = 18;
  let weeks = $derived(c ? weeklyBricks(c.tasks, WEEKS) : []);
  let tallest = $derived(Math.max(4, ...weeks.map((w) => w.done + w.open + w.stale)));
  let monthLabels = $derived.by(() => {
    const out: { i: number; label: string }[] = [];
    let prev = -1;
    weeks.forEach((w, i) => {
      const m = w.monday.getMonth();
      if (m !== prev) out.push({ i, label: w.monday.toLocaleDateString(undefined, { month: "short" }) });
      prev = m;
    });
    return out;
  });

  let since = $derived.by(() => {
    if (!p) return "";
    const d = parseSqlUtc(p.createdAt);
    return d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  });

  // ----- editing -----
  let editingName = $state(false);
  let nameDraft = $state("");
  let nameInput = $state<HTMLInputElement>();
  function startName() {
    if (!p) return;
    nameDraft = p.name;
    editingName = true;
    queueMicrotask(() => nameInput?.select());
  }
  function commitName() {
    editingName = false;
    const n = nameDraft.trim();
    if (p && n && n !== p.name) app.patchProject(p.id, { name: n });
  }

  let editingBrief = $state(false);
  let briefDraft = $state("");
  let briefInput = $state<HTMLTextAreaElement>();
  function startBrief() {
    if (!p) return;
    briefDraft = p.brief;
    editingBrief = true;
    queueMicrotask(() => briefInput?.focus());
  }
  function commitBrief() {
    editingBrief = false;
    if (p && briefDraft !== p.brief) app.patchProject(p.id, { brief: briefDraft.trim() });
  }

  let menu = $state<"status" | "color" | null>(null);
  function setStatus(s: Project["status"]) {
    menu = null;
    if (p && s !== p.status) app.patchProject(p.id, { status: s });
  }
  function setColor(col: string) {
    menu = null;
    if (p && col !== p.color) app.patchProject(p.id, { color: col });
  }

  // "New" creates a note, blueprint or board already in the project. Tasks are
  // made in Today / the Week planner, then attached here.
  function create(kind: "note" | "blueprint" | "board") {
    fabOpen = false;
    if (p) app.newInProject(kind, p.id);
  }

  // The New button floats bottom-right (like a note's Edit button) and opens
  // on hover; a short grace period lets the pointer reach the options.
  const NEW_KINDS = [
    { k: "note", label: "New note", letter: "N", color: "#2563eb" },
    { k: "blueprint", label: "New blueprint", letter: "B", color: "#0284c7" },
    { k: "board", label: "New board", letter: "K", color: "#e11d48" },
  ] as const;
  let fabOpen = $state(false);
  let fabTimer: ReturnType<typeof setTimeout> | undefined;
  function fabEnter() {
    clearTimeout(fabTimer);
    fabOpen = true;
  }
  function fabLeave() {
    clearTimeout(fabTimer);
    fabTimer = setTimeout(() => (fabOpen = false), 220);
  }
  function onWindowKey(e: KeyboardEvent) {
    if (fabOpen && e.key === "Escape") fabOpen = false;
  }

  // ＋ on a section attaches EXISTING items that have no project yet. The
  // picker stays open so several can be attached in a row.
  let attach = $state<ProjectItemKind | null>(null);
  let attachQ = $state("");
  let attachHi = $state(0);
  let attachInput = $state<HTMLInputElement>();
  type Cand = { id: number; title: string; meta: string; task: boolean };
  const RANK = { wip: 0, open: 1, done: 2 } as const;
  let candidates = $derived.by<Cand[]>(() => {
    const kind = attach;
    if (!kind) return [];
    const q = attachQ.trim().toLowerCase();
    const free = (id: number) => app.projectIdOf(kind, id) === null;
    if (kind === "task") {
      return app.taskRows
        .filter((t) => free(t.id) && (!q || t.text.toLowerCase().includes(q)))
        .sort((a, b) => RANK[a.status] - RANK[b.status])
        .slice(0, 60)
        .map((t) => ({
          id: t.id,
          title: t.text,
          meta: t.status === "done" ? `done ${doneLabel(t)}` : t.status === "wip" ? "in progress" : dayLabel(t),
          task: true,
        }));
    }
    const src: { id: number; title: string; archived: boolean; updatedAt: string }[] =
      kind === "note" ? app.notes : kind === "blueprint" ? app.blueprints : app.feedbackBoards;
    return src
      .filter((x) => !x.archived && free(x.id) && (!q || x.title.toLowerCase().includes(q)))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
      .slice(0, 60)
      .map((x) => ({ id: x.id, title: x.title || "Untitled", meta: edited(x.updatedAt), task: false }));
  });
  $effect(() => {
    void attachQ;
    void attach;
    attachHi = 0;
  });
  function openAttach(kind: ProjectItemKind) {
    menu = null;
    attach = attach === kind ? null : kind;
    attachQ = "";
    if (attach) queueMicrotask(() => attachInput?.focus());
  }
  function attachOne(id: number) {
    if (p && attach) void app.setProject(attach, id, p.id);
    attachInput?.focus();
  }
  function onAttachKey(e: KeyboardEvent) {
    const n = candidates.length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); attachHi = (attachHi + 1) % n; }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); attachHi = (attachHi - 1 + n) % n; }
    else if (e.key === "Enter" && n) { e.preventDefault(); attachOne(candidates[Math.min(attachHi, n - 1)].id); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); attach = null; }
  }
  function detach(kind: ProjectItemKind, id: number) {
    void app.setProject(kind, id, null);
  }
  const ATTACH_NOUN: Record<ProjectItemKind, string> = { task: "task", note: "note", blueprint: "blueprint", board: "board" };

  function dayLabel(t: TaskRow): string {
    if (t.isBacklog) return "Backlog";
    const d = new Date(t.listDate + "T00:00:00");
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function doneLabel(t: TaskRow): string {
    const d = parseSqlUtc(t.completedAt);
    return d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : dayLabel(t);
  }
  function noteDay(date: string): string {
    const d = new Date(date + "T00:00:00");
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function count(n: number, noun: string): string {
    return `${n} ${noun}${n === 1 ? "" : "s"}`;
  }
  function edited(s: string): string {
    const d = parseSqlUtc(s);
    return d ? agoText(d.getTime()) : "";
  }

  function onWindowDown(e: PointerEvent) {
    const el = e.target as Element;
    if (!el.closest(".menu-wrap")) {
      menu = null;
      attach = null;
    }
    if (!el.closest(".fab-wrap")) fabOpen = false;
  }
</script>

<svelte:window onpointerdown={onWindowDown} onkeydown={onWindowKey} />

{#if p && c}
  <div class="h-full min-h-0 overflow-y-auto" style:--pc={p.color}>
    <div class="mx-auto flex max-w-6xl flex-col gap-6 px-6 pb-28 pt-8 sm:px-10">
      <!-- header band -->
      <section class="band">
        <div class="flex min-w-0 flex-1 flex-col gap-2.5">
          <div class="flex flex-wrap items-center gap-3">
            <span class="menu-wrap relative">
              <button type="button" class="tile" title="Change colour" onclick={() => (menu = menu === "color" ? null : "color")}>{initials(p.name)}</button>
              {#if menu === "color"}
                <div class="menu colors">
                  {#each PROJECT_COLORS as col (col)}
                    <button type="button" class="sw" class:on={col === p.color} style:background={col} aria-label="Colour {col}" onclick={() => setColor(col)}></button>
                  {/each}
                </div>
              {/if}
            </span>
            {#if editingName}
              <input
                bind:this={nameInput}
                bind:value={nameDraft}
                onblur={commitName}
                onkeydown={(e) => { if (e.key === "Enter") commitName(); else if (e.key === "Escape") editingName = false; }}
                class="min-w-0 flex-1 rounded-md bg-white/70 px-1 text-[28px] font-bold tracking-tight text-neutral-900 outline-none dark:bg-black/30 dark:text-neutral-100"
                style="box-shadow: 0 0 0 2px var(--accent)"
              />
            {:else}
              <button type="button" class="truncate rounded-md text-left text-[28px] font-bold leading-tight tracking-tight text-neutral-900 hover:bg-white/50 dark:text-neutral-100 dark:hover:bg-black/20" title="Rename" onclick={startName}>{p.name}</button>
            {/if}
            <span class="menu-wrap relative">
              <button
                type="button"
                class="status-btn {p.status}"
                class:open={menu === "status"}
                aria-haspopup="menu"
                aria-expanded={menu === "status"}
                title="Change status, or delete the project"
                onclick={() => (menu = menu === "status" ? null : "status")}
              >
                <span class="sdot"></span>
                {STATUS_LABEL[p.status]}
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chev"><path d="M6 8l4 4 4-4" /></svg>
              </button>
              {#if menu === "status"}
                <div class="menu">
                  {#each ["active", "paused", "done"] as const as s (s)}
                    <button type="button" class="mi" class:on={s === p.status} onclick={() => setStatus(s)}>
                      <span class="status {s} pointer-events-none">{STATUS_LABEL[s]}</span>
                      <span class="text-xs text-neutral-500">{s === "active" ? "In the pickers, on the index" : s === "paused" ? "Kept, marked paused" : "Leaves the pickers"}</span>
                    </button>
                  {/each}
                  <div class="my-1 border-t border-neutral-100 dark:border-neutral-800"></div>
                  <button type="button" class="mi danger" onclick={() => { menu = null; app.removeProject(p!.id); }}>Delete project…</button>
                </div>
              {/if}
            </span>
            <span class="ml-auto flex items-center gap-2">
              <button
                type="button"
                class="iconbtn"
                style:color={p.pinned ? "#f59e0b" : undefined}
                title={p.pinned ? "Unpin" : "Pin to sidebar"}
                aria-label={p.pinned ? "Unpin" : "Pin to sidebar"}
                onclick={() => app.setProjectPinned(p!.id, !p!.pinned)}
              >
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
                  <path d="M10 1.5a.75.75 0 01.75.75v1.293l3.116 3.116a.75.75 0 01.184.74l-.842 2.526L15 11.5v.75a.75.75 0 01-.75.75H11v4l-1 1-1-1v-4H5.75A.75.75 0 015 12.25v-.75l1.792-1.575-.842-2.526a.75.75 0 01.184-.74L9.25 3.543V2.25A.75.75 0 0110 1.5z"/>
                </svg>
              </button>
            </span>
          </div>

          {#if editingBrief}
            <textarea
              bind:this={briefInput}
              bind:value={briefDraft}
              onblur={commitBrief}
              onkeydown={(e) => { if (e.key === "Escape") editingBrief = false; else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commitBrief(); }}
              rows="3"
              placeholder="What is this project about? Goal, links, context…"
              class="w-full max-w-2xl resize-none rounded-lg bg-white/70 px-3 py-2 text-sm leading-relaxed text-neutral-800 outline-none dark:bg-black/30 dark:text-neutral-200"
              style="box-shadow: 0 0 0 2px var(--accent)"
            ></textarea>
          {:else}
            <button type="button" class="brief" title="Edit brief" onclick={startBrief}>
              {#if p.brief}{p.brief}{:else}<span class="text-neutral-400">Add a brief — the goal, links, context…</span>{/if}
            </button>
          {/if}

          <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
            <span>Since {since}</span>
            <span><b>{c.notes.length}</b> {c.notes.length === 1 ? "note" : "notes"}</span>
            <span><b>{c.blueprints.length}</b> {c.blueprints.length === 1 ? "blueprint" : "blueprints"}</span>
            <span><b>{c.boards.length}</b> {c.boards.length === 1 ? "board" : "boards"}</span>
          </div>
        </div>
      </section>

      <!-- tabs: the material first, tasks one click away -->
      <div class="tabs" role="tablist" aria-label="Project content">
        <button type="button" role="tab" class="tab" class:on={tab === "overview"} aria-selected={tab === "overview"} onclick={() => (tab = "overview")}>
          Overview
          <span class="tc">{c.notes.length + c.blueprints.length + c.boards.length}</span>
        </button>
        <button type="button" role="tab" class="tab" class:on={tab === "tasks"} aria-selected={tab === "tasks"} onclick={() => (tab = "tasks")}>
          Tasks
          <span class="tc">{openCount ? `${openCount} open` : c.tasks.length}</span>
        </button>
      </div>

      {#if tab === "overview"}
        <div class="flex flex-col gap-6">
          {#if c.notes.length + c.blueprints.length + c.boards.length > PEEK}
            <input bind:value={find} class="filter" placeholder="Filter notes, blueprints and boards…" aria-label="Filter this project's items" onkeydown={(e) => { if (e.key === "Escape") find = ""; }} />
          {/if}
          {@render group("Notes", "note", "N", "#2563eb", c.notes.map((n) => ({ id: n.id, title: n.title, at: n.updatedAt, meta: noteDay(n.date) })), (id) => app.selectNote(id))}
          {@render group("Blueprints", "blueprint", "B", "#0284c7", c.blueprints.map((b) => ({ id: b.id, title: b.title, at: b.updatedAt, meta: count(b.nodeCount, "card") })), (id) => app.openBlueprint(id))}
          {@render group("Boards", "board", "K", "#e11d48", c.boards.map((b) => ({ id: b.id, title: b.title, at: b.updatedAt, meta: count(b.cardCount, "card") })), (id) => app.openFeedbackBoard(id))}
          {#if q && ![...c.notes, ...c.blueprints, ...c.boards].some((x) => (x.title || "untitled").toLowerCase().includes(q))}
            <p class="text-sm text-neutral-400">Nothing in this project matches “{find.trim()}”.</p>
          {/if}
        </div>
      {:else}
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">

        <!-- work -->
        <section class="flex min-w-0 flex-col gap-2.5">
          <div class="flex items-center gap-2">
            <h2 class="text-[15px] font-bold text-neutral-900 dark:text-neutral-100">Work</h2>
            <span class="text-xs text-neutral-500 dark:text-neutral-400">{wip.length + todo.length} open · {done.length} done</span>
            <span class="flex-1"></span>
            {@render attachBtn("task", "Attach tasks")}
          </div>
          <div class="box">
            {#if c.tasks.length === 0}
              <p class="px-4 py-8 text-center text-sm text-neutral-400">No tasks yet. Create them in Today or the Week planner, then attach them with ＋ (or from the chip in the task window).</p>
            {/if}
            {#if wip.length}
              <div class="sec wip">In progress</div>
              {#each wip as t (t.id)}{@render row(t, "wip")}{/each}
            {/if}
            {#if todo.length}
              <div class="sec">To do</div>
              {#each todo as t (t.id)}{@render row(t, "open")}{/each}
            {/if}
            {#if done.length}
              <div class="sec done">Recently done</div>
              {#each doneShown as t (t.id)}{@render row(t, "done")}{/each}
              {#if done.length > 6}
                <button type="button" class="more" onclick={() => (showAllDone = !showAllDone)}>
                  {showAllDone ? "Show only the latest 6" : `Show all ${done.length} finished →`}
                </button>
              {/if}
            {/if}
          </div>
        </section>

        <!-- weekly bricks -->
        <aside class="box self-start p-4">
        <div class="bricks">
          <div class="flex justify-between text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <span>Done per week</span><span class="font-medium normal-case tracking-normal text-neutral-400">hollow = still open</span>
          </div>
          <div class="cols">
            {#each weeks as w, i (i)}
              <div class="col" title="Week of {w.monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: {w.done} done{w.open + w.stale ? `, ${w.open + w.stale} open` : ''}">
                {#each Array(w.done) as _, k (k)}<span class="b" style:height="{Math.min(8, 96 / tallest - 2)}px"></span>{/each}
                {#each Array(w.open) as _, k (k)}<span class="b open" style:height="{Math.min(8, 96 / tallest - 2)}px"></span>{/each}
                {#each Array(w.stale) as _, k (k)}<span class="b stale" style:height="{Math.min(8, 96 / tallest - 2)}px"></span>{/each}
                {#if w.done + w.open + w.stale === 0}<span class="b none"></span>{/if}
              </div>
            {/each}
          </div>
          <div class="months">
            {#each monthLabels as m (m.i)}<span style:left="{(m.i / WEEKS) * 100}%">{m.label}</span>{/each}
          </div>
        </div>
        </aside>
      </div>
      {/if}
    </div>
  </div>

  <!-- New: a floating button bottom-right; hover shows what it can create -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="fab-wrap" style="right: calc(1.5rem + var(--split-ref-w, 0px))" onmouseenter={fabEnter} onmouseleave={fabLeave}>
    {#if fabOpen}
      <div class="fab-opts" role="menu" aria-label="Create in this project">
        {#each NEW_KINDS as o, i (o.k)}
          <button type="button" role="menuitem" class="fab-opt" style:animation-delay="{(NEW_KINDS.length - 1 - i) * 35}ms" onclick={() => create(o.k)}>
            <span class="fab-lbl">{o.label}</span>
            <span class="fab-ic" style:background={o.color}>{o.letter}</span>
          </button>
        {/each}
      </div>
    {/if}
    <button
      type="button"
      class="fab"
      class:open={fabOpen}
      aria-label="New in this project"
      aria-haspopup="menu"
      aria-expanded={fabOpen}
      title="New note, blueprint or board in this project"
      onclick={() => (fabOpen = !fabOpen)}
    >
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" class="h-5 w-5"><path d="M10 4v12M4 10h12" /></svg>
      <span>New</span>
    </button>
  </div>
{:else}
  <div class="grid h-full place-items-center text-sm text-neutral-400">This project no longer exists.</div>
{/if}

{#snippet row(t: TaskRow, kind: "wip" | "open" | "done")}
  {@const wait = waitingDays(t)}
  <div class="trow" role="button" tabindex="0" onclick={() => app.selectTodo(t.id)} onkeydown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) app.selectTodo(t.id); }}>
    <span class="cb {kind}">{kind === "done" ? "✓" : ""}</span>
    <span class="tt {kind === 'done' ? 'text-neutral-500 dark:text-neutral-400' : 'text-neutral-900 dark:text-neutral-100'}">{@html taskTitleHtml(t.text)}</span>
    {#if kind === "wip"}
      <span class="pill amber">In progress</span>
    {:else if kind === "open" && wait >= 7}
      <span class="pill rust">waiting {wait}d</span>
    {:else if kind === "open" && t.isBacklog}
      <span class="pill">backlog</span>
    {/if}
    <span class="w-14 shrink-0 text-right text-[11px] text-neutral-400">{kind === "done" ? doneLabel(t) : dayLabel(t)}</span>
    {@render detachBtn("task", t.id)}
  </div>
{/snippet}

{#snippet attachBtn(kind: ProjectItemKind, title: string)}
  <span class="menu-wrap relative">
    <button type="button" class="newbtn" class:on={attach === kind} {title} aria-label={title} aria-expanded={attach === kind} onclick={() => openAttach(kind)}>＋</button>
    {#if attach === kind}
      <div class="menu right attach">
        <input
          bind:this={attachInput}
          bind:value={attachQ}
          class="find"
          placeholder="Find a {ATTACH_NOUN[kind]} with no project…"
          aria-label="Find a {ATTACH_NOUN[kind]} to attach"
          onkeydown={onAttachKey}
        />
        {#if candidates.length === 0}
          <p class="px-2.5 py-3 text-xs text-neutral-400">
            {attachQ.trim() ? "Nothing matches." : `Every ${ATTACH_NOUN[kind]} already has a project.`}
          </p>
        {:else}
          <ul role="listbox" aria-label="Attach to this project">
            {#each candidates as cd, i (cd.id)}
              <li
                role="option"
                aria-selected={i === attachHi}
                class:hi={i === attachHi}
                onmousedown={(e) => { e.preventDefault(); attachOne(cd.id); }}
                onmouseenter={() => (attachHi = i)}
              >
                <span class="plus">＋</span>
                <span class="ct">{#if cd.task}{@html taskTitleHtml(cd.title)}{:else}{cd.title}{/if}</span>
                <span class="cm">{cd.meta}</span>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="keys"><span>↑↓ move</span><span>Enter attach</span><span>Esc close</span></div>
      </div>
    {/if}
  </span>
{/snippet}

{#snippet detachBtn(kind: ProjectItemKind, id: number)}
  <button
    type="button"
    class="detach"
    title="Remove from this project (keeps the {ATTACH_NOUN[kind]})"
    aria-label="Remove from this project"
    onclick={(e) => { e.stopPropagation(); detach(kind, id); }}
  >×</button>
{/snippet}

{#snippet group(label: string, kind: ProjectItemKind, letter: string, color: string, items: { id: number; title: string; at: string; meta: string }[], open: (id: number) => void)}
  {@const v = shown(kind, items)}
  {#if !q || v.total > 0}
    <section class="flex flex-col gap-2">
      <div class="flex items-center gap-2">
        <h2 class="text-[15px] font-bold text-neutral-900 dark:text-neutral-100">{label}</h2>
        <span class="text-xs text-neutral-400">{q ? `${v.total} of ${items.length}` : items.length}</span>
        <span class="flex-1"></span>
        {@render attachBtn(kind, `Attach ${label.toLowerCase()}`)}
      </div>
      <div class="box">
        {#if items.length === 0}
          <p class="px-4 py-3.5 text-xs text-neutral-400">None yet — ＋ attaches an existing one, New creates one.</p>
        {:else}
          {#each v.list as it (it.id)}
            <div class="irow" role="button" tabindex="0" onclick={() => open(it.id)} onkeydown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) open(it.id); }}>
              <span class="lt" style:background={color}>{letter}</span>
              <span class="it">{it.title || "Untitled"}</span>
              {#if it.meta}<span class="im">{it.meta}</span>{/if}
              <span class="ie">{edited(it.at)}</span>
              {@render detachBtn(kind, it.id)}
            </div>
          {/each}
          {#if !q && v.total > PEEK}
            <button type="button" class="more" onclick={() => (expanded = { ...expanded, [kind]: !expanded[kind] })}>
              {expanded[kind] ? `Show only the latest ${PEEK}` : `Show all ${v.total} ${label.toLowerCase()} →`}
            </button>
          {/if}
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

<style>
  .band {
    display: flex; flex-wrap: wrap; gap: 28px; padding: 22px 24px; border-radius: 16px;
    background: color-mix(in srgb, var(--accent) 9%, #fff); border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
  }
  :global(.dark) .band { background: color-mix(in srgb, var(--accent) 14%, #161618); }
  .tile {
    width: 40px; height: 40px; flex-shrink: 0; display: grid; place-items: center; border-radius: 11px;
    background: var(--pc); color: #fff; font-size: 16px; font-weight: 800;
  }
  .status { font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
  .status.active { background: color-mix(in srgb, var(--accent) 14%, transparent); color: color-mix(in srgb, var(--accent) 78%, #000); }
  .status.paused { background: color-mix(in srgb, var(--accent) 7%, #f4f4f5); color: color-mix(in srgb, var(--accent) 45%, #52525b); border: 1px dashed color-mix(in srgb, var(--accent) 35%, #a1a1aa); }
  .status.done { background: #f4f4f5; color: #52525b; }
  :global(.dark) .status.active { background: color-mix(in srgb, var(--accent) 22%, transparent); color: color-mix(in srgb, var(--accent) 60%, #fff); }
  :global(.dark) .status.paused { background: color-mix(in srgb, var(--accent) 8%, #27272a); color: color-mix(in srgb, var(--accent) 40%, #d4d4d8); border: 1px dashed color-mix(in srgb, var(--accent) 35%, #52525b); }
  :global(.dark) .status.done { background: #27272a; color: #a1a1aa; }
  /* the status control: a real button (border, chevron, hover), not a badge */
  .status-btn {
    display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 10px 0 11px; border-radius: 9px;
    font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer;
    color: #27272a; background: #fff; border: 1px solid #d4d4d8;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
    transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
  }
  .status-btn:hover, .status-btn.open { border-color: #a1a1aa; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08); }
  .status-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  :global(.dark) .status-btn { color: #e4e4e7; background: #232326; border-color: #3f3f46; }
  :global(.dark) .status-btn:hover, :global(.dark) .status-btn.open { border-color: #71717a; }
  .sdot { width: 8px; height: 8px; border-radius: 99px; }
  .status-btn.active .sdot { background: var(--accent-2, var(--accent)); }
  .status-btn.paused .sdot { background: transparent; border: 1.5px solid var(--accent); box-sizing: border-box; }
  .status-btn.done .sdot { background: #a1a1aa; }
  .chev { width: 14px; height: 14px; color: #71717a; transition: transform 0.15s; }
  .status-btn.open .chev { transform: rotate(180deg); }
  .menu {
    position: absolute; left: 0; top: calc(100% + 6px); z-index: 30; min-width: 240px; padding: 6px; border-radius: 12px;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16);
  }
  :global(.dark) .menu { background: #18181b; border-color: #2e2e33; }
  .menu.colors { min-width: 0; display: grid; grid-template-columns: repeat(5, 26px); gap: 6px; padding: 10px; }
  .sw { width: 26px; height: 26px; border-radius: 8px; }
  .sw.on { box-shadow: 0 0 0 2px #fff, 0 0 0 4px currentColor; color: #18181b; }
  :global(.dark) .sw.on { box-shadow: 0 0 0 2px #18181b, 0 0 0 4px #f4f4f5; }
  .mi { display: flex; width: 100%; flex-direction: column; align-items: flex-start; gap: 3px; padding: 7px 9px; border-radius: 8px; text-align: left; }
  .mi:hover, .mi.on { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .mi.danger { flex-direction: row; font-size: 13px; color: #dc2626; }
  .brief { max-width: 42rem; text-align: left; font-size: 14px; line-height: 1.55; color: #3f3f46; white-space: pre-line; border-radius: 6px; }
  .brief:hover { background: rgba(255, 255, 255, 0.5); }
  :global(.dark) .brief { color: #d4d4d8; }
  :global(.dark) .brief:hover { background: rgba(0, 0, 0, 0.2); }
  b { color: #18181b; font-weight: 700; }
  :global(.dark) b { color: #f4f4f5; }

  .bricks { width: 100%; display: flex; flex-direction: column; gap: 6px; }
  .cols { height: 100px; display: flex; align-items: flex-end; gap: 4px; }
  .col { flex: 1; display: flex; flex-direction: column-reverse; gap: 2px; }
  .b { display: block; border-radius: 2px; background: var(--accent-2, var(--accent)); }
  .b.open { background: transparent; border: 1.5px solid var(--accent-2, var(--accent)); box-sizing: border-box; }
  .b.stale { background: transparent; border: 1.5px solid #c2410c; box-sizing: border-box; }
  .b.none { height: 3px; background: color-mix(in srgb, var(--accent) 15%, transparent); }
  .months { position: relative; height: 14px; font-size: 10px; color: #a1a1aa; }
  .months span { position: absolute; top: 0; }

  .box { border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden; background: #fff; }
  :global(.dark) .box { background: #18181b; border-color: #2e2e33; }
  .menu.right { left: auto; right: 0; }
  .mi.row { flex-direction: row; align-items: center; gap: 10px; }
  .menu.attach { width: 340px; padding: 6px; }
  .find {
    width: 100%; height: 32px; box-sizing: border-box; padding: 0 10px; margin-bottom: 4px; border-radius: 8px;
    border: 1px solid transparent; background: #f4f4f5; color: inherit; font-size: 13px; outline: none;
  }
  .find:focus { border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
  :global(.dark) .find { background: #232326; }
  .attach ul { list-style: none; margin: 0; padding: 0; max-height: 300px; overflow-y: auto; }
  .attach li { display: flex; align-items: center; gap: 9px; height: 34px; padding: 0 10px; border-radius: 8px; cursor: pointer; font-size: 13px; }
  .attach li.hi { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .attach .plus { color: var(--accent); font-weight: 700; width: 12px; }
  .attach .ct { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #18181b; }
  :global(.dark) .attach .ct { color: #f4f4f5; }
  .attach .cm { flex-shrink: 0; font-size: 11px; color: #a1a1aa; }
  .keys { display: flex; gap: 12px; margin-top: 4px; padding: 7px 10px 3px; border-top: 1px solid #f0f0f2; font-size: 11px; color: #a1a1aa; }
  :global(.dark) .keys { border-color: #2a2a2e; }
  .detach {
    width: 22px; height: 22px; flex-shrink: 0; display: grid; place-items: center; border-radius: 6px;
    font-size: 15px; line-height: 1; color: #a1a1aa; opacity: 0; transition: opacity 0.12s, color 0.12s, background 0.12s;
  }
  .trow:hover .detach, .irow:hover .detach, .detach:focus-visible { opacity: 1; }
  .detach:hover { color: #dc2626; background: rgba(220, 38, 38, 0.08); }
  .iconbtn {
    width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px; color: #71717a;
    background: rgba(255, 255, 255, 0.7); border: 1px solid #e4e4e7;
  }
  .iconbtn:hover { color: var(--accent); }
  :global(.dark) .iconbtn { background: rgba(0, 0, 0, 0.25); border-color: #3f3f46; color: #a1a1aa; }
  .fab-wrap { position: fixed; bottom: 1.5rem; z-index: 20; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  /* options stack above the button; the wrapper's box spans the gap, so
     moving up to them never fires mouseleave */
  .fab-opts { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; padding-bottom: 2px; }
  .fab-opt { display: inline-flex; align-items: center; gap: 10px; animation: fab-in 0.16s ease-out both; }
  .fab-lbl {
    padding: 5px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 600; white-space: nowrap;
    color: #27272a; background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
  :global(.dark) .fab-lbl { color: #e4e4e7; background: #232326; border-color: #3f3f46; }
  .fab-ic {
    width: 40px; height: 40px; display: grid; place-items: center; border-radius: 999px; margin-right: 4px;
    color: #fff; font-size: 14px; font-weight: 800; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
    transition: transform 0.12s;
  }
  .fab-opt:hover .fab-ic, .fab-opt:focus-visible .fab-ic { transform: scale(1.08); }
  .fab-opt:hover .fab-lbl { color: var(--accent); }
  .fab {
    display: inline-flex; align-items: center; gap: 7px; height: 44px; padding: 0 18px 0 14px; border-radius: 999px;
    font-size: 14px; font-weight: 600; color: #fff; background: var(--accent);
    box-shadow: 0 8px 22px color-mix(in srgb, var(--accent) 35%, rgba(0, 0, 0, 0.25));
    transition: filter 0.15s;
  }
  .fab:hover, .fab.open { filter: brightness(1.08); }
  .fab svg { transition: transform 0.2s; }
  .fab.open svg { transform: rotate(45deg); }
  @keyframes fab-in { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .fab-opt { animation: none; } .fab svg { transition: none; } }
  .newbtn.on { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .sec { padding: 7px 14px; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #52525b; background: #fafafa; border-bottom: 1px solid #f0f0f2; }
  .sec.wip { color: #b45309; }
  .sec.done { color: color-mix(in srgb, var(--accent-2, var(--accent)) 80%, #000); }
  :global(.dark) .sec { background: #1c1c1f; border-color: #26262a; color: #a1a1aa; }
  :global(.dark) .sec.wip { color: #fcd34d; }
  :global(.dark) .sec.done { color: color-mix(in srgb, var(--accent) 60%, #fff); }
  /* tabs */
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid #e4e4e7; margin-bottom: -6px; }
  :global(.dark) .tabs { border-color: #2e2e33; }
  .tab {
    display: inline-flex; align-items: center; gap: 7px; padding: 8px 12px 9px; margin-bottom: -1px;
    font-size: 14px; font-weight: 600; color: #71717a; border-bottom: 2px solid transparent;
  }
  .tab:hover { color: #27272a; }
  .tab.on { color: #18181b; border-bottom-color: var(--accent); }
  :global(.dark) .tab:hover, :global(.dark) .tab.on { color: #f4f4f5; }
  .tc { font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 999px; background: #f4f4f5; color: #71717a; }
  .tab.on .tc { background: color-mix(in srgb, var(--accent) 14%, transparent); color: color-mix(in srgb, var(--accent) 78%, #000); }
  :global(.dark) .tc { background: #27272a; color: #a1a1aa; }
  :global(.dark) .tab.on .tc { color: color-mix(in srgb, var(--accent) 60%, #fff); }
  /* material lists */
  .filter {
    width: 100%; max-width: 420px; height: 34px; box-sizing: border-box; padding: 0 12px; border-radius: 9px;
    border: 1px solid #e4e4e7; background: #fff; color: inherit; font-size: 13px; outline: none;
  }
  .filter:focus { border-color: color-mix(in srgb, var(--accent) 55%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent); }
  :global(.dark) .filter { background: #18181b; border-color: #2e2e33; }
  .irow { cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 9px 14px; border-bottom: 1px solid #f4f4f5; }
  .irow:last-child { border-bottom: 0; }
  .irow:hover { background: color-mix(in srgb, var(--accent) 6%, transparent); }
  .irow:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  :global(.dark) .irow { border-color: #222225; }
  .it { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; color: #18181b; }
  :global(.dark) .it { color: #f4f4f5; }
  .im { flex-shrink: 0; width: 96px; text-align: right; font-size: 12px; color: #71717a; }
  .ie { flex-shrink: 0; width: 92px; text-align: right; font-size: 12px; color: #a1a1aa; }
  @media (max-width: 640px) { .im { display: none; } }
  .trow { cursor: pointer; display: flex; width: 100%; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid #f4f4f5; text-align: left; }
  :global(.dark) .trow { border-color: #222225; }
  .trow:hover { background: color-mix(in srgb, var(--accent) 6%, transparent); }
  .tt { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
  .cb { width: 15px; height: 15px; flex-shrink: 0; display: grid; place-items: center; border-radius: 4px; border: 1.5px solid #d4d4d8; font-size: 10px; color: #fff; }
  .cb.wip { border-color: #d97706; }
  .cb.done { border-color: var(--accent-2, var(--accent)); background: var(--accent-2, var(--accent)); }
  .pill { flex-shrink: 0; font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: #f4f4f5; color: #71717a; }
  .pill.amber { background: #fef3c7; color: #b45309; }
  .pill.rust { background: #ffedd5; color: #c2410c; }
  :global(.dark) .pill { background: #27272a; color: #a1a1aa; }
  :global(.dark) .pill.amber { background: rgba(217, 119, 6, 0.2); color: #fcd34d; }
  :global(.dark) .pill.rust { background: rgba(194, 65, 12, 0.22); color: #fdba74; }
  .more { width: 100%; padding: 9px 14px; text-align: left; font-size: 12px; color: #71717a; }
  .more:hover { color: var(--accent); }
  .lt { width: 22px; height: 22px; flex-shrink: 0; display: grid; place-items: center; border-radius: 6px; color: #fff; font-size: 11px; font-weight: 700; }
  .newbtn {
    width: 26px; height: 26px; display: grid; place-items: center; border-radius: 8px; font-size: 15px;
    color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .newbtn:hover { background: color-mix(in srgb, var(--accent) 20%, transparent); }
</style>
