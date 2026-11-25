<script lang="ts">
  import { app } from "$lib/stores/app.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import {
    checkinSrc,
    readBinaryFile,
    saveBinaryFile,
  } from "$lib/ipc";
  import { save } from "@tauri-apps/plugin-dialog";
  import CheckinLightbox from "$lib/components/CheckinLightbox.svelte";

  let lightboxIndex = $state<number | null>(null);
  let downloadingId = $state<number | null>(null);

  // "Download" a check-in GIF: read its bytes, then write a copy to a location
  // the user picks via the native save dialog (so it's easy to share).
  async function downloadCheckin(id: number, path: string, iso: string) {
    if (downloadingId !== null) return;
    downloadingId = id;
    try {
      const d = new Date(iso.replace(" ", "T") + "Z");
      const stamp = d.toISOString().slice(0, 10);
      const dest = await save({
        defaultPath: `check-in-${stamp}.gif`,
        filters: [{ name: "GIF", extensions: ["gif"] }],
      });
      if (!dest) return; // user cancelled
      const bytes = await readBinaryFile(path);
      await saveBinaryFile(dest, bytes);
      app.setFlash("📥 Check-in saved");
    } catch (e) {
      app.setFlash(`Couldn't download: ${e}`);
    } finally {
      downloadingId = null;
    }
  }

  // Activity is the camera check-in gallery (Sprint 77 removed the Kandinsky
  // weekly grid — the selfies tell the story of the weeks better).
  $effect(() => {
    void app.refreshCheckins();
  });

  function fmtCheckin(iso: string): string {
    // Backend stores UTC "YYYY-MM-DD HH:MM:SS"; render in local locale.
    const d = new Date(iso.replace(" ", "T") + "Z");
    return d.toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
</script>

<main class="flex h-full w-full flex-col bg-neutral-50 dark:bg-neutral-950">
  <header class="flex items-center justify-between border-b border-neutral-200/70 px-6 py-4 dark:border-neutral-700/70">
    <div>
      <h1 class="text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
        Activity
      </h1>
      <p class="text-xs text-neutral-500 dark:text-neutral-400">
        Camera check-ins captured when you create a today's list.
      </p>
    </div>
  </header>

    <div class="flex-1 overflow-y-auto p-6">
      <!-- Opt-in toggle + privacy note -->
      <div class="mb-6 flex items-start justify-between gap-4 rounded-xl border border-neutral-200/70 bg-white/60 p-4 dark:border-neutral-700/60 dark:bg-neutral-900/40">
        <div class="min-w-0">
          <p class="text-sm font-medium text-neutral-800 dark:text-neutral-200">Camera check-ins</p>
          <p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            When on, creating a today's list snaps a ~1s webcam GIF. Uses your camera, stays on your Mac, never uploaded. Turn it off anytime.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={theme.checkinsEnabled}
          aria-label="Toggle camera check-ins"
          class="relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors"
          class:bg-blue-600={theme.checkinsEnabled}
          class:bg-neutral-300={!theme.checkinsEnabled}
          class:dark:bg-neutral-700={!theme.checkinsEnabled}
          onclick={() => theme.setCheckinsEnabled(!theme.checkinsEnabled)}
        >
          <span
            class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
            class:translate-x-5={theme.checkinsEnabled}
          ></span>
        </button>
      </div>

      {#if app.checkins.length === 0}
        <p class="mt-10 text-center text-sm text-neutral-400 dark:text-neutral-500">
          {theme.checkinsEnabled
            ? "No check-ins yet — create a today's list to snap your first one."
            : "No check-ins yet. Enable the toggle above to start."}
        </p>
      {:else}
        <div class="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
          {#each app.checkins as c, i (c.id)}
            <figure class="group relative overflow-hidden rounded-xl border border-neutral-200/70 bg-black/5 dark:border-neutral-700/60 dark:bg-white/5">
              <div class="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  title="Download / share this GIF"
                  aria-label="Download check-in GIF"
                  class="rounded-full bg-black/50 p-1 text-white/90 transition-colors hover:bg-black/80 disabled:opacity-50"
                  disabled={downloadingId === c.id}
                  onclick={() => downloadCheckin(c.id, c.path, c.createdAt)}
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v6.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 111.414-1.414L9 10.586V4a1 1 0 011-1zM4 15a1 1 0 011-1h10a1 1 0 110 2H5a1 1 0 01-1-1z" clip-rule="evenodd" /></svg>
                </button>
                <button
                  type="button"
                  title="Delete check-in"
                  aria-label="Delete check-in"
                  class="rounded-full bg-black/50 p-1 text-white/90 transition-colors hover:bg-red-600"
                  onclick={() => app.deleteCheckin(c.id)}
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zm-1 6a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 112 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg>
                </button>
              </div>
              <button
                type="button"
                class="block w-full cursor-zoom-in"
                aria-label="View check-in {fmtCheckin(c.createdAt)}"
                onclick={() => (lightboxIndex = i)}
              >
                <img src={checkinSrc(c.path)} alt="Check-in {fmtCheckin(c.createdAt)}" class="aspect-[4/3] w-full object-cover" />
              </button>
              <figcaption class="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                {fmtCheckin(c.createdAt)}
              </figcaption>
            </figure>
          {/each}
        </div>
      {/if}
    </div>
</main>

{#if lightboxIndex !== null}
  <CheckinLightbox
    checkins={app.checkins}
    startIndex={lightboxIndex}
    onClose={() => (lightboxIndex = null)}
  />
{/if}

