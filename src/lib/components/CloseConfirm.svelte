<script lang="ts">
  import { fade, scale } from "svelte/transition";

  // Sprint 80 — guard against an accidental ⌘W (it sits next to ⌘E). The
  // window's close request is intercepted in +page.svelte and this asks first.
  // Safe defaults: Enter and Esc KEEP the window; closing takes the button or a
  // second ⌘W (handled by the close-request listener, not here).
  let { onKeep, onClose }: { onKeep: () => void; onClose: () => void } = $props();

  let keepBtn = $state<HTMLButtonElement>();
  $effect(() => keepBtn?.focus());

  function onKey(e: KeyboardEvent) {
    // Capture phase: swallow keys so nothing behind the dialog reacts.
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      onKeep();
    }
  }
</script>

<svelte:window onkeydowncapture={onKey} />

<div
  class="fixed inset-0 z-[500] flex items-center justify-center bg-neutral-900/40 backdrop-blur-sm dark:bg-black/50"
  in:fade={{ duration: 100 }}
  out:fade={{ duration: 100 }}
>
  <button class="absolute inset-0 cursor-default" aria-label="Keep the window open" onclick={onKeep}></button>
  <div
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="close-confirm-title"
    aria-describedby="close-confirm-desc"
    class="relative w-[22rem] rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900"
    in:scale={{ start: 0.96, duration: 120 }}
  >
    <h2 id="close-confirm-title" class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
      Close Alexandria?
    </h2>
    <p id="close-confirm-desc" class="mt-1.5 text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-400">
      Did you mean ⌘E? Press <kbd class="rounded border border-neutral-300 px-1 font-sans text-[11px] dark:border-neutral-600">⌘W</kbd>
      again to close the window.
    </p>
    <div class="mt-4 flex justify-end gap-2">
      <button
        class="h-8 rounded-lg px-3 text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
        onclick={onClose}
      >
        Close window
      </button>
      <button bind:this={keepBtn} class="btn-accent h-8 rounded-lg px-3 text-[13px] font-semibold" onclick={onKeep}>
        Keep open
      </button>
    </div>
  </div>
</div>
