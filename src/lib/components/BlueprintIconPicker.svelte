<script lang="ts">
  // Sprint 86: the icon picker for a Blueprint icon node. Emoji tab = the
  // macOS emoji picker (every emoji, with its own search and recents): we focus
  // our small field, ask the backend to open the Character Viewer, and take the
  // first emoji that lands in the field. Concepts tab = the line icons used by
  // `:name:` in notes.
  import { openEmojiPicker } from "$lib/ipc";
  import { CONCEPT_ICONS, firstEmoji } from "$lib/blueprintElements";
  import { iconInlineSvg } from "$lib/storyIcons";

  let { onPick }: { onPick: (icon: string) => void } = $props();

  let tab = $state<"emoji" | "concepts">("emoji");
  let emojiField: HTMLInputElement | undefined = $state();
  let conceptQ = $state("");
  let searchEl: HTMLInputElement | undefined = $state();
  let hint = $state("");

  $effect(() => {
    if (tab === "emoji") queueMicrotask(() => emojiField?.focus());
    else queueMicrotask(() => searchEl?.focus());
  });

  async function openSystemPicker() {
    emojiField?.focus();
    try {
      await openEmojiPicker();
      hint = "";
    } catch {
      hint = "Couldn't open it here: press ⌃⌘Space instead";
    }
    emojiField?.focus();
  }

  function onEmojiInput(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const emoji = firstEmoji(el.value);
    if (emoji) {
      el.value = "";
      onPick(emoji);
    }
  }

  let concepts = $derived(
    CONCEPT_ICONS.filter((i) => {
      const n = conceptQ.trim().toLowerCase();
      return !n || i.key.includes(n) || i.label.toLowerCase().includes(n);
    }),
  );
</script>

<div class="bp-ipick nowheel">
  <div class="tabs">
    <button type="button" aria-pressed={tab === "emoji"} onclick={() => (tab = "emoji")}>Emoji</button>
    <button type="button" aria-pressed={tab === "concepts"} onclick={() => (tab = "concepts")}>Concepts</button>
  </div>

  {#if tab === "emoji"}
    <button type="button" class="open" onclick={openSystemPicker}>
      <span class="big">😀</span>
      <span><b>Choose emoji…</b><small>Opens the macOS emoji picker: every emoji, with its search and recents</small></span>
    </button>
    <input
      bind:this={emojiField}
      class="field"
      placeholder="…or type / paste one here"
      aria-label="Emoji"
      oninput={onEmojiInput}
    />
    <p class="foot">{hint || "Shortcut: ⌃⌘Space. The emoji you pick goes straight onto the node."}</p>
  {:else}
    <input bind:this={searchEl} bind:value={conceptQ} class="field" placeholder="Search icons…" />
    <div class="grid">
      {#each concepts as c (c.key)}
        <button type="button" title={c.label} onclick={() => onPick(`c:${c.key}`)}>
          {@html iconInlineSvg(c)}<span>{c.key}</span>
        </button>
      {:else}
        <p class="foot">No icon matches</p>
      {/each}
    </div>
    <p class="foot">Same set as :name: icons in notes</p>
  {/if}
</div>

<style>
  .bp-ipick {
    width: 360px;
    max-height: calc(100vh - 16px);
    box-sizing: border-box;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    border-radius: 12px;
    background: #fff;
    color: rgb(23, 23, 23);
    border: 1px solid rgba(0, 0, 0, 0.1);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
    font-family: ui-sans-serif, system-ui, sans-serif;
  }
  :global(html.dark) .bp-ipick {
    background: rgb(28, 28, 31);
    color: rgb(229, 229, 229);
    border-color: rgba(255, 255, 255, 0.1);
  }
  .tabs {
    display: flex;
    gap: 4px;
  }
  .tabs button {
    border: 1px solid rgba(0, 0, 0, 0.12);
    background: none;
    border-radius: 99px;
    padding: 2px 10px;
    font-size: 11.5px;
    cursor: pointer;
    color: inherit;
  }
  .tabs button[aria-pressed="true"] {
    background: rgb(23, 23, 23);
    border-color: rgb(23, 23, 23);
    color: #fff;
  }
  :global(html.dark) .tabs button {
    border-color: rgba(255, 255, 255, 0.14);
  }
  :global(html.dark) .tabs button[aria-pressed="true"] {
    background: rgb(229, 229, 229);
    color: rgb(23, 23, 23);
  }
  .open {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: transparent;
    border-radius: 10px;
    padding: 10px;
    cursor: pointer;
    text-align: left;
    color: inherit;
  }
  :global(html.dark) .open {
    border-color: rgba(255, 255, 255, 0.12);
  }
  .open:hover {
    border-color: var(--accent, #2563eb);
  }
  .big {
    font-size: 26px;
    line-height: 1;
    font-family: "Apple Color Emoji", "Segoe UI Emoji", sans-serif;
  }
  .open b {
    display: block;
    font-size: 12.5px;
  }
  .open small {
    display: block;
    font-size: 11.5px;
    color: rgb(120, 124, 132);
  }
  .field {
    width: 100%;
    box-sizing: border-box;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.12);
    padding: 7px 9px;
    font: inherit;
    font-size: 13px;
    background: transparent;
    color: inherit;
    outline: none;
  }
  .field:focus {
    border-color: var(--accent, #2563eb);
  }
  :global(html.dark) .field {
    border-color: rgba(255, 255, 255, 0.14);
  }
  /* All ~50 concept icons fit without inner scrolling on a normal window;
     on a short one the grid scrolls (and wheel events stay here: nowheel). */
  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
    min-height: 0;
    max-height: min(400px, 60vh);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .grid button {
    display: grid;
    justify-items: center;
    gap: 3px;
    padding: 6px 2px 4px;
    min-height: 50px;
    border: 1px solid transparent;
    background: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: 9px;
    color: rgb(120, 124, 132);
    overflow: hidden;
  }
  .grid button span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grid button:hover {
    border-color: rgba(0, 0, 0, 0.1);
    color: inherit;
  }
  .grid :global(svg) {
    width: 22px;
    height: 22px;
    flex: none;
    overflow: visible;
  }
  .foot {
    margin: 0;
    font-size: 11px;
    color: rgb(140, 144, 152);
  }
</style>
