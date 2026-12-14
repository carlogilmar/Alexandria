<script module lang="ts">
  import { createMarkdownIt } from "$lib/markdownit";
  const md = createMarkdownIt();
</script>

<script lang="ts">
  // One node of a ```diagram note block (Sprint 85): a card, a text note or a
  // header. Double-click edits its text; colour and delete live in the
  // canvas's selection toolbar, so nothing floats outside the node. Cards have
  // four connection dots (click one, then click another card — DiagramCanvas).
  import { onMount } from "svelte";
  import { Handle, Position } from "@xyflow/svelte";
  import { CARD_COLORS, cardAccent } from "$lib/cardColors";

  type NodeData = {
    kind: "card" | "text" | "header";
    nodeId: number;
    title: string;
    desc: string;
    color: string | null;
    text: string;
    fresh?: boolean;
    onEdit: (nodeId: number, patch: { title?: string; desc?: string; text?: string }) => void;
  };
  let { data, selected = false }: { id: string; data: NodeData; selected?: boolean } = $props();

  type Field = "title" | "desc" | "text";
  let editing = $state<Field | null>(null);
  let draftText = $state("");
  let field = $state<HTMLInputElement | HTMLTextAreaElement>();

  function start(f: Field, e?: Event) {
    e?.stopPropagation();
    draftText = f === "title" ? data.title : f === "desc" ? data.desc : data.text;
    editing = f;
    queueMicrotask(() => {
      field?.focus();
      if (field instanceof HTMLInputElement) field.select();
    });
  }
  function commit() {
    const f = editing;
    if (!f) return;
    editing = null;
    const v = f === "title" || data.kind === "header" ? draftText.trim() : draftText;
    const cur = f === "title" ? data.title : f === "desc" ? data.desc : data.text;
    if (v === cur || (f === "title" && !v)) return;
    data.onEdit(data.nodeId, { [f]: v });
  }
  function onKey(e: KeyboardEvent) {
    e.stopPropagation(); // keep Backspace etc. away from the canvas
    if (e.key === "Escape") {
      e.preventDefault();
      editing = null;
    } else if (e.key === "Enter" && (editing === "title" || data.kind === "header" || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      commit();
    }
  }

  onMount(() => {
    if (data.fresh) start(data.kind === "card" ? "title" : "text");
  });

  let hue = $derived(data.color && data.color !== "gray" ? (CARD_COLORS.find((c) => c.name === data.color)?.hue ?? null) : null);
  let accent = $derived(cardAccent(data.color));
  let descHtml = $derived(data.desc.trim() ? md.renderInline(data.desc) : "");
</script>

{#if data.kind === "card"}
  <div
    class="dg-card"
    class:dg-sel={selected}
    class:dg-tinted={hue != null}
    style:--dg-accent={accent ?? undefined}
    style:--dg-h={hue ?? undefined}
  >
    <Handle id="t" type="source" position={Position.Top} class="dg-dot" />
    <Handle id="r" type="source" position={Position.Right} class="dg-dot" />
    <Handle id="b" type="source" position={Position.Bottom} class="dg-dot" />
    <Handle id="l" type="source" position={Position.Left} class="dg-dot" />

    {#if editing === "title"}
      <input bind:this={field} bind:value={draftText} class="dg-in dg-title nodrag" onblur={commit} onkeydown={onKey} placeholder="Card name" />
    {:else}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="dg-title" ondblclick={(e) => start("title", e)}>{data.title.trim() || "Untitled"}</div>
    {/if}

    {#if editing === "desc"}
      <textarea bind:this={field} bind:value={draftText} class="dg-in dg-desc nodrag" rows="3" onblur={commit} onkeydown={onKey} placeholder="Description… (⌘↩ to save)"></textarea>
    {:else if descHtml}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="dg-desc" ondblclick={(e) => start("desc", e)}>{@html descHtml}</div>
    {:else if selected}
      <!-- Only the name shows until a description is added. -->
      <button type="button" class="dg-adddesc nodrag" onclick={(e) => start("desc", e)}>＋ description</button>
    {/if}
  </div>
{:else if data.kind === "header"}
  {#if editing}
    <input bind:this={field} bind:value={draftText} class="dg-in dg-header nodrag" onblur={commit} onkeydown={onKey} placeholder="Header" />
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="dg-header" class:dg-sel={selected} ondblclick={(e) => start("text", e)}>{data.text.trim() || "Header"}</div>
  {/if}
{:else if editing}
  <textarea bind:this={field} bind:value={draftText} class="dg-in dg-text nodrag" rows="3" onblur={commit} onkeydown={onKey} placeholder="Text… (⌘↩ to save)"></textarea>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dg-text" class:dg-sel={selected} class:dg-empty={!data.text.trim()} ondblclick={(e) => start("text", e)}>
    {data.text.trim() || "Double-click to write"}
  </div>
{/if}

<style>
  .dg-card {
    position: relative; box-sizing: border-box; width: 100%; padding: 10px 14px 10px 18px; border-radius: 10px;
    background: #fff; border: 1px solid #e4e4e7; box-shadow: 0 2px 6px rgb(0 0 0 / 0.06);
    --dg-accent: hsl(220 10% 62%);
  }
  .dg-card::before {
    content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; border-radius: 10px 0 0 10px; background: var(--dg-accent);
  }
  .dg-card.dg-tinted { background: hsl(var(--dg-h) 75% 97%); }
  :global(html.dark) .dg-card { background: #262626; border-color: #3a3a3a; --dg-accent: hsl(220 10% 45%); }
  :global(html.dark) .dg-card.dg-tinted { background: hsl(var(--dg-h) 26% 15%); }
  .dg-sel { outline: 2px solid var(--accent, #2563eb); outline-offset: 2px; }
  .dg-title { font-weight: 700; font-size: 14px; line-height: 1.3; text-align: center; color: #18181b; overflow-wrap: anywhere; }
  :global(html.dark) .dg-title { color: #f4f4f5; }
  .dg-desc { margin-top: 4px; font-size: 12px; line-height: 1.45; text-align: center; color: #52525b; overflow-wrap: anywhere; }
  :global(html.dark) .dg-desc { color: #a1a1aa; }
  .dg-adddesc {
    display: block; margin: 6px auto 0; padding: 1px 8px; border-radius: 99px; font-size: 11px; cursor: pointer;
    color: var(--accent, #2563eb); background: transparent; border: 1px dashed color-mix(in srgb, var(--accent, #2563eb) 45%, transparent);
  }
  .dg-in {
    width: 100%; box-sizing: border-box; border: 1px solid color-mix(in srgb, var(--accent, #2563eb) 50%, transparent);
    border-radius: 6px; padding: 3px 6px; outline: none; background: #fff; color: #18181b; font: inherit; resize: none;
  }
  :global(html.dark) .dg-in { background: #1c1c1f; color: #f4f4f5; }
  input.dg-title { text-align: center; }
  textarea.dg-desc { text-align: left; margin-top: 6px; }
  .dg-header {
    padding: 2px 4px; border-radius: 6px; white-space: nowrap; min-width: 80px;
    font-size: 20px; font-weight: 800; letter-spacing: -0.01em; color: #18181b;
  }
  :global(html.dark) .dg-header { color: #f4f4f5; }
  input.dg-header { width: 260px; }
  .dg-text {
    box-sizing: border-box; max-width: 320px; min-width: 120px; padding: 4px 6px; border-radius: 6px;
    font-size: 13px; line-height: 1.45; color: #3f3f46; white-space: pre-wrap;
  }
  :global(html.dark) .dg-text { color: #d4d4d8; }
  textarea.dg-text { width: 240px; }
  .dg-empty { color: #a1a1aa; font-style: italic; }

  /* Connection dots: always findable on a card, bigger on hover. */
  .dg-card :global(.dg-dot) {
    width: 10px; height: 10px; border: 2px solid #fff; background: var(--dg-accent);
    opacity: 0; transition: opacity .12s, scale .12s;
  }
  :global(html.dark) .dg-card :global(.dg-dot) { border-color: #262626; }
  .dg-card:hover :global(.dg-dot),
  .dg-card.dg-sel :global(.dg-dot),
  :global(.dg-connecting) .dg-card :global(.dg-dot) { opacity: 1; }
  .dg-card :global(.dg-dot:hover) { scale: 1.5; background: var(--accent, #2563eb); }
  .dg-card :global(.dg-dot.dg-dot-armed) { opacity: 1; background: var(--accent, #2563eb); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent, #2563eb) 30%, transparent); }
</style>
