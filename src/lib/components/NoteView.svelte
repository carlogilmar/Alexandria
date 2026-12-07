<script lang="ts">
  import { app } from "$lib/stores/app.svelte";
  import { formatTimestamp } from "$lib/format";
  import MarkdownEditor from "$lib/components/MarkdownEditor.svelte";
  import IdChip from "$lib/components/IdChip.svelte";
  import NoteBanner from "$lib/components/NoteBanner.svelte";
  import ProjectPicker from "$lib/components/ProjectPicker.svelte";

  let editingTitle = $state(false);
  let titleDraft = $state("");
  let titleInput: HTMLInputElement | undefined = $state();

  let prettyDate = $derived(
    app.selectedNote
      ? new Date(app.selectedNote.date + "T00:00:00").toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })
      : "",
  );

  function startTitleEdit() {
    if (!app.selectedNote) return;
    titleDraft = app.selectedNote.title;
    editingTitle = true;
    queueMicrotask(() => titleInput?.focus());
  }

  async function commitTitleEdit() {
    editingTitle = false;
    const next = titleDraft.trim();
    if (!next || !app.selectedNote || next === app.selectedNote.title) return;
    await app.renameSelectedNote(next);
  }

  function cancelTitleEdit() {
    editingTitle = false;
  }

  function onTitleKey(e: KeyboardEvent) {
    if (e.key === "Enter") commitTitleEdit();
    else if (e.key === "Escape") cancelTitleEdit();
  }

  async function commitBody(next: string) {
    await app.updateSelectedNoteBody(next);
  }

  // ⌘E toggles the note between preview and edit. Contextual (this listener only
  // exists while a note is open), so it stays out of the global shortcut set.
  let editor: MarkdownEditor | undefined = $state();
  function onWindowKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && (e.key === "e" || e.key === "E")) {
      if (editingTitle) return; // don't hijack ⌘E while renaming the title
      e.preventDefault();
      editor?.toggleEdit();
    }
  }
</script>

<svelte:window onkeydown={onWindowKey} />

{#if app.selectedNote}
  <main class="mx-auto flex min-h-full w-full max-w-4xl flex-col px-8 pb-10 pt-4">
    <!-- the banner carries the title, date, id and actions (Sprint 82) -->
    <div class="mb-8">
      {#key app.selectedNote.id}
      <NoteBanner>
        {#snippet actions()}
          <button
            type="button"
            class="act"
            style:color={app.selectedNote!.pinned ? "#f59e0b" : undefined}
            aria-label={app.selectedNote!.pinned ? "Unpin" : "Pin"}
            title={app.selectedNote!.pinned ? "Unpin" : "Pin to sidebar"}
            onclick={() => app.toggleSelectedNotePin()}
          >
            <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
              <path d="M10 1.5a.75.75 0 01.75.75v1.293l3.116 3.116a.75.75 0 01.184.74l-.842 2.526L15 11.5v.75a.75.75 0 01-.75.75H11v4l-1 1-1-1v-4H5.75A.75.75 0 015 12.25v-.75l1.792-1.575-.842-2.526a.75.75 0 01.184-.74L9.25 3.543V2.25A.75.75 0 0110 1.5z"/>
            </svg>
          </button>
          <button type="button" class="act danger" aria-label="Delete this note" title="Delete this note" onclick={() => app.deleteSelectedNote()}>
            <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4">
              <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" />
            </svg>
          </button>
        {/snippet}

        {#if editingTitle}
          <input
            bind:this={titleInput}
            bind:value={titleDraft}
            onblur={commitTitleEdit}
            onkeydown={onTitleKey}
            class="w-full rounded-md border-none bg-white/60 px-1 py-0 text-[32px] font-bold leading-tight tracking-tight text-neutral-900 outline-none dark:bg-black/30 dark:text-neutral-100"
            style="box-shadow: 0 0 0 2px var(--accent)"
          />
        {:else}
          <button
            type="button"
            class="block max-w-full truncate rounded-md text-left text-[32px] font-bold leading-tight tracking-tight text-neutral-900 transition-colors hover:bg-white/50 dark:text-neutral-100 dark:hover:bg-black/20"
            title="Rename"
            onclick={startTitleEdit}
          >
            {app.selectedNote.title}
          </button>
        {/if}
        <p class="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
          <span>Note · {prettyDate} · {app.selectedNote.date}</span>
          <IdChip kind="note" id={app.selectedNote.id} />
          <span class="normal-case tracking-normal"><ProjectPicker kind="note" id={app.selectedNote.id} size="md" /></span>
        </p>
      </NoteBanner>
      {/key}
    </div>

    {#key app.selectedNote.id}
      <MarkdownEditor
        bind:this={editor}
        value={app.selectedNote.body}
        placeholder="Write your note in markdown…"
        minHeight="18rem"
        onCommit={commitBody}
        outline
        floatingEdit
      />
    {/key}

    <footer class="mt-auto pt-8 text-xs text-neutral-400 dark:text-neutral-500">
      Last updated {formatTimestamp(app.selectedNote.updatedAt)}
    </footer>
  </main>
{/if}
