<script lang="ts">
  import { app } from "$lib/stores/app.svelte";
  import { checkinSrc, voiceNoteSrc, type Checkin, type VoiceNote, type Todo, type TodoTag, type WeekListInfo } from "$lib/ipc";
  import CheckinLightbox from "$lib/components/CheckinLightbox.svelte";
  import { fmtWork, liveWorkSeconds, tagColor, taskTitleHtml } from "$lib/tasktime";

  const DOW = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const DAY = 86400000;
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function mondayOf(d: Date): Date {
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  const today = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })();
  const todayKey = iso(today);
  const monday = mondayOf(today);
  let weekOffset = $state(0);
  let weekDates = $derived([0, 1, 2, 3, 4].map((i) => addDays(addDays(monday, weekOffset * 7), i)));
  let fromKey = $derived(iso(weekDates[0]));
  let toKey = $derived(iso(weekDates[4]));

  // Load the week whenever the range changes (mount + nav).
  $effect(() => { void app.loadWeek(fromKey, toKey); });

  // Reload once the task detail modal closes, to pick up edits made there.
  let modalWasOpen = false;
  $effect(() => {
    const open = app.detailTodo !== null;
    if (modalWasOpen && !open) void app.loadWeek(fromKey, toKey);
    modalWasOpen = open;
  });

  // ----- derived groupings -----
  let listByDate = $derived.by<Map<string, WeekListInfo>>(() => {
    const m = new Map<string, WeekListInfo>();
    for (const l of app.week?.lists ?? []) if (!l.isBacklog) m.set(l.date, l);
    return m;
  });
  let backlogList = $derived((app.week?.lists ?? []).find((l) => l.isBacklog) ?? null);
  let todosByList = $derived.by<Map<number, Todo[]>>(() => {
    const m = new Map<number, Todo[]>();
    for (const t of app.week?.todos ?? []) { const a = m.get(t.listId) ?? []; a.push(t); m.set(t.listId, a); }
    return m;
  });
  let tagsByTodo = $derived.by<Map<number, TodoTag[]>>(() => {
    const m = new Map<number, TodoTag[]>();
    for (const r of app.week?.tags ?? []) { const a = m.get(r.todoId) ?? []; a.push(r); m.set(r.todoId, a); }
    return m;
  });
  const todosFor = (date: string): Todo[] => {
    const l = listByDate.get(date);
    return l ? (todosByList.get(l.id) ?? []) : [];
  };
  // Camera check-ins ("picture of the day"), newest first per day.
  const checkinsFor = (date: string): Checkin[] => {
    const l = listByDate.get(date);
    return l ? app.checkins.filter((c) => c.listId === l.id) : [];
  };
  // Voice notes per day (recorded from the daily list) — newest first. The
  // planner only PLAYS them; recording stays in the list view.
  const voiceNotesFor = (date: string): VoiceNote[] => {
    const l = listByDate.get(date);
    if (!l) return [];
    return app.voiceNotes
      .filter((v) => v.listId === l.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };
  let audio: HTMLAudioElement | null = null;
  let playingId = $state<number | null>(null);
  function toggleVoice(note: VoiceNote) {
    if (playingId === note.id) { audio?.pause(); playingId = null; return; }
    audio?.pause();
    audio = new Audio(voiceNoteSrc(note.path));
    audio.onended = () => (playingId = null);
    audio.onerror = () => (playingId = null);
    playingId = note.id;
    void audio.play().catch(() => (playingId = null));
    void app.markVoiceNotePlayed(note.id);
  }
  $effect(() => () => audio?.pause()); // stop playback when leaving the view
  const fmtDur = (ms: number) => {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  let lightboxDate = $state<string | null>(null);
  let lightboxCheckins = $derived(lightboxDate ? checkinsFor(lightboxDate) : []);

  let backlogTodos = $derived(backlogList ? (todosByList.get(backlogList.id) ?? []) : []);

  let rangeLabel = $derived(
    `${weekDates[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ` +
    `${weekDates[4].toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`,
  );

  // ----- drag & drop (pointer-based, like the kanban) -----
  let dragId: number | null = $state(null);
  let ghost: HTMLElement | null = null;
  let board: HTMLDivElement | undefined = $state();

  // While dragging near the board's left/right edge, scroll it so off-screen
  // days (Friday from the Backlog) can be reached without resizing the window.
  let scrollVx = 0;
  let scrollRaf = 0;
  function edgeScroll(x: number) {
    if (!board) return;
    const r = board.getBoundingClientRect();
    const ZONE = 90;
    const left = x - r.left, right = r.right - x;
    scrollVx =
      right < ZONE ? Math.ceil(((ZONE - Math.max(0, right)) / ZONE) * 22)
      : left < ZONE ? -Math.ceil(((ZONE - Math.max(0, left)) / ZONE) * 22)
      : 0;
    if (scrollVx && !scrollRaf) {
      const step = () => {
        if (!board || !scrollVx) { scrollRaf = 0; return; }
        board.scrollLeft += scrollVx;
        scrollRaf = requestAnimationFrame(step);
      };
      scrollRaf = requestAnimationFrame(step);
    }
  }
  function stopEdgeScroll() {
    scrollVx = 0;
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    scrollRaf = 0;
  }

  // "Move to…" menu: the click alternative to dragging.
  let moveMenu = $state<{ todo: Todo; x: number; y: number; from: string } | null>(null);
  function openMoveMenu(e: MouseEvent, todo: Todo, from: string) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const W = 176;
    moveMenu = {
      todo,
      from,
      x: Math.min(window.innerWidth - W - 8, Math.max(8, r.right - W)),
      y: Math.min(window.innerHeight - 260, r.bottom + 4),
    };
  }
  function moveTo(target: string) {
    const m = moveMenu;
    moveMenu = null;
    if (m && target !== m.from) void app.moveWeekTask(m.todo.id, target);
  }
  function onChipDown(e: PointerEvent, todo: Todo) {
    if ((e.target as HTMLElement).closest("[data-check]")) return;
    if (e.button !== 0) return;
    e.preventDefault(); // don't start a native text selection on drag
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 5) {
        moved = true;
        dragId = todo.id;
        document.body.classList.add("planner-dragging");
        window.getSelection()?.removeAllRanges();
        ghost = document.createElement("div");
        ghost.className = "planner-ghost";
        ghost.textContent = todo.text;
        document.body.appendChild(ghost);
      }
      if (moved && ghost) {
        edgeScroll(ev.clientX);
        ghost.style.left = ev.clientX + 12 + "px";
        ghost.style.top = ev.clientY + 12 + "px";
        document.querySelectorAll(".planner-col.drop").forEach((x) => x.classList.remove("drop"));
        document
          .elementFromPoint(ev.clientX, ev.clientY)
          ?.closest(".planner-col[data-day]")
          ?.classList.add("drop");
      }
    };
    const onUp = (ev: PointerEvent) => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      stopEdgeScroll();
      ghost?.remove(); ghost = null;
      document.body.classList.remove("planner-dragging");
      document.querySelectorAll(".planner-col.drop").forEach((x) => x.classList.remove("drop"));
      dragId = null;
      if (moved) {
        const sec = document
          .elementFromPoint(ev.clientX, ev.clientY)
          ?.closest<HTMLElement>(".planner-col[data-day]");
        if (sec) void app.moveWeekTask(todo.id, sec.dataset.day!);
      } else {
        void app.selectTodo(todo.id);
      }
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  }

  // ----- inline add -----
  let drafts = $state<Record<string, string>>({});
  async function submitAdd(key: string) {
    const v = (drafts[key] ?? "").trim();
    if (!v) return;
    drafts[key] = "";
    if (key === "backlog") await app.addWeekBacklogTask(v);
    else await app.addWeekTask(key, v);
  }
</script>

<main class="flex h-full w-full flex-col px-6 pb-6 pt-8">
  <div class="mb-4 flex flex-wrap items-center gap-3">
    <h1 class="font-serif text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100" style="font-family: var(--serif, ui-serif, Georgia, serif)">
      Week planner
    </h1>
    <span class="text-sm text-neutral-500 dark:text-neutral-400">{rangeLabel}</span>
    <div class="ml-auto flex items-center gap-1">
      <button type="button" class="h-8 w-9 rounded-lg border border-neutral-200 bg-white text-neutral-500 transition-colors hover:text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400" title="Previous week" onclick={() => (weekOffset -= 1)}>‹</button>
      <button type="button" class="h-8 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300" onclick={() => (weekOffset = 0)}>This week</button>
      <button type="button" class="h-8 w-9 rounded-lg border border-neutral-200 bg-white text-neutral-500 transition-colors hover:text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400" title="Next week" onclick={() => (weekOffset += 1)}>›</button>
    </div>
  </div>

  {#snippet column(key: string, label: string, dateLabel: string, todos: Todo[], isBacklog: boolean, isToday: boolean, isPast: boolean)}
    <section
      class="planner-col flex min-w-[240px] flex-1 basis-0 flex-col text-neutral-700 transition-colors dark:text-neutral-300 {isToday ? 'is-today' : ''} {isBacklog ? 'is-backlog' : ''} {isPast ? 'is-past' : ''}"
      data-day={key}
      aria-label={label}
    >
      <header class="flex items-center gap-2 px-3 pb-2 pt-3">
        <span class="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-bold uppercase tracking-widest" style={isBacklog || isToday ? "color: var(--accent,#4f46e5)" : ""} class:text-neutral-600={!isBacklog && !isToday} class:dark:text-neutral-300={!isBacklog && !isToday}>
          {#if isBacklog}<svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5 shrink-0"><path d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm0 2h12v6h-3l-1 2H8l-1-2H4V5z"/></svg>{/if}
          {label}
        </span>
        <span class="shrink-0 text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">{dateLabel}</span>
        {#if !isBacklog}
          {@const shots = checkinsFor(key)}
          {#if shots.length > 0}
            <!-- Miniature of the day's picture; click to enlarge. -->
            <button
              type="button"
              class="relative ml-auto h-7 w-7 shrink-0 overflow-hidden rounded-md border border-neutral-200/80 shadow-sm transition-transform hover:scale-110 dark:border-neutral-700/70"
              title="View the picture of the day"
              aria-label="View the picture of the day"
              onclick={() => (lightboxDate = key)}
            >
              <img src={checkinSrc(shots[0].path)} alt="Check-in" class="h-full w-full object-cover" />
            </button>
          {/if}
          {@const voices = voiceNotesFor(key)}
          {#if voices.length > 0}
            {@const v = voices[0]}
            <!-- Play the day's latest voice note (recorded from the daily list). -->
            <button
              type="button"
              class="relative grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors {shots.length > 0 ? '' : 'ml-auto'} {playingId === v.id ? 'text-white' : 'text-neutral-500 hover:bg-black/5 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-100'}"
              style={playingId === v.id ? "background: var(--accent,#4f46e5)" : ""}
              title={playingId === v.id ? "Stop" : `Play voice note (${fmtDur(v.durationMs)})${voices.length > 1 ? ` — latest of ${voices.length}` : ""}`}
              aria-label={playingId === v.id ? "Stop voice note" : "Play voice note"}
              onclick={() => toggleVoice(v)}
            >
              {#if playingId === v.id}
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5"><rect x="5" y="5" width="10" height="10" rx="1.5"/></svg>
              {:else}
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4"><path d="M10 2a3 3 0 00-3 3v5a3 3 0 006 0V5a3 3 0 00-3-3z"/><path d="M5 9.5a.75.75 0 00-1.5 0 6.5 6.5 0 005.75 6.46V18a.75.75 0 001.5 0v-2.04A6.5 6.5 0 0016.5 9.5a.75.75 0 00-1.5 0 5 5 0 01-10 0z"/></svg>
              {/if}
              {#if voices.length > 1}
                <span class="absolute -right-1 -top-1 rounded-full bg-neutral-700 px-1 text-[9px] font-bold leading-tight text-white dark:bg-neutral-300 dark:text-neutral-900">{voices.length}</span>
              {/if}
            </button>
          {/if}
          {#if isToday}
            <!-- Take / retake today's picture (replaces the current one). -->
            <button
              type="button"
              class="grid h-7 w-7 shrink-0 place-items-center rounded-md text-neutral-400 transition-colors hover:bg-black/5 hover:text-neutral-700 disabled:opacity-50 dark:text-neutral-500 dark:hover:bg-white/10 dark:hover:text-neutral-200 {shots.length > 0 || voices.length > 0 ? '' : 'ml-auto'}"
              disabled={app.capturingCheckin}
              title={shots.length > 0 ? "Retake the picture of the day" : "Take the picture of the day"}
              aria-label="Take the picture of the day"
              onclick={() => app.captureDayCheckin(key)}
            >
              {#if app.capturingCheckin}
                <svg viewBox="0 0 20 20" fill="none" class="h-4 w-4 animate-spin"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="2" stroke-dasharray="34" stroke-dashoffset="10" stroke-linecap="round"/></svg>
              {:else}
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4"><path d="M4 5a2 2 0 00-2 2v7a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.382a1 1 0 01-.894-.553l-.448-.894A1 1 0 0011.382 3H8.618a1 1 0 00-.894.553l-.448.894A1 1 0 016.382 5H4z"/><circle cx="10" cy="10.5" r="2.75" fill="none" stroke="white" stroke-width="1.2"/></svg>
              {/if}
            </button>
          {/if}
        {/if}
        <span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums {isBacklog || (checkinsFor(key).length === 0 && voiceNotesFor(key).length === 0 && !isToday) ? 'ml-auto' : ''}" style="color: var(--accent,#4f46e5); background: color-mix(in srgb, var(--accent,#4f46e5) 15%, transparent)">
          {#if isBacklog}{todos.length}{:else}{todos.filter((t) => t.completed).length}/{todos.length}{/if}
        </span>
      </header>

      <div class="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {#if todos.length === 0}
          <div class="planner-empty py-4 text-center text-xs text-neutral-400 dark:text-neutral-500">
            {isBacklog ? "Nothing in the backlog" : "Drag a task here"}
          </div>
        {/if}
        {#each todos as todo (todo.id)}
          {@const work = liveWorkSeconds(todo)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="planner-chip group flex cursor-grab select-none flex-col gap-1.5 px-2.5 py-2 {dragId === todo.id ? 'opacity-40' : ''}"
            style={todo.status === "wip" ? "border-left: 3px solid #f59e0b" : ""}
            title={todo.text}
            onpointerdown={(e) => onChipDown(e, todo)}
          >
            <div class="flex items-start gap-2">
              <button
                type="button"
                data-check
                class="mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border-2 transition-colors"
                class:border-neutral-300={!todo.completed}
                class:dark:border-neutral-600={!todo.completed}
                style={todo.completed ? "background: var(--accent,#4f46e5); border-color: var(--accent,#4f46e5)" : ""}
                aria-label={todo.completed ? "Mark not done" : "Mark done"}
                onclick={(e) => { e.stopPropagation(); void app.toggleWeekTodo(todo); }}
              >
                {#if todo.completed}
                  <svg viewBox="0 0 20 20" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="h-2.5 w-2.5"><path d="M4 10.5l4 4 8-9"/></svg>
                {/if}
              </button>
              <span class="line-clamp-4 min-w-0 flex-1 break-words text-sm leading-snug" class:text-neutral-400={todo.completed} class:line-through={todo.completed} class:dark:text-neutral-500={todo.completed} class:text-neutral-800={!todo.completed} class:dark:text-neutral-100={!todo.completed}>
                {@html taskTitleHtml(todo.text)}
              </span>
              <button
                type="button"
                data-check
                class="-mt-0.5 shrink-0 rounded p-1 text-neutral-400 opacity-0 transition hover:bg-neutral-100 hover:text-neutral-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                title="Move to…"
                aria-label="Move to another day"
                onclick={(e) => { e.stopPropagation(); openMoveMenu(e, todo, key); }}
              >
                <svg viewBox="0 0 20 20" fill="currentColor" class="h-3.5 w-3.5"><path fill-rule="evenodd" d="M10.3 4.3a1 1 0 011.4 0l5 5a1 1 0 010 1.4l-5 5a1 1 0 01-1.4-1.4L13.58 11H4a1 1 0 110-2h9.59l-3.3-3.3a1 1 0 010-1.4z" clip-rule="evenodd"/></svg>
              </button>
            </div>
            {#if todo.status === "wip" || work > 0 || (tagsByTodo.get(todo.id) ?? []).length}
              <div class="flex flex-wrap items-center gap-1 pl-[26px]">
                {#if todo.status === "wip"}
                  <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">In progress</span>
                {/if}
                {#if work > 0}
                  <span class="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">{fmtWork(work)}</span>
                {/if}
                {#each tagsByTodo.get(todo.id) ?? [] as tg (tg.id)}
                  <span class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style="background:{tagColor(tg)}1f;color:{tagColor(tg)}">{tg.name}</span>
                {/each}
              </div>
            {/if}
          </div>
        {/each}

        <div class="planner-add mt-auto flex items-center gap-1.5 px-2 py-1">
          <span class="text-neutral-400">＋</span>
          <input
            class="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-neutral-400 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            placeholder={isBacklog ? "Add to backlog…" : "Add a task…"}
            bind:value={drafts[key]}
            onkeydown={(e) => { if (e.key === "Enter") submitAdd(key); }}
          />
        </div>
      </div>
    </section>
  {/snippet}

  <div bind:this={board} class="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
    {@render column("backlog", "Backlog", "", backlogTodos, true, false, false)}
    {#each weekDates as d (iso(d))}
      {@const key = iso(d)}
      {@render column(key, DOW[(d.getDay() + 6) % 7].slice(0, 3), d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), todosFor(key), false, key === todayKey, key < todayKey)}
    {/each}
  </div>
</main>

{#if moveMenu}
  {@const m = moveMenu}
  <button type="button" class="fixed inset-0 z-40 cursor-default" aria-label="Close menu" onclick={() => (moveMenu = null)}></button>
  <div
    class="fixed z-50 w-44 overflow-hidden rounded-lg border border-neutral-200/80 bg-white py-1 text-sm shadow-lg dark:border-neutral-700/80 dark:bg-neutral-900"
    style="left:{m.x}px; top:{m.y}px"
    role="menu"
  >
    <p class="px-3 pb-1 pt-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-neutral-400">Move to</p>
    {#each [{ key: "backlog", label: "Backlog", sub: "" }, ...weekDates.map((d) => ({ key: iso(d), label: DOW[(d.getDay() + 6) % 7], sub: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) }))] as opt (opt.key)}
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center justify-between px-3 py-1.5 text-left text-neutral-700 hover:bg-neutral-100 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent dark:text-neutral-200 dark:hover:bg-neutral-800"
        disabled={opt.key === m.from}
        onclick={() => moveTo(opt.key)}
      >
        <span class:font-semibold={opt.key === todayKey}>{opt.label}{opt.key === todayKey ? " · today" : ""}</span>
        <span class="text-[11px] text-neutral-400">{opt.sub}</span>
      </button>
    {/each}
  </div>
{/if}

<svelte:window onkeydown={(e) => { if (moveMenu && e.key === "Escape") { e.preventDefault(); moveMenu = null; } }} />

{#if lightboxDate && lightboxCheckins.length > 0}
  <CheckinLightbox checkins={lightboxCheckins} onClose={() => (lightboxDate = null)} />
{/if}
