<script lang="ts">
  // "＋ tag" on a task row (Sprint 84): opens a small keyboard picker to add
  // existing or new tags. It stays open after each pick so several tags go on
  // in one go. Same popover as ProjectPicker (fixed, mounted on <body>).
  import { tick } from "svelte";
  import { app } from "$lib/stores/app.svelte";
  import { tagColor } from "$lib/tasktime";
  import type { Tag } from "$lib/ipc";

  let { todoId, current = [] }: { todoId: number; current?: Tag[] } = $props();

  let open = $state(false);
  let q = $state("");
  let hi = $state(0);
  let pos = $state({ left: 0, top: 0 });
  let btn = $state<HTMLButtonElement>();
  let input = $state<HTMLInputElement>();
  let pop = $state<HTMLDivElement>();

  type Opt = { key: string; label: string; color: string; create?: boolean };
  let options = $derived.by<Opt[]>(() => {
    const query = q.trim().replace(/^#/, "");
    const lq = query.toLowerCase();
    const have = new Set(current.map((t) => t.id));
    const list: Opt[] = app.allTags
      .filter((t) => !have.has(t.id) && (!lq || t.name.toLowerCase().includes(lq)))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(lq)) - Number(!b.name.toLowerCase().startsWith(lq)) || a.name.localeCompare(b.name))
      .slice(0, 8)
      .map((t) => ({ key: `t${t.id}`, label: t.name, color: tagColor(t) }));
    if (query && !app.allTags.some((t) => t.name.toLowerCase() === lq)) {
      list.push({ key: "new", label: query, color: "#a1a1aa", create: true });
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
    const W = 240;
    pos = { left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)), top: r.bottom + 6 };
    q = "";
    open = true;
    await tick();
    if (pop) {
      const h = pop.getBoundingClientRect().height;
      if (r.bottom + 6 + h > window.innerHeight - 8) pos = { ...pos, top: Math.max(8, r.top - 6 - h) };
    }
    input?.focus();
  }
  function close() {
    open = false;
  }
  async function add(o: Opt) {
    q = "";
    await app.addTagToTask(todoId, o.label);
    input?.focus();
  }
  function onKey(e: KeyboardEvent) {
    const n = options.length;
    if (e.key === "ArrowDown" && n) { e.preventDefault(); hi = (hi + 1) % n; }
    else if (e.key === "ArrowUp" && n) { e.preventDefault(); hi = (hi - 1 + n) % n; }
    else if (e.key === "Enter" || e.key === "Tab") {
      if (!n) return;
      e.preventDefault();
      void add(options[hi]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      btn?.focus();
    }
  }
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
  class="add"
  class:on={open}
  title="Add tags"
  aria-haspopup="listbox"
  aria-expanded={open}
  onclick={toggle}
>＋ tag</button>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div bind:this={pop} use:portal class="pop" style:left="{pos.left}px" style:top="{pos.top}px" onclick={(e) => e.stopPropagation()}>
    <input
      bind:this={input}
      bind:value={q}
      class="find"
      placeholder="Find or create a tag…"
      aria-label="Find or create a tag"
      onkeydown={onKey}
    />
    {#if options.length}
      <ul role="listbox">
        {#each options as o, i (o.key)}
          <li
            role="option"
            aria-selected={i === hi}
            class:hi={i === hi}
            onmousedown={(e) => { e.preventDefault(); void add(o); }}
            onmouseenter={() => (hi = i)}
          >
            {#if o.create}<span class="plus">＋</span>{:else}<i style:background={o.color}></i>{/if}
            <span class="lbl">{o.create ? `Create “${o.label}”` : o.label}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty-msg">{app.allTags.length ? "No more tags — type to create one." : "Type a name to create a tag."}</p>
    {/if}
    <div class="keys"><span>↑↓ move</span><span>Enter add</span><span>Esc close</span></div>
  </div>
{/if}

<style>
  .add {
    display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px;
    font-size: 11px; font-weight: 600; cursor: pointer; color: var(--accent); background: transparent;
    border: 1px dashed color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .add:hover, .add.on { background: color-mix(in srgb, var(--accent) 8%, transparent); }

  .pop {
    position: fixed; z-index: 80; width: 240px; padding: 6px; border-radius: 12px;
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
  li { display: flex; align-items: center; gap: 9px; height: 30px; padding: 0 10px; border-radius: 8px; cursor: pointer; }
  li.hi { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  li i { width: 9px; height: 9px; border-radius: 99px; flex-shrink: 0; }
  .lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .plus { width: 9px; text-align: center; color: var(--accent); font-weight: 700; }
  .empty-msg { margin: 6px 10px; font-size: 12px; color: #a1a1aa; }
  .keys { display: flex; gap: 12px; margin-top: 4px; padding: 7px 10px 3px; border-top: 1px solid #f0f0f2; font-size: 11px; color: #a1a1aa; }
  :global(.dark) .keys { border-color: #2a2a2e; }
  @keyframes pop { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .pop { animation: none; } }
</style>
