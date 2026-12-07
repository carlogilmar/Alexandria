<script lang="ts">
  // The project chip (Sprint 83): shows the item's project (or "＋ project")
  // and opens a small keyboard picker to file it — the same control on notes,
  // tasks, blueprints, boards and Library rows. One project per item.
  // The popover is position:fixed and mounted on <body>, so it is never
  // clipped by a scrolling or overflow-hidden parent (Library rows, the task
  // window) and its clicks never reach a clickable row underneath.
  import { tick } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import type { ProjectItemKind } from "$lib/ipc";

  let {
    kind,
    id,
    size = "sm",
    emptyLabel = "＋ project",
  }: { kind: ProjectItemKind; id: number; size?: "sm" | "md"; emptyLabel?: string } = $props();

  let project = $derived(app.projectOf(kind, id));

  let open = $state(false);
  let q = $state("");
  let hi = $state(0);
  let pos = $state({ left: 0, top: 0 });
  let btn = $state<HTMLButtonElement>();
  let input = $state<HTMLInputElement>();
  let pop = $state<HTMLDivElement>();

  type Opt = { key: string; label: string; color: string | null; meta: string; run: () => void; current?: boolean; create?: boolean; none?: boolean };

  let options = $derived.by<Opt[]>(() => {
    const query = q.trim().toLowerCase();
    const cur = app.projectIdOf(kind, id);
    const list: Opt[] = app.projects
      .filter((p) => p.status !== "done" || p.id === cur)
      .filter((p) => !query || p.name.toLowerCase().includes(query))
      .map((p) => ({
        key: `p${p.id}`,
        label: p.name,
        color: p.color,
        meta: p.status === "paused" ? "paused" : p.status === "done" ? "done" : "",
        current: p.id === cur,
        run: () => choose(p.id),
      }));
    if (cur !== null && !query) list.push({ key: "none", label: "No project", color: null, meta: "", none: true, run: () => choose(null) });
    if (query && !app.projects.some((p) => p.name.toLowerCase() === query)) {
      list.push({ key: "new", label: `Create “${q.trim()}”`, color: null, meta: "", create: true, run: () => void createAndChoose(q) });
    }
    return list;
  });

  $effect(() => {
    void q;
    hi = 0;
  });

  async function toggle(e: MouseEvent) {
    e.stopPropagation();
    if (open) return close();
    const r = btn!.getBoundingClientRect();
    const W = 260;
    pos = { left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)), top: r.bottom + 6 };
    q = "";
    open = true;
    await tick();
    // flip above when there's no room below
    if (pop) {
      const h = pop.getBoundingClientRect().height;
      if (r.bottom + 6 + h > window.innerHeight - 8) pos = { ...pos, top: Math.max(8, r.top - 6 - h) };
    }
    input?.focus();
  }
  function close() {
    open = false;
  }
  function choose(pid: number | null) {
    close();
    void app.setProject(kind, id, pid);
  }
  async function createAndChoose(name: string) {
    close();
    const p = await app.newProject(name);
    if (p) await app.setProject(kind, id, p.id);
  }
  function onKey(e: KeyboardEvent) {
    const n = options.length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); hi = (hi + 1) % n; }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); hi = (hi - 1 + n) % n; }
    else if (e.key === "Enter" || e.key === "Tab") {
      if (!n) return;
      e.preventDefault();
      options[hi]?.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      btn?.focus();
    }
  }
  // Mount the popover on <body>: a transformed or blurred ancestor (a modal,
  // the blueprint header) would otherwise become its containing block.
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  function onWindowDown(e: PointerEvent) {
    if (!open) return;
    const t = e.target as Node;
    if (pop?.contains(t) || btn?.contains(t)) return;
    close();
  }
</script>

<svelte:window onpointerdown={onWindowDown} onresize={close} />

<button
  bind:this={btn}
  type="button"
  class="chip {size}"
  class:empty={!project}
  style:--pc={project?.color ?? "var(--accent)"}
  title={project ? `Project: ${project.name} — click to change` : "File under a project"}
  aria-haspopup="listbox"
  aria-expanded={open}
  onclick={toggle}
>
  {#if project}
    <span class="dot"></span><span class="nm">{project.name}</span>
  {:else}
    {emptyLabel}
  {/if}
</button>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div bind:this={pop} use:portal class="pop" style:left="{pos.left}px" style:top="{pos.top}px" onclick={(e) => e.stopPropagation()}>
    <input
      bind:this={input}
      bind:value={q}
      class="find"
      placeholder={app.projects.length ? "Find or create a project…" : "Name your first project…"}
      aria-label="Find or create a project"
      onkeydown={onKey}
    />
    {#if options.length}
      <ul role="listbox">
        {#each options as o, i (o.key)}
          <li
            role="option"
            aria-selected={i === hi}
            class:hi={i === hi}
            class:cur={o.current}
            onmousedown={(e) => { e.preventDefault(); o.run(); }}
            onmouseenter={() => (hi = i)}
          >
            {#if o.create}<span class="plus">＋</span>
            {:else if o.none}<i class="ring"></i>
            {:else}<i style:background={o.color}></i>{/if}
            <span class="lbl">{o.label}</span>
            {#if o.meta}<span class="meta">{o.meta}</span>{/if}
            {#if o.current}<span class="tick">✓</span>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty-msg">Type a name to create a project.</p>
    {/if}
    <div class="keys"><span>↑↓ move</span><span>Enter pick</span><span>Esc close</span></div>
  </div>
{/if}

<style>
  .chip {
    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; max-width: 200px;
    border-radius: 999px; font-weight: 600; white-space: nowrap; cursor: pointer;
    color: color-mix(in srgb, var(--pc) 78%, #000);
    background: color-mix(in srgb, var(--pc) 13%, transparent);
    border: 1px solid color-mix(in srgb, var(--pc) 32%, transparent);
    transition: background 0.15s, border-color 0.15s;
  }
  :global(.dark) .chip { color: color-mix(in srgb, var(--pc) 62%, #fff); }
  .chip.sm { height: 22px; padding: 0 8px; font-size: 11.5px; }
  .chip.md { height: 26px; padding: 0 10px; font-size: 12px; }
  .chip:hover { background: color-mix(in srgb, var(--pc) 20%, transparent); }
  .chip.empty {
    color: var(--accent); background: transparent;
    border: 1px dashed color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .chip.empty:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .dot { width: 8px; height: 8px; border-radius: 3px; flex-shrink: 0; background: var(--pc); }
  .nm { overflow: hidden; text-overflow: ellipsis; }

  .pop {
    position: fixed; z-index: 80; width: 260px; padding: 6px; border-radius: 12px;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.16);
    font-size: 13px; color: #18181b; text-align: left; font-weight: 400;
    animation: pop 0.12s ease-out both;
  }
  :global(.dark) .pop { background: #18181b; border-color: #2e2e33; color: #f4f4f5; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5); }
  .find {
    width: 100%; height: 32px; box-sizing: border-box; padding: 0 10px; margin-bottom: 4px; border-radius: 8px;
    border: 1px solid transparent; background: #f4f4f5; color: inherit; font-size: 13px; outline: none;
  }
  .find:focus { border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
  :global(.dark) .find { background: #232326; }
  ul { list-style: none; margin: 0; padding: 0; max-height: 260px; overflow-y: auto; }
  li { display: flex; align-items: center; gap: 9px; height: 32px; padding: 0 10px; border-radius: 8px; cursor: pointer; }
  li.hi { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  li.cur .lbl { font-weight: 600; }
  li i { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
  li i.ring { border: 1.5px dashed #a1a1aa; box-sizing: border-box; }
  .lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { font-size: 11px; color: #a1a1aa; }
  .tick, .plus { color: var(--accent); font-weight: 700; }
  .plus { width: 10px; text-align: center; }
  .empty-msg { margin: 6px 10px; font-size: 12px; color: #a1a1aa; }
  .keys { display: flex; gap: 12px; margin-top: 4px; padding: 7px 10px 3px; border-top: 1px solid #f0f0f2; font-size: 11px; color: #a1a1aa; }
  :global(.dark) .keys { border-color: #2a2a2e; }
  @keyframes pop { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .pop { animation: none; } }
</style>
