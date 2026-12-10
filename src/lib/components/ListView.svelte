<script lang="ts">
  import { fade } from "svelte/transition";
  import { flip } from "svelte/animate";
  import { app } from "$lib/stores/app.svelte";
  import { checkinSrc, type Todo } from "$lib/ipc";
  import TodoRow from "$lib/components/TodoRow.svelte";
  import IdChip from "$lib/components/IdChip.svelte";
  import CheckinLightbox from "$lib/components/CheckinLightbox.svelte";
  import VoiceOrb from "$lib/components/VoiceOrb.svelte";
  import TaskQuickAdd from "$lib/components/TaskQuickAdd.svelte";
  import { parseSqlUtc, tagColor, taskTitleHtml } from "$lib/tasktime";

  let dragId = $state<number | null>(null);
  let qaInput: HTMLInputElement | undefined = $state();
  let checkinOpen = $state(false);

  let isBacklog = $derived(app.selected?.isBacklog ?? false);
  // Check-in GIFs captured for this list (newest first).
  let listCheckins = $derived(
    app.selected ? app.checkins.filter((c) => c.listId === app.selected!.id) : [],
  );
  // Voice notes recorded for this list (newest first).
  let listVoiceNotes = $derived(
    app.selected ? app.voiceNotes.filter((v) => v.listId === app.selected!.id) : [],
  );
  // The full voice-note list (with delete) is tucked away; the header orb plays
  // the latest note. Clicking the orb's label expands the list.
  let voiceListOpen = $state(false);
  let recordingThis = $derived(
    app.selected != null && app.recordingListId === app.selected.id,
  );

  // "1:04" from milliseconds.
  function fmtDuration(ms: number): string {
    const s = Math.round(ms / 1000);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, "0")}`;
  }

  // Live elapsed time while recording (ticks every 250ms from the store's start).
  let recElapsed = $state(0);
  $effect(() => {
    if (!recordingThis) {
      recElapsed = 0;
      return;
    }
    const tick = () => (recElapsed = Date.now() - app.recordingStartedAt);
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  });
  let total = $derived(app.todos.length);
  let done = $derived(app.todos.filter((t) => t.completed).length);
  let progressPct = $derived(total === 0 ? 0 : Math.round((done / total) * 100));
  let allDone = $derived(total > 0 && done === total);

  // Sprint 69: split the list into workflow sections.
  let wipTodos = $derived(app.todos.filter((t) => t.status === "wip"));
  let openTodos = $derived(app.todos.filter((t) => t.status === "open"));
  let doneTodos = $derived(app.todos.filter((t) => t.status === "done"));

  // A 1s clock that only ticks while something is in progress — drives the
  // live work-time badges on WIP rows.
  let now = $state(Date.now());
  $effect(() => {
    if (wipTodos.length === 0) return;
    now = Date.now();
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });

  let prettyDate = $derived(
    app.selected
      ? new Date(app.selected.date + "T00:00:00").toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })
      : "",
  );

  // Focus quick-add input whenever the selected list changes; close the
  // check-in popover so it never lingers with another list's GIF.
  $effect(() => {
    if (app.selected) {
      checkinOpen = false;
      voiceListOpen = false;
      queueMicrotask(() => qaInput?.focus());
    }
  });

  // ----- Pointer-based reorder -----
  // HTML5 drag-and-drop is unreliable in WKWebView, especially when the
  // drag source is inside an interactive element. We use pointer events
  // and elementFromPoint to find the row under the cursor.
  function handlePointerDown(id: number, e: PointerEvent) {
    if (e.button !== 0) return; // left button only
    e.preventDefault();
    dragId = id;
  }

  function findRowIdUnderPointer(x: number, y: number): number | null {
    const el = document.elementFromPoint(x, y);
    const li = el?.closest("li[data-todo-id]");
    if (!li) return null;
    const id = Number(li.getAttribute("data-todo-id"));
    return Number.isFinite(id) ? id : null;
  }

  function handlePointerMove(e: PointerEvent) {
    if (dragId === null) return;
    const targetId = findRowIdUnderPointer(e.clientX, e.clientY);
    if (targetId === null || targetId === dragId) return;
    const fromIdx = app.todos.findIndex((t) => t.id === dragId);
    const toIdx = app.todos.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    // Reorder only within the same workflow section (Sprint 69).
    if (app.todos[fromIdx].status !== app.todos[toIdx].status) return;
    const next = app.todos.slice();
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    app.reorderLocal(next.map((t) => t.id));
  }

  async function handlePointerUp() {
    if (dragId === null) return;
    dragId = null;
    await app.commitReorder();
  }

  $effect(() => {
    if (dragId === null) return;
    const onMove = (e: PointerEvent) => handlePointerMove(e);
    const onUp = () => handlePointerUp();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  });

  // ----- Title rename -----
  let editingTitle = $state(false);
  let titleDraft = $state("");
  let titleInput: HTMLInputElement | undefined = $state();

  function startTitleEdit() {
    if (!app.selected) return;
    titleDraft = app.selected.title;
    editingTitle = true;
    queueMicrotask(() => titleInput?.focus());
  }

  async function commitTitleEdit() {
    editingTitle = false;
    const next = titleDraft.trim();
    if (!next || !app.selected || next === app.selected.title) return;
    await app.renameSelected(next);
  }

  function cancelTitleEdit() {
    editingTitle = false;
  }

  function onTitleKey(e: KeyboardEvent) {
    if (e.key === "Enter") commitTitleEdit();
    else if (e.key === "Escape") cancelTitleEdit();
  }

  // Backlog drawer (Sprint 84): the backlog's open tasks, folded out under the
  // add field on a day's list. Open/closed is remembered per device.
  let backlogOpen = $state(
    (() => {
      try {
        return localStorage.getItem("listBacklogOpen") === "1";
      } catch {
        return false;
      }
    })(),
  );
  function toggleBacklog() {
    backlogOpen = !backlogOpen;
    try {
      localStorage.setItem("listBacklogOpen", backlogOpen ? "1" : "0");
    } catch {
      /* private mode */
    }
  }
  $effect(() => {
    if (backlogOpen && !isBacklog && app.selected) void app.loadBacklogTodos();
  });
  let isTodayList = $derived(app.selected?.date === new Date().toLocaleDateString("en-CA"));
</script>

{#if app.selected}
  <main class="mx-auto flex min-h-full w-full max-w-2xl flex-col px-8 py-10">
    <header class="mb-6 flex items-end justify-between">
      <div class="min-w-0 flex-1">
        {#if isBacklog}
          <h1 class="truncate text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            Backlog
          </h1>
          <p class="mt-1 text-xs uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
            Unscheduled tasks
          </p>
        {:else if editingTitle}
          <input
            bind:this={titleInput}
            bind:value={titleDraft}
            onblur={commitTitleEdit}
            onkeydown={onTitleKey}
            class="w-full rounded-md border-none bg-transparent px-1 py-0 text-2xl font-semibold tracking-tight text-neutral-900 outline-none ring-2 ring-blue-500/40 focus:ring-blue-500 dark:text-neutral-100"
          />
        {:else}
          <button
            type="button"
            class="truncate rounded-md text-left text-2xl font-semibold tracking-tight text-neutral-900 transition-colors hover:bg-neutral-200/40 dark:text-neutral-100 dark:hover:bg-neutral-700/30"
            onclick={startTitleEdit}
          >
            {app.selected.title}
          </button>
          <p class="mt-1 flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
            <span>{prettyDate} · {app.selected.date}</span>
            <IdChip kind="list" id={app.selected.id} />
          </p>
        {/if}
      </div>
      <div class="ml-4 flex shrink-0 items-center gap-3">
        {#if total > 0}
          <p
            class="text-sm font-medium"
            class:text-green-600={allDone}
            class:dark:text-green-400={allDone}
            class:text-neutral-500={!allDone}
            class:dark:text-neutral-400={!allDone}
          >
            {done} / {total}
          </p>
        {/if}
        {#if listCheckins.length > 0}
          <!-- Live miniature of the most recent check-in; click to enlarge. -->
          <button
            type="button"
            class="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-neutral-200/80 shadow-sm transition-transform hover:scale-110 dark:border-neutral-700/70"
            title="View check-in"
            aria-label="View check-in"
            onclick={() => (checkinOpen = true)}
          >
            <img src={checkinSrc(listCheckins[0].path)} alt="Check-in" class="h-full w-full object-cover" />
            {#if listCheckins.length > 1}
              <span class="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-[9px] font-semibold leading-tight text-white">
                {listCheckins.length}
              </span>
            {/if}
          </button>
        {/if}
        {#if !isBacklog}
          <!-- Take / replace this list's camera check-in. -->
          <button
            type="button"
            class="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-200 hover:text-neutral-700 disabled:opacity-50 dark:text-neutral-500 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
            disabled={app.capturingCheckin}
            title={listCheckins.length > 0 ? "Retake check-in (replaces the current one)" : "Take a camera check-in"}
            aria-label="Take a camera check-in"
            onclick={() => app.selected && app.captureListCheckin(app.selected.id)}
          >
            {#if app.capturingCheckin}
              <svg viewBox="0 0 20 20" fill="none" class="h-4 w-4 animate-spin"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="2" stroke-dasharray="34" stroke-dashoffset="10" stroke-linecap="round"/></svg>
            {:else}
              <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
                <path d="M4 5a2 2 0 00-2 2v7a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.382a1 1 0 01-.894-.553l-.448-.894A1 1 0 0011.382 3H8.618a1 1 0 00-.894.553l-.448.894A1 1 0 016.382 5H4z"/>
                <circle cx="10" cy="10.5" r="2.75" fill="none" stroke="white" stroke-width="1.2"/>
              </svg>
            {/if}
          </button>
          <!-- Record / stop a voice note for this list. -->
          {#if recordingThis}
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-md bg-red-600 px-2 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700"
              title="Stop recording & save"
              aria-label="Stop recording"
              onclick={() => app.stopVoiceNote()}
            >
              <span class="h-2.5 w-2.5 animate-pulse rounded-sm bg-white"></span>
              Stop <span class="tabular-nums">{fmtDuration(recElapsed)}</span>
            </button>
          {:else}
            <button
              type="button"
              class="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-200 hover:text-neutral-700 disabled:opacity-50 dark:text-neutral-500 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
              disabled={app.recordingListId !== null}
              title="Record a voice note"
              aria-label="Record a voice note"
              onclick={() => app.selected && app.startVoiceNote(app.selected.id)}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
                <path d="M10 2a3 3 0 00-3 3v5a3 3 0 006 0V5a3 3 0 00-3-3z"/>
                <path d="M5.5 9.5a.75.75 0 011.5 0 3 3 0 006 0 .75.75 0 011.5 0 4.5 4.5 0 01-3.75 4.44V16h2a.75.75 0 010 1.5h-5.5a.75.75 0 010-1.5h2v-2.06A4.5 4.5 0 015.5 9.5z"/>
              </svg>
            </button>
          {/if}
        {/if}
        {#if !isBacklog}
        <button
          type="button"
          class="rounded-md p-1.5 transition-colors"
          class:text-amber-500={app.selected.pinned}
          class:hover:bg-amber-50={app.selected.pinned}
          class:dark:hover:bg-amber-950={app.selected.pinned}
          class:text-neutral-400={!app.selected.pinned}
          class:hover:bg-neutral-200={!app.selected.pinned}
          class:dark:text-neutral-500={!app.selected.pinned}
          class:dark:hover:bg-neutral-700={!app.selected.pinned}
          aria-label={app.selected.pinned ? "Unpin" : "Pin"}
          title={app.selected.pinned ? "Unpin" : "Pin to sidebar"}
          onclick={() => app.toggleSelectedListPin()}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
            <path d="M10 1.5a.75.75 0 01.75.75v1.293l3.116 3.116a.75.75 0 01.184.74l-.842 2.526L15 11.5v.75a.75.75 0 01-.75.75H11v4l-1 1-1-1v-4H5.75A.75.75 0 015 12.25v-.75l1.792-1.575-.842-2.526a.75.75 0 01.184-.74L9.25 3.543V2.25A.75.75 0 0110 1.5z"/>
          </svg>
        </button>
        <button
          type="button"
          class="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-neutral-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          aria-label="Delete this list"
          onclick={() => app.deleteSelected()}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
            <path
              fill-rule="evenodd"
              d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
        {/if}
      </div>
    </header>

    {#if !isBacklog && listVoiceNotes.length > 0}
      <!-- Voice-note orb on its own row (keeps the header uncluttered): plays
           the latest note, breathes until first played; the label expands the
           full list. -->
      <div class="mb-5 flex justify-center">
        <VoiceOrb
          note={listVoiceNotes[0]}
          size="xl"
          label
          labelSide="below"
          labelHint={listVoiceNotes.length > 1 ? `· ${listVoiceNotes.length} ${voiceListOpen ? "▴" : "▾"}` : voiceListOpen ? "▴" : "▾"}
          onLabelClick={() => (voiceListOpen = !voiceListOpen)}
        />
      </div>
    {/if}

    {#if !isBacklog && ((voiceListOpen && listVoiceNotes.length > 0) || recordingThis)}
      <div class="mb-5 space-y-2">
        {#if recordingThis}
          <div class="flex items-center gap-2 rounded-lg border border-red-300/60 bg-red-50 px-3 py-2 text-xs font-medium text-red-600 dark:border-red-800/50 dark:bg-red-950/30 dark:text-red-300">
            <span class="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500"></span>
            <span class="shrink-0 tabular-nums font-semibold">{fmtDuration(recElapsed)}</span>
            <span class="min-w-0 truncate opacity-90">
              Recording{app.recordingMicLabel ? ` · ${app.recordingMicLabel}` : " · default mic"}
            </span>
            <span class="ml-auto shrink-0 text-[11px] opacity-70">press Stop to save</span>
          </div>
        {/if}
        {#if voiceListOpen}
        {#each listVoiceNotes as v (v.id)}
          <div class="flex items-center gap-3 rounded-lg border border-neutral-200/70 bg-white/60 px-2 py-1.5 dark:border-neutral-700/60 dark:bg-neutral-900/40">
            <VoiceOrb note={v} size="sm" />
            <span class="text-sm text-neutral-700 dark:text-neutral-200">
              {parseSqlUtc(v.createdAt)?.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) ?? ""}
            </span>
            {#if v.durationMs > 0}
              <span class="text-xs tabular-nums text-neutral-400">{fmtDuration(v.durationMs)}</span>
            {/if}
            {#if !v.playedAt}
              <span class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style="color: var(--accent,#4f46e5); background: color-mix(in srgb, var(--accent,#4f46e5) 14%, transparent)">new</span>
            {/if}
            <button
              type="button"
              class="ml-auto shrink-0 rounded p-1 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              title="Delete voice note"
              aria-label="Delete voice note"
              onclick={() => app.deleteVoiceNote(v.id)}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd"/></svg>
            </button>
          </div>
        {/each}
        {/if}
      </div>
    {/if}

    {#if total > 0}
      <div
        class="mb-5 h-1 w-full overflow-hidden rounded-full bg-neutral-200/70 dark:bg-neutral-700/50"
      >
        <div
          class="h-full rounded-full transition-all duration-300"
          class:bg-green-500={allDone}
          class:bg-blue-500={!allDone}
          style="width: {progressPct}%"
        ></div>
      </div>
    {/if}

    <TaskQuickAdd
      bind:input={qaInput}
      placeholder={isBacklog ? "Add to backlog…" : "What needs doing?"}
      onAdd={(raw) => app.addTodo(raw)}
    />

    {#if !isBacklog}
      <div class="mb-5">
        <button
          type="button"
          class="flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-500 transition-colors hover:bg-neutral-200/50 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          aria-expanded={backlogOpen}
          onclick={toggleBacklog}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5 transition-transform" class:rotate-90={backlogOpen}><path fill-rule="evenodd" d="M7.2 14.8a1 1 0 010-1.4L10.6 10 7.2 6.6a1 1 0 011.4-1.4l4.1 4.1a1 1 0 010 1.4l-4.1 4.1a1 1 0 01-1.4 0z" clip-rule="evenodd"/></svg>
          Backlog
          <span class="rounded-full px-1.5 py-px text-[10.5px] tabular-nums" style="color: var(--accent,#4f46e5); background: color-mix(in srgb, var(--accent,#4f46e5) 14%, transparent)">{app.backlogPending}</span>
        </button>
        {#if backlogOpen}
          <div class="mt-1.5 overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 dark:border-neutral-700 dark:bg-neutral-900/40">
            {#if app.backlogTodos.length === 0}
              <p class="px-4 py-3 text-xs text-neutral-400">The backlog is empty.</p>
            {:else}
              <ul class="max-h-72 overflow-y-auto py-1">
                {#each app.backlogTodos as bt (bt.id)}
                  {@const proj = app.projectOf("task", bt.id)}
                  <li class="group flex items-center gap-2 px-3 py-1.5 hover:bg-white dark:hover:bg-neutral-800/60" out:fade={{ duration: 120 }}>
                    <button
                      type="button"
                      class="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                      style="background: var(--accent,#4f46e5)"
                      title={isTodayList ? "Move to today's list" : "Move to this list"}
                      onclick={() => app.pullBacklogTodoHere(bt)}
                    >
                      {isTodayList ? "＋ Today" : "＋ Here"}
                    </button>
                    <button
                      type="button"
                      class="min-w-0 flex-1 truncate text-left text-sm text-neutral-700 dark:text-neutral-200"
                      title={bt.text}
                      onclick={() => app.selectTodo(bt.id)}
                    >
                      {@html taskTitleHtml(bt.text)}
                    </button>
                    {#if proj}
                      <span class="hidden shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold sm:inline-flex" style="background:{proj.color}1f;color:{proj.color}">
                        <span class="h-1.5 w-1.5 rounded-full" style="background:{proj.color}"></span>{proj.name}
                      </span>
                    {/if}
                    {#each app.backlogTodoTags[bt.id] ?? [] as tg (tg.id)}
                      <span class="hidden shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium sm:inline" style="background:{tagColor(tg)}1f;color:{tagColor(tg)}">{tg.name}</span>
                    {/each}
                    <button
                      type="button"
                      class="shrink-0 rounded p-1 text-neutral-400 opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-red-950/40"
                      title="Delete task"
                      aria-label="Delete task"
                      onclick={() => app.deleteBacklogTodo(bt)}
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd"/></svg>
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    {#if app.todos.length === 0}
      <div class="mt-12 text-center text-neutral-400 dark:text-neutral-500">
        <p class="text-sm">Nothing yet.</p>
        <p class="mt-1 text-xs">What's the first thing?</p>
      </div>
    {:else}
      {#snippet section(label: string, items: Todo[], accent: string)}
        {#if items.length > 0}
          <div class="mb-1 mt-4 flex items-center gap-2 first:mt-0">
            <span class="h-1.5 w-1.5 rounded-full {accent}"></span>
            <h2 class="text-[11px] font-semibold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
              {label}
            </h2>
            <span class="text-[11px] tabular-nums text-neutral-300 dark:text-neutral-600">
              {items.length}
            </span>
          </div>
          <ul class="flex flex-col gap-0.5">
            {#each items as todo (todo.id)}
              <li
                data-todo-id={todo.id}
                animate:flip={{ duration: 200 }}
                in:fade={{ duration: 150 }}
                out:fade={{ duration: 120 }}
                class:opacity-40={dragId === todo.id}
              >
                <TodoRow
                  {todo}
                  {now}
                  tags={app.todoTags[todo.id] ?? []}
                  project={app.projectOf("task", todo.id)}
                  selected={app.selectedTodoId === todo.id}
                  onToggle={() => app.toggle(todo)}
                  onStart={() => app.setTodoStatus(todo, "wip")}
                  onPause={() => app.setTodoStatus(todo, "open")}
                  onDelete={() => app.removeTodo(todo)}
                  onOpenDetails={() => app.selectTodo(todo.id)}
                  onHandlePointerDown={(e) => handlePointerDown(todo.id, e)}
                  moveDir={isBacklog ? "today" : "backlog"}
                  onMove={() =>
                    isBacklog
                      ? app.pullTodoToToday(todo)
                      : app.sendTodoToBacklog(todo)}
                />
              </li>
            {/each}
          </ul>
        {/if}
      {/snippet}

      {@render section("Work in progress", wipTodos, "bg-amber-500")}
      {@render section("To do", openTodos, "bg-blue-500")}
      {@render section("Done", doneTodos, "bg-emerald-500")}
    {/if}
  </main>
{/if}

{#if checkinOpen && listCheckins.length > 0}
  <CheckinLightbox checkins={listCheckins} onClose={() => (checkinOpen = false)} />
{/if}
