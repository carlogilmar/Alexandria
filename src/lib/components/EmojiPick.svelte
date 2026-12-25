<script lang="ts">
  // Sprint 86: a compact emoji chooser for board columns and cards. A row of
  // common picks, "More…" = the macOS emoji picker (any emoji), a field to type
  // or paste one, and Remove.
  import { openEmojiPicker } from "$lib/ipc";
  import { firstEmoji } from "$lib/blueprintElements";

  let {
    value,
    onPick,
  }: { value: string | null; onPick: (emoji: string | null) => void } = $props();

  const QUICK = ["🚀", "🔥", "✅", "🐛", "💡", "🎯", "⚠️", "🧪", "📦", "🔒", "⭐", "❤️", "👀", "⏳", "🚧", "🎉", "📌", "💬"];
  let field: HTMLInputElement | undefined = $state();

  function onInput(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const emoji = firstEmoji(el.value);
    if (emoji) {
      el.value = "";
      onPick(emoji);
    }
  }
  async function more() {
    field?.focus();
    try {
      await openEmojiPicker();
    } catch {
      /* the shortcut still works: ⌃⌘Space */
    }
    field?.focus();
  }
</script>

<div class="emoji-pick">
  <div class="grid">
    {#each QUICK as q (q)}
      <button type="button" class:on={value === q} onclick={() => onPick(q)} aria-label="Use {q}">{q}</button>
    {/each}
  </div>
  <div class="row">
    <button type="button" class="more" onclick={more} title="Open the macOS emoji picker (⌃⌘Space)">More…</button>
    <input bind:this={field} oninput={onInput} placeholder="or type / paste one" aria-label="Emoji" />
    {#if value}
      <button type="button" class="rm" onclick={() => onPick(null)}>Remove</button>
    {/if}
  </div>
</div>

<style>
  .emoji-pick {
    display: grid;
    gap: 6px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    gap: 2px;
  }
  .grid button {
    height: 28px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    cursor: pointer;
    font-size: 16px;
    line-height: 1;
    font-family: "Apple Color Emoji", "Segoe UI Emoji", sans-serif;
  }
  .grid button:hover {
    background: rgba(0, 0, 0, 0.05);
  }
  :global(html.dark) .grid button:hover {
    background: rgba(255, 255, 255, 0.08);
  }
  .grid button.on {
    border-color: var(--accent, #2563eb);
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .row input {
    flex: 1;
    min-width: 0;
    border-radius: 6px;
    border: 1px solid rgba(0, 0, 0, 0.14);
    padding: 4px 7px;
    font: inherit;
    font-size: 12px;
    background: transparent;
    color: inherit;
    outline: none;
  }
  :global(html.dark) .row input {
    border-color: rgba(255, 255, 255, 0.16);
  }
  .row input:focus {
    border-color: var(--accent, #2563eb);
  }
  .more,
  .rm {
    flex: none;
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    background: none;
    color: inherit;
    border: 1px solid rgba(0, 0, 0, 0.14);
  }
  :global(html.dark) .more,
  :global(html.dark) .rm {
    border-color: rgba(255, 255, 255, 0.16);
  }
  .rm {
    color: rgb(220, 38, 38);
  }
</style>
