<script lang="ts">
  // The Ledger (Sprint 81): your finished work, week by week. One brick per
  // finished task, stacked on its week; open tasks are hollow bricks on their
  // list's week. Below: the selected week / month / period as one list.
  // Replaced the Sprint 70 Dashboard. Built from what every task always has
  // (added, finished, open); tags and tracked time are extras, never required.
  import { onMount, tick } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import { taskTitleHtml } from "$lib/tasktime";
  import {
    buildModel, dateOf, isoOf, dayIndex, isoWeek, suggestThreads, threadRegex,
    type LTask, type LedgerModel,
  } from "$lib/ledger";

  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // chart geometry
  const COL = 40, PAD = 12, BRICK = 9;

  // ---------- data ----------
  $effect(() => {
    if (app.ledgerStale && !app.ledgerLoading) void app.loadLedger();
  });
  const model = $derived<LedgerModel | null>(app.ledger ? buildModel(app.ledger) : null);

  // ---------- view state ----------
  type Period = "week" | "month" | "range";
  type ColorBy = "time" | "thread" | "none";
  let period = $state<Period>("week");
  let sel = $state<number | null>(null); // selected week (null = this week)
  let from = $state<number | null>(null);
  let to = $state<number | null>(null);
  let filter = $state<string | null>(null); // a thread name
  let colorBy = $state<ColorBy>("time");
  let threadPrefs = $state<{ hidden: string[]; added: string[] }>({ hidden: [], added: [] });
  let adding = $state(false);
  let addValue = $state("");

  onMount(() => {
    try {
      const c = localStorage.getItem("ledgerColorBy");
      if (c === "time" || c === "thread" || c === "none") colorBy = c;
      const t = JSON.parse(localStorage.getItem("ledgerThreads") ?? "null");
      if (t && Array.isArray(t.hidden) && Array.isArray(t.added)) threadPrefs = t;
    } catch {}
  });
  function setColorBy(c: ColorBy) {
    colorBy = c;
    try { localStorage.setItem("ledgerColorBy", c); } catch {}
  }
  function saveThreads(next: { hidden: string[]; added: string[] }) {
    threadPrefs = next;
    try { localStorage.setItem("ledgerThreads", JSON.stringify(next)); } catch {}
  }

  const curWeek = $derived(model ? Math.floor(model.today / 7) : 0);
  const week = $derived(sel ?? curWeek);
  const range = $derived.by(() => {
    if (!model) return { a: 0, b: 0 };
    const a = from ?? Math.max(0, model.today - 60);
    const b = to ?? model.today;
    return a <= b ? { a, b } : { a: b, b: a };
  });
  const monthRef = $derived(model ? dateOf(model.base, week * 7 + 3) : new Date());

  function inPeriod(day: number): boolean {
    if (!model) return false;
    if (period === "week") return Math.floor(day / 7) === week;
    if (period === "month") {
      const d = dateOf(model.base, day);
      return d.getMonth() === monthRef.getMonth() && d.getFullYear() === monthRef.getFullYear();
    }
    return day >= range.a && day <= range.b;
  }

  // ---------- threads ----------
  const THREAD_COLORS = ["#2a9d8f", "#3d7dca", "#8e6bbf", "#e07a5f", "#6a994e", "#c2557a", "#b7791f", "#5c6f84"];
  const threads = $derived.by(() => {
    if (!model) return [];
    const all = [...model.done, ...model.open];
    const titles = all.map((t) => t.title);
    const hidden = new Set(threadPrefs.hidden.map((h) => h.toLowerCase()));
    const added = threadPrefs.added.filter((a) => !hidden.has(a.toLowerCase()));
    const addedKeys = new Set(added.map((a) => a.toLowerCase()));
    const suggested = suggestThreads(titles)
      .filter((s) => !hidden.has(s.name.toLowerCase()) && !addedKeys.has(s.name.toLowerCase()))
      .slice(0, Math.max(0, 6 - added.length))
      .map((s) => s.name);
    return [...added.map((n) => ({ n, mine: true })), ...suggested.map((n) => ({ n, mine: false }))].map((t, i) => {
      const re = threadRegex(t.n);
      return { name: t.n, mine: t.mine, re, color: THREAD_COLORS[i % THREAD_COLORS.length], count: model.done.filter((d) => re.test(d.title)).length };
    });
  });
  function threadOf(t: LTask) {
    for (const th of threads) if (th.re.test(t.title)) return th;
    return null;
  }
  const filterRe = $derived(filter ? (threads.find((t) => t.name === filter)?.re ?? threadRegex(filter)) : null);
  const matches = (t: LTask) => !filterRe || filterRe.test(t.title);
  function hideThread(name: string, mine: boolean) {
    if (filter === name) filter = null;
    if (mine) saveThreads({ ...threadPrefs, added: threadPrefs.added.filter((a) => a !== name) });
    else saveThreads({ ...threadPrefs, hidden: [...threadPrefs.hidden, name] });
  }
  function addThread() {
    const v = addValue.trim();
    adding = false;
    addValue = "";
    if (!v) return;
    saveThreads({
      hidden: threadPrefs.hidden.filter((h) => h.toLowerCase() !== v.toLowerCase()),
      added: [...threadPrefs.added.filter((a) => a.toLowerCase() !== v.toLowerCase()), v],
    });
  }

  // ---------- colour ----------
  // Same-day tasks stay plain; colour marks the exceptions. Shades step in
  // lightness as well as hue.
  const TIME = [
    { max: 0, c: null as string | null, label: "Same day" },
    { max: 1, c: "#e8c37a", label: "2 days" },
    { max: 6, c: "#e0882f", label: "3–7 days" },
    { max: Infinity, c: "#b4361a", label: "8+ days" },
  ];
  function hueOf(t: LTask): string | null {
    if (colorBy === "time") return TIME.find((b) => t.dur <= b.max)!.c;
    if (colorBy === "thread") return threadOf(t)?.color ?? null;
    return null;
  }
  function brickFill(t: LTask): string {
    if (filterRe && !matches(t)) return "var(--lg-off)";
    const h = hueOf(t);
    if (h) return h;
    if (filterRe) return colorBy === "none" ? "var(--accent)" : "var(--lg-ink)";
    return inPeriod(t.done!) ? "var(--lg-ink)" : "var(--lg-soft)";
  }
  function brickOpacity(t: LTask): number {
    if (filterRe) return 1;
    return hueOf(t) && !inPeriod(t.done!) ? 0.45 : 1;
  }

  // ---------- chart ----------
  const chart = $derived.by(() => {
    if (!model) return null;
    const perWeek = new Map<number, LTask[]>();
    for (const t of model.done) perWeek.set(t.week, [...(perWeek.get(t.week) ?? []), t]);
    const openWeek = new Map<number, LTask[]>();
    for (const t of model.open) openWeek.set(t.week, [...(openWeek.get(t.week) ?? []), t]);
    let maxStack = 0;
    for (let w = 0; w < model.weeks; w++) maxStack = Math.max(maxStack, (perWeek.get(w)?.length ?? 0) + (openWeek.get(w)?.length ?? 0));
    const axisY = Math.max(260, maxStack * BRICK + 44);
    const weeks = [];
    for (let w = 0; w < model.weeks; w++) {
      const done = perWeek.get(w) ?? [];
      const open = openWeek.get(w) ?? [];
      weeks.push({ w, x: PAD + w * COL + 4, done, open });
    }
    const months: { x: number; label: string; year: boolean }[] = [];
    const d0 = dateOf(model.base, 0);
    months.push({ x: PAD, label: `${MON[d0.getMonth()]} ${d0.getFullYear()}`, year: true });
    for (let d = 1; d <= model.today + 6; d++) {
      const dt = dateOf(model.base, d);
      if (dt.getDate() === 1) months.push({ x: PAD + (d / 7) * COL, label: dt.getMonth() === 0 ? `Jan ${dt.getFullYear()}` : MON[dt.getMonth()], year: dt.getMonth() === 0 });
    }
    return { axisY, weeks, months, width: PAD * 2 + model.weeks * COL, height: axisY + 32 };
  });
  const X = (day: number) => PAD + (day / 7) * COL;
  const band = $derived.by(() => {
    if (!model) return { x: 0, w: 0 };
    if (period === "week") return { x: PAD + week * COL, w: COL };
    let a: number | null = null, b = 0;
    for (let d = 0; d <= model.today + 1; d++) if (inPeriod(d)) { if (a === null) a = d; b = d; }
    if (a === null) return { x: 0, w: 0 };
    return { x: X(a), w: Math.max(COL / 7, (b - a + 1) * (COL / 7)) };
  });

  let scroller = $state<HTMLDivElement>();
  let scrolled = false;
  $effect(() => {
    if (!chart || !scroller || scrolled) return;
    scrolled = true;
    void tick().then(() => { if (scroller) scroller.scrollLeft = scroller.scrollWidth; });
  });
  function goToday() {
    scroller?.scrollTo({ left: scroller.scrollWidth, behavior: "smooth" });
    period = "week";
    sel = null;
    filter = null;
  }

  // hover card (fixed, follows the pointer)
  let hover = $state<{ x: number; y: number; kind: string; title: string; meta: string; open: boolean } | null>(null);
  function fmtDay(day: number) {
    const d = dateOf(model!.base, day);
    return `${MON[d.getMonth()]} ${d.getDate()}`;
  }
  const longDay = (day: number) => `${DOW[((day % 7) + 7) % 7]}, ${fmtDay(day)}`;
  function hoverDone(e: PointerEvent, t: LTask) {
    hover = {
      x: e.clientX, y: e.clientY, open: false,
      kind: `Done ${longDay(t.done!)}`,
      title: t.title,
      meta: [t.dur ? `Took ${t.dur + 1} days` : "Finished the day it was added", t.time && `◷ ${t.time}`, t.notes && "has notes"].filter(Boolean).join(" · "),
    };
  }
  function hoverOpen(e: PointerEvent, t: LTask) {
    hover = {
      x: e.clientX, y: e.clientY, open: true,
      kind: t.wip ? "In progress" : "Still open",
      title: t.title,
      meta: `Waiting ${t.dur} ${t.dur === 1 ? "day" : "days"}`,
    };
  }

  // ---------- the period ----------
  const rows = $derived(model ? model.done.filter((t) => inPeriod(t.done!) && matches(t)).sort((a, b) => b.done! - a.done! || b.id - a.id) : []);
  const periodTitle = $derived.by(() => {
    if (!model) return "";
    if (period === "week") {
      const mo = dateOf(model.base, week * 7), fr = dateOf(model.base, week * 7 + 4);
      return `Week ${isoWeek(mo)} · ${MON[mo.getMonth()]} ${mo.getDate()} – ${fr.getMonth() !== mo.getMonth() ? MON[fr.getMonth()] + " " : ""}${fr.getDate()}`;
    }
    if (period === "month") return `${FULL[monthRef.getMonth()]} ${monthRef.getFullYear()}`;
    const a = dateOf(model.base, range.a), b = dateOf(model.base, range.b);
    return `${fmtDay(range.a)}, ${a.getFullYear()} – ${fmtDay(range.b)}, ${b.getFullYear()}`;
  });
  const counters = $derived.by(() => {
    if (!model) return [];
    const out: { label: string; n: string; now: boolean }[] = [];
    if (period === "week") {
      for (let i = 0; i < 7; i++) {
        const day = week * 7 + i;
        const n = rows.filter((t) => t.done === day).length;
        if (i >= 5 && !n) continue; // weekends only when something got done
        out.push({ label: DOW[i], n: day > model.today ? "–" : String(n), now: day === model.today });
      }
    } else if (period === "month") {
      const byWeek = new Map<number, number>();
      for (const t of rows) byWeek.set(t.week, (byWeek.get(t.week) ?? 0) + 1);
      for (const [w, n] of [...byWeek.entries()].sort((a, b) => a[0] - b[0])) out.push({ label: `W${isoWeek(dateOf(model.base, w * 7))}`, n: String(n), now: w === curWeek });
    } else {
      const byMonth = new Map<string, number>();
      for (const t of [...rows].reverse()) {
        const d = dateOf(model.base, t.done!);
        const k = `${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : ""}`;
        byMonth.set(k, (byMonth.get(k) ?? 0) + 1);
      }
      for (const [k, n] of byMonth) out.push({ label: k, n: String(n), now: false });
    }
    return out;
  });
  const summary = $derived.by(() => {
    if (!rows.length) return "Nothing finished in this period.";
    const same = rows.filter((t) => t.dur === 0).length;
    const slow = rows.filter((t) => t.dur >= 7).length;
    const busiest = counters.reduce<{ label: string; n: number } | null>((m, c) => (Number(c.n) > (m?.n ?? 0) ? { label: c.label, n: Number(c.n) } : m), null);
    let s = `${same} of ${rows.length} ${rows.length === 1 ? "was" : "were"} finished the day you added ${rows.length === 1 ? "it" : "them"}`;
    s += slow ? `, and ${slow} took more than a week.` : ". Nothing took more than a week.";
    if (busiest && counters.length > 1) s += ` Busiest: ${busiest.label} (${busiest.n}).`;
    return filter ? `Only “${filter}”. ${s}` : s;
  });
  function rowTint(t: LTask): string {
    const h = hueOf(t);
    return h ? `color-mix(in srgb, ${h} 16%, transparent)` : "transparent";
  }
  function rowWhen(t: LTask) {
    const d = dateOf(model!.base, t.done!);
    return period === "week" ? `${DOW[t.done! % 7]} ${d.getDate()}` : `${MON[d.getMonth()]} ${d.getDate()}`;
  }
  // tag badge: tinted fill, coloured border, darker text so it reads on light and dark
  function badgeStyle(c: string) {
    return `color: color-mix(in srgb, ${c} 58%, var(--lg-text)); background: color-mix(in srgb, ${c} 18%, transparent); border-color: ${c};`;
  }

  function step(dir: number) {
    if (!model) return;
    if (period === "week") { sel = Math.max(0, Math.min(model.weeks - 1, week + dir)); return; }
    const target = new Date(monthRef.getFullYear(), monthRef.getMonth() + dir, 15);
    for (let k = 0; k < model.weeks; k++) {
      const t = dateOf(model.base, k * 7 + 3);
      if (t.getMonth() === target.getMonth() && t.getFullYear() === target.getFullYear()) { sel = k; return; }
    }
  }
  function setFrom(v: string) { if (model && v) from = dayIndex(model.base, new Date(v + "T00:00:00")); }
  function setTo(v: string) { if (model && v) to = dayIndex(model.base, new Date(v + "T00:00:00")); }
  const legend = $derived.by(() => {
    if (colorBy === "time") return TIME.map((b) => ({ label: b.label, fill: b.c ?? "var(--lg-ink)" }));
    if (colorBy === "thread") return [...threads.map((t) => ({ label: t.name, fill: t.color })), { label: "No thread", fill: "var(--lg-ink)" }];
    return [{ label: "In the selected period", fill: "var(--lg-ink)" }, { label: "Other weeks", fill: "var(--lg-soft)" }];
  });
</script>

<div class="ledger min-h-full">
  <div class="mx-auto flex max-w-6xl flex-col gap-6 px-8 pb-20 pt-8">
    <header class="flex flex-col gap-2">
      <span class="eyebrow">The Ledger</span>
      <h1 class="title">Your work, week by week</h1>
      <p class="sub">
        {#if model}{model.done.length} finished {model.done.length === 1 ? "task" : "tasks"} since {fmtDay(model.first)}. {/if}Every finished task is one brick, stacked on the week you finished it. Scroll left to go back in time.
      </p>
    </header>

    <!-- threads: names you keep repeating in titles -->
    <div class="flex flex-wrap items-center gap-2">
      <span class="mr-1 flex flex-col">
        <span class="lab">Threads</span>
        <span class="hint">names repeated in your titles</span>
      </span>
      {#each threads as th (th.name)}
        <span class="chipwrap">
          <button type="button" class="chip" class:on={filter === th.name} aria-pressed={filter === th.name} onclick={() => (filter = filter === th.name ? null : th.name)}>
            {th.name} <span class="n">{th.count}</span>
          </button>
          <button type="button" class="chipx" title={th.mine ? "Remove this thread" : "Hide this suggestion"} aria-label="Hide {th.name}" onclick={() => hideThread(th.name, th.mine)}>×</button>
        </span>
      {/each}
      {#if adding}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          class="addin"
          placeholder="A name in your titles"
          bind:value={addValue}
          autofocus
          onkeydown={(e) => { if (e.key === "Enter") addThread(); if (e.key === "Escape") { adding = false; addValue = ""; } }}
          onblur={addThread}
        />
      {:else}
        <button type="button" class="chip add" onclick={() => (adding = true)}>＋ Thread</button>
      {/if}
    </div>

    <!-- the bricks -->
    <section class="card chartcard">
      <div class="flex flex-wrap items-center gap-2 px-4 pb-2">
        <span class="lab">Since you started</span>
        <span class="grow"></span>
        <span class="hint">Colour by</span>
        <div class="seg small">
          <button type="button" class:on={colorBy === "time"} onclick={() => setColorBy("time")}>Time taken</button>
          <button type="button" class:on={colorBy === "thread"} onclick={() => setColorBy("thread")}>Thread</button>
          <button type="button" class:on={colorBy === "none"} onclick={() => setColorBy("none")}>None</button>
        </div>
        <button type="button" class="btn today" onclick={goToday} title="Back to this week"><span class="dot"></span>Today</button>
      </div>

      {#if !model}
        <div class="empty">{app.ledgerLoading ? "Reading your work…" : ""}</div>
      {:else if !model.done.length && !model.open.length}
        <div class="empty">No tasks yet. Finished tasks from your daily lists show up here, one brick each.</div>
      {:else if chart}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div bind:this={scroller} class="scroller" onpointerleave={() => (hover = null)}>
          <svg width={chart.width} height={chart.height} role="img" aria-label="One brick per finished task, by week">
            {#each chart.months as m (m.x)}
              <line x1={m.x} x2={m.x} y1="16" y2={chart.axisY} class="grid" />
              <text x={m.x + 6} y={chart.axisY + 22} class="mlabel" class:yr={m.year}>{m.label}</text>
            {/each}
            <g class="band" style:transform="translateX({band.x}px)">
              <rect x="0" y="14" width={band.w} height={chart.axisY - 14} rx="6" class="bandfill" />
              <rect x="0" y="14" width={band.w} height="3" rx="1.5" class="bandtop" />
            </g>
            <!-- week targets sit behind the bricks: a brick opens its task, the column opens the week -->
            {#each chart.weeks as wk (wk.w)}
              <rect
                x={PAD + wk.w * COL} y="0" width={COL} height={chart.axisY}
                class="hit"
                role="button"
                tabindex="-1"
                aria-label="Open week {isoWeek(dateOf(model.base, wk.w * 7))}"
                onclick={() => { period = "week"; sel = wk.w; }}
                onkeydown={() => {}}
                onpointerenter={() => (hover = null)}
              />
            {/each}
            {#each chart.weeks as wk (wk.w)}
              {#each wk.done as t, i (t.id)}
                <rect
                  class="brick"
                  x={wk.x} y={chart.axisY - (i + 1) * BRICK} width={COL - 8} height="7" rx="1.5"
                  style:fill={brickFill(t)}
                  style:fill-opacity={brickOpacity(t)}
                  style:--d="{wk.w * 12 + i * 14}ms"
                  role="button"
                  tabindex="-1"
                  aria-label={t.title}
                  onpointerenter={(e) => hoverDone(e, t)}
                  onpointermove={(e) => hoverDone(e, t)}
                  onclick={() => app.selectTodo(t.id)}
                  onkeydown={() => {}}
                />
              {/each}
              {#each wk.open as t, i (t.id)}
                <rect
                  class="brick open"
                  class:dim={!!filterRe && !matches(t)}
                  x={wk.x + 0.7} y={chart.axisY - (wk.done.length + i + 1) * BRICK + 0.7} width={COL - 9.4} height="5.6" rx="1.5"
                  style:--d="{wk.w * 12 + (wk.done.length + i) * 14}ms"
                  role="button"
                  tabindex="-1"
                  aria-label="{t.title} (open)"
                  onpointerenter={(e) => hoverOpen(e, t)}
                  onpointermove={(e) => hoverOpen(e, t)}
                  onclick={() => app.selectTodo(t.id)}
                  onkeydown={() => {}}
                />
              {/each}
              {#if wk.done.length + wk.open.length}
                {@const n = filterRe ? wk.done.filter(matches).length : wk.done.length}
                <text x={wk.x + (COL - 8) / 2} y={chart.axisY - (wk.done.length + wk.open.length) * BRICK - 6} class="count" class:acc={!!filterRe && n > 0}>{n}</text>
              {/if}
            {/each}
            <line x1={X(model.today + 1)} x2={X(model.today + 1)} y1="14" y2={chart.axisY} class="todayline" />
            <circle class="ping" cx={X(model.today + 1)} cy="14" r="3.5" />
            <circle class="todaydot" cx={X(model.today + 1)} cy="14" r="3.5" />
            <text x={X(model.today + 1)} y={chart.axisY + 22} class="todaylabel">Today</text>
          </svg>
        </div>
        <div class="legend">
          {#each legend as l (l.label)}
            <span><i style:background={l.fill}></i>{l.label}</span>
          {/each}
          <span><i class="hollow"></i>Still open (on its list's week)</span>
          <span class="grow"></span>
          <span>Click a brick to open the task · a column to open the week</span>
        </div>
      {/if}
    </section>

    {#if model}
      <!-- the selected period -->
      <section class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <div class="seg">
            <button type="button" class:on={period === "week"} onclick={() => (period = "week")}>Week</button>
            <button type="button" class:on={period === "month"} onclick={() => (period = "month")}>Month</button>
            <button type="button" class:on={period === "range"} onclick={() => (period = "range")}>Period</button>
          </div>
          {#if period === "range"}
            <label class="datel">From <input type="date" value={isoOf(model.base, range.a)} min={isoOf(model.base, 0)} max={isoOf(model.base, model.today)} onchange={(e) => setFrom(e.currentTarget.value)} /></label>
            <label class="datel">To <input type="date" value={isoOf(model.base, range.b)} min={isoOf(model.base, 0)} max={isoOf(model.base, model.today)} onchange={(e) => setTo(e.currentTarget.value)} /></label>
          {:else}
            <button type="button" class="btn sq" aria-label="Previous" onclick={() => step(-1)}>‹</button>
            <button type="button" class="btn sq" aria-label="Next" onclick={() => step(1)}>›</button>
          {/if}
          <h2 class="ptitle">{periodTitle}</h2>
        </div>

        <div class="flex flex-wrap gap-3">
          <div class="donebox"><b>{rows.length}</b><span>done</span></div>
          <div class="card summary">
            <p>{summary}</p>
            {#if counters.length}
              <div class="flex flex-wrap gap-1.5">
                {#each counters as c (c.label)}<span class="ctr" class:now={c.now}>{c.label} <b>{c.n}</b></span>{/each}
              </div>
            {/if}
          </div>
        </div>

        <div class="card list">
          {#each rows as t (t.id)}
            <button type="button" class="row" style:background={rowTint(t)} onclick={() => app.selectTodo(t.id)}>
              <span class="when">{rowWhen(t)}</span>
              <span class="main">
                <span class="ttl">{@html taskTitleHtml(t.title)}</span>
                {#if t.notes}
                  <svg class="noteic" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Has notes"><title>Has notes</title><path d="M4 1.75h5.5L12.5 4.75v9.5H4z" /><path d="M9.25 1.75v3.25h3.25" /><path d="M6 8h4.5M6 10.75h4.5" /></svg>
                {/if}
                {#each t.tags as g (g.name)}
                  <span class="tag" style={badgeStyle(g.color)}><i style:background={g.color}></i>{g.name}</span>
                {/each}
              </span>
              {#if t.time}<span class="pill time">◷ {t.time}</span>{/if}
              {#if t.dur >= 7}<span class="pill slow">took {t.dur + 1} days</span>{/if}
              <span class="chev" aria-hidden="true">›</span>
            </button>
          {:else}
            <p class="none">Nothing finished in this period.</p>
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

{#if hover}
  <div class="hovercard" style:left="{Math.max(140, Math.min(hover.x, window.innerWidth - 140))}px" style:top="{hover.y - 14}px">
    <span class="k" class:open={hover.open}>{hover.kind}</span>
    <span class="t">{hover.title}</span>
    <span class="m">{hover.meta}</span>
  </div>
{/if}

<style>
  .ledger {
    --lg-bg: #f5f4f1; --lg-card: #ffffff; --lg-line: #e6e4df; --lg-row: #f0eee9; --lg-grid: #efede8;
    --lg-text: #1f1f23; --lg-sub: #3d3d44; --lg-muted: #67676f; --lg-ink: #2b2b31; --lg-soft: #b9b6ae;
    --lg-off: #e6e4df; --lg-seg: #e9e7e2; --lg-rust: #c2410c;
    background: var(--lg-bg); color: var(--lg-text);
  }
  :global(.dark) .ledger {
    --lg-bg: #171719; --lg-card: #1f1f22; --lg-line: #2e2e33; --lg-row: #29292d; --lg-grid: #26262a;
    --lg-text: #ececef; --lg-sub: #c4c4cb; --lg-muted: #9a9aa3; --lg-ink: #e4e4e8; --lg-soft: #55555c;
    --lg-off: #2e2e33; --lg-seg: #2a2a2e; --lg-rust: #f97316;
  }
  .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--accent); }
  .title { margin: 0; font-family: "Archivo", sans-serif; font-size: 40px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.05; }
  .sub { margin: 0; font-size: 15px; line-height: 1.5; color: var(--lg-sub); }
  .lab { font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--lg-muted); }
  .hint { font-size: 11.5px; color: var(--lg-muted); }
  .grow { flex: 1; }
  .card { background: var(--lg-card); border: 1px solid var(--lg-line); border-radius: 12px; }

  .chipwrap { position: relative; display: inline-flex; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px; border-radius: 99px;
    border: 1px solid var(--lg-line); background: var(--lg-card); color: var(--lg-text); font-size: 13px; font-weight: 600;
  }
  .chip .n { font-weight: 500; opacity: 0.7; }
  .chip.on { background: var(--accent); border-color: var(--accent); color: #fff; }
  .chip.add { border-style: dashed; color: var(--lg-muted); }
  .chipx {
    position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--lg-line);
    background: var(--lg-card); color: var(--lg-muted); font-size: 12px; line-height: 1; display: none; align-items: center; justify-content: center;
  }
  .chipwrap:hover .chipx, .chipx:focus-visible { display: inline-flex; }
  .addin { height: 32px; width: 190px; padding: 0 12px; border-radius: 99px; border: 1px solid var(--accent); background: var(--lg-card); color: var(--lg-text); font-size: 13px; outline: none; }

  .seg { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--lg-seg); }
  .seg button { height: 30px; padding: 0 14px; border-radius: 8px; border: 0; background: transparent; color: var(--lg-muted); font-size: 13px; font-weight: 600; }
  .seg button.on { background: var(--lg-card); color: var(--lg-text); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12); }
  .seg.small button { height: 26px; padding: 0 10px; font-size: 12px; }
  .btn { display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--lg-line); background: var(--lg-card); color: var(--lg-text); font-size: 12.5px; font-weight: 600; }
  .btn:hover { border-color: var(--lg-muted); }
  .btn.sq { width: 32px; height: 32px; padding: 0; justify-content: center; font-size: 16px; }
  .today .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--lg-rust); }

  .chartcard { padding: 12px 0 8px; border-radius: 14px; }
  .scroller { overflow-x: auto; overflow-y: hidden; padding: 0 16px; }
  .scroller svg { display: block; }
  .empty { padding: 60px 20px; text-align: center; color: var(--lg-muted); font-size: 13.5px; }
  .grid { stroke: var(--lg-grid); stroke-width: 1; }
  .mlabel { font-size: 12px; font-weight: 600; fill: var(--lg-muted); }
  .mlabel.yr { font-weight: 700; }
  .band { transition: transform 0.45s cubic-bezier(0.3, 1.2, 0.4, 1); }
  .bandfill { fill: var(--accent); fill-opacity: 0.09; transition: width 0.45s; }
  .bandtop { fill: var(--accent); transition: width 0.45s; }
  .hit { fill: transparent; cursor: pointer; outline: none; }
  .brick {
    cursor: pointer; outline: none; transform-box: fill-box; transform-origin: 50% 100%;
    animation: rise 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) both; animation-delay: var(--d); transition: filter 0.15s;
  }
  .brick:hover { filter: brightness(1.3) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25)); }
  .brick.open {
    fill: var(--lg-card); stroke: var(--lg-rust); stroke-width: 1.4;
    animation: rise 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) both, breathe 1.8s ease-in-out infinite;
    animation-delay: var(--d), 1s;
  }
  .brick.open.dim { stroke: var(--lg-off); animation: rise 0.5s both; animation-delay: var(--d); }
  .count { font-size: 10.5px; font-weight: 600; fill: var(--lg-muted); text-anchor: middle; pointer-events: none; }
  .count.acc { fill: var(--accent); }
  .todayline { stroke: var(--lg-rust); stroke-width: 1.5; stroke-dasharray: 3 3; pointer-events: none; }
  .todaydot { fill: var(--lg-rust); pointer-events: none; }
  .ping { fill: var(--lg-rust); pointer-events: none; transform-box: fill-box; transform-origin: center; animation: ping 1.6s ease-out infinite; }
  .todaylabel { font-size: 12px; font-weight: 700; fill: var(--lg-rust); text-anchor: end; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 16px; padding: 8px 18px 2px; font-size: 12px; color: var(--lg-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { display: inline-block; width: 14px; height: 8px; border-radius: 2px; }
  .legend i.hollow { border: 1.5px solid var(--lg-rust); box-sizing: border-box; }

  .ptitle { margin: 0; font-family: "Archivo", sans-serif; font-size: 26px; font-weight: 800; letter-spacing: -0.01em; }
  .datel { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--lg-muted); }
  .datel input { height: 32px; border: 1px solid var(--lg-line); border-radius: 8px; padding: 0 8px; font-size: 13px; color: var(--lg-text); background: var(--lg-card); color-scheme: light dark; }
  .donebox { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-width: 120px; padding: 14px 18px; border-radius: 12px; background: var(--lg-ink); color: var(--lg-bg); }
  .donebox b { font-family: "Archivo", sans-serif; font-size: 40px; font-weight: 800; line-height: 1; }
  .donebox span { font-size: 12.5px; opacity: 0.8; }
  .summary { flex: 1 1 420px; display: flex; flex-direction: column; justify-content: center; gap: 10px; padding: 14px 18px; }
  .summary p { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--lg-sub); }
  .ctr { font-size: 12.5px; padding: 4px 10px; border-radius: 99px; background: var(--lg-seg); color: var(--lg-sub); }
  .ctr.now { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }

  .list { padding: 4px 8px; }
  .row {
    display: flex; align-items: center; gap: 10px; width: 100%; min-width: 0; margin: 2px 0; padding: 11px 12px;
    border: 0; border-bottom: 1px solid var(--lg-row); border-radius: 6px; color: inherit; text-align: left; transition: filter 0.12s;
  }
  .row:hover { filter: brightness(0.96); }
  :global(.dark) .row:hover { filter: brightness(1.15); }
  .when { flex-shrink: 0; width: 72px; font-size: 12.5px; color: var(--lg-muted); }
  .main { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; }
  .ttl { min-width: 0; font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .noteic { flex-shrink: 0; color: var(--lg-muted); }
  .tag { flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid; font-size: 11.5px; font-weight: 700; letter-spacing: 0.02em; }
  .tag i { width: 6px; height: 6px; border-radius: 50%; }
  .pill { flex-shrink: 0; font-size: 11px; font-weight: 600; border-radius: 99px; padding: 2px 7px; }
  .pill.time { color: #4338ca; background: #eef0fd; }
  .pill.slow { color: #9a3412; background: #ffedd5; }
  :global(.dark) .pill.time { color: #c7d2fe; background: rgba(99, 102, 241, 0.2); }
  :global(.dark) .pill.slow { color: #fdba74; background: rgba(234, 88, 12, 0.2); }
  .chev { flex-shrink: 0; color: var(--lg-soft); font-size: 15px; }
  .none { margin: 0; padding: 22px 0; text-align: center; font-size: 13.5px; color: var(--lg-muted); }

  .hovercard {
    position: fixed; z-index: 70; pointer-events: none; transform: translate(-50%, -100%); width: 260px; box-sizing: border-box;
    display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 10px; background: #1f1f23; color: #fff;
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.25); animation: pop 0.14s ease-out both;
  }
  .hovercard .k { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #a5b4fc; }
  .hovercard .k.open { color: #fdba74; }
  .hovercard .t { font-size: 13.5px; font-weight: 600; line-height: 1.35; }
  .hovercard .m { font-size: 11.5px; color: #b9b6ae; }

  @keyframes rise { 0% { transform: scaleY(0); opacity: 0; } 100% { transform: scaleY(1); opacity: 1; } }
  @keyframes breathe { 0%, 100% { stroke-opacity: 1; } 50% { stroke-opacity: 0.25; } }
  @keyframes ping { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(3.2); opacity: 0; } }
  @keyframes pop { 0% { opacity: 0; } 100% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .brick, .brick.open, .ping, .hovercard { animation: none; }
    .band, .bandfill, .bandtop { transition: none; }
  }
</style>
