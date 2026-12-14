<script lang="ts">
  // The "What needs doing?" field with inline metadata (Sprint 84): `#tag` adds
  // a tag, `@project` files the task. Typing `#` or `@` opens suggestions
  // (↑↓ to move, Tab / Enter to pick, Esc to close); a line under the field
  // shows what the task will get before you press Enter.
  import { app } from "$lib/stores/app.svelte";
  import { tagColor } from "$lib/tasktime";
  import { matchProjects, parseTaskInput, projectToken, tokenAtCaret } from "$lib/taskinput";

  let {
    placeholder = "What needs doing?",
    onAdd,
    input = $bindable(),
    compact = false,
  }: {
    placeholder?: string;
    onAdd: (raw: string) => Promise<void> | void;
    input?: HTMLInputElement;
    /** Small sidebar variant: slim field, no hint line, full-width suggestions. */
    compact?: boolean;
  } = $props();

  let value = $state("");
  let caret = $state(0);
  let active = $state(0);
  let dismissed = $state(false);

  let token = $derived(dismissed ? null : tokenAtCaret(value, caret));

  type Sugg = { key: string; label: string; insert: string; color: string; hint?: string };
  let suggestions = $derived.by<Sugg[]>(() => {
    if (!token) return [];
    const q = token.query.toLowerCase();
    if (token.kind === "@") {
      return matchProjects(token.query, app.projects)
        .slice(0, 6)
        .map((p) => ({
          key: `p${p.id}`,
          label: p.name,
          insert: `@${projectToken(p)}`,
          color: p.color,
          hint: p.status === "active" ? undefined : p.status,
        }));
    }
    const tags = app.allTags
      .filter((t) => t.name.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, 6)
      .map((t): Sugg => ({ key: `t${t.id}`, label: t.name, insert: `#${t.name}`, color: tagColor(t) }));
    const exists = app.allTags.some((t) => t.name.toLowerCase() === q);
    if (q && /\p{L}/u.test(q) && !exists) {
      tags.push({ key: "new", label: token.query, insert: `#${token.query}`, color: "#a3a3a3", hint: "new tag" });
    }
    return tags;
  });

  $effect(() => {
    // keep the highlighted row in range as the list changes
    if (active >= suggestions.length) active = 0;
  });

  let preview = $derived(parseTaskInput(value, app.projects));

  function sync() {
    caret = input?.selectionStart ?? value.length;
    dismissed = false;
  }

  function pick(s: Sugg) {
    if (!token || !input) return;
    const before = value.slice(0, token.start);
    const after = value.slice(caret).replace(/^[\p{L}\p{N}_-]*/u, "");
    const glue = after.startsWith(" ") ? "" : " ";
    value = before + s.insert + glue + after;
    const pos = (before + s.insert + glue).length;
    active = 0;
    queueMicrotask(() => {
      input?.setSelectionRange(pos, pos);
      sync();
    });
  }

  function onKeydown(e: KeyboardEvent) {
    if (suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      active = (active + 1) % suggestions.length;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      active = (active - 1 + suggestions.length) % suggestions.length;
    } else if (e.key === "Tab" || e.key === "Enter") {
      e.preventDefault();
      pick(suggestions[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      dismissed = true;
    }
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!preview.text) return;
    const raw = value;
    value = "";
    caret = 0;
    await onAdd(raw);
  }
</script>

<form onsubmit={submit} class="relative {compact ? '' : 'mb-4'}">
  <input
    bind:this={input}
    bind:value
    type="text"
    {placeholder}
    autocomplete="off"
    spellcheck="false"
    oninput={sync}
    onclick={sync}
    onkeyup={(e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") sync();
    }}
    onkeydown={onKeydown}
    onblur={() => (dismissed = true)}
    class="{compact ? 'rounded-lg px-3 py-2 text-[13px]' : 'rounded-xl px-4 py-3 text-[15px]'} w-full border border-neutral-200 bg-white/70 shadow-sm outline-none transition-shadow placeholder:text-neutral-400 focus:border-blue-300 focus:shadow focus:ring-2 focus:ring-blue-500/20 dark:border-neutral-700 dark:bg-neutral-900/40 dark:text-neutral-100 dark:placeholder:text-neutral-500"
  />

  {#if suggestions.length > 0}
    <div
      class="absolute top-full z-30 mt-1 overflow-hidden {compact ? 'inset-x-0' : 'left-3 w-72'} rounded-lg border border-neutral-200/80 bg-white py-1 text-sm shadow-lg dark:border-neutral-700/80 dark:bg-neutral-900"
      role="listbox"
    >
      <p class="px-3 pb-1 pt-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-neutral-400">
        {token?.kind === "@" ? "Project" : "Tag"}
      </p>
      {#each suggestions as s, i (s.key)}
        <button
          type="button"
          role="option"
          aria-selected={i === active}
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-neutral-700 dark:text-neutral-200"
          class:bg-neutral-100={i === active}
          class:dark:bg-neutral-800={i === active}
          onpointerdown={(e) => e.preventDefault()}
          onmouseenter={() => (active = i)}
          onclick={() => pick(s)}
        >
          <span class="h-2 w-2 shrink-0 rounded-full" style="background:{s.color}"></span>
          <span class="min-w-0 flex-1 truncate">{s.label}</span>
          {#if s.hint}<span class="shrink-0 text-[11px] text-neutral-400">{s.hint}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if preview.project || preview.tags.length}
    <div class="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-neutral-500 dark:text-neutral-400">
      <span>Adds</span>
      {#if preview.project}
        <span
          class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold"
          style="background:{preview.project.color}1f;color:{preview.project.color}"
        >
          <span class="h-1.5 w-1.5 rounded-full" style="background:{preview.project.color}"></span>{preview.project.name}
        </span>
      {/if}
      {#each preview.tags as t (t)}
        {@const known = app.allTags.find((x) => x.name.toLowerCase() === t.toLowerCase())}
        {@const c = known ? tagColor(known) : "#737373"}
        <span class="rounded-full px-1.5 py-0.5 font-medium" style="background:{c}1f;color:{c}">#{known?.name ?? t}</span>
      {/each}
    </div>
  {:else if !value && !compact}
    <p class="mt-1.5 px-1 text-[11px] text-neutral-400 dark:text-neutral-500">
      Type <kbd class="font-semibold">#</kbd> for a tag, <kbd class="font-semibold">@</kbd> for a project
    </p>
  {/if}
</form>
