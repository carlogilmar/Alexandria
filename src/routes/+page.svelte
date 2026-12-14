<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { app } from "$lib/stores/app.svelte";
  import { theme } from "$lib/stores/theme.svelte";
  import Sidebar from "$lib/components/Sidebar.svelte";
  import ListView from "$lib/components/ListView.svelte";
  import Inspector from "$lib/components/Inspector.svelte";
  import Welcome from "$lib/components/Welcome.svelte";
  import HelpModal from "$lib/components/HelpModal.svelte";
  import NoteView from "$lib/components/NoteView.svelte";
  import MirrorView from "$lib/components/MirrorView.svelte";
  import AtlasView from "$lib/components/AtlasView.svelte";
  import FeedbackBoardView from "$lib/components/FeedbackBoardView.svelte";
  import ActivityView from "$lib/components/ActivityView.svelte";
  import LedgerView from "$lib/components/LedgerView.svelte";
  import ProjectsView from "$lib/components/ProjectsView.svelte";
  import ProjectView from "$lib/components/ProjectView.svelte";
  import PlannerView from "$lib/components/PlannerView.svelte";
  import HubView from "$lib/components/HubView.svelte";
  import BlueprintView from "$lib/components/BlueprintView.svelte";
  import GoToMenu from "$lib/components/GoToMenu.svelte";
  import CommandPalette from "$lib/components/CommandPalette.svelte";
  import FormattingHelp from "$lib/components/FormattingHelp.svelte";
  import AddEntityModal from "$lib/components/AddEntityModal.svelte";
  import FocusMode from "$lib/components/FocusMode.svelte";
  import PasswordsView from "$lib/components/PasswordsView.svelte";
  import SecondaryPane from "$lib/components/SecondaryPane.svelte";
  import CloseConfirm from "$lib/components/CloseConfirm.svelte";
  import ImageViewer from "$lib/components/ImageViewer.svelte";

  // Split (reference) pane: draggable divider between the main + reference pane.
  let splitFraction = $state(0.55);
  let mainRow: HTMLDivElement | undefined = $state();
  let dragging = $state(false);
  function startDrag(e: PointerEvent) {
    dragging = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onDrag(e: PointerEvent) {
    if (!dragging || !mainRow) return;
    const r = mainRow.getBoundingClientRect();
    splitFraction = Math.min(0.82, Math.max(0.25, (e.clientX - r.left) / r.width));
  }
  function endDrag(e: PointerEvent) {
    dragging = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
  }

  // Publish the reference pane's width as a CSS var so the note's floating Edit
  // FAB (viewport-fixed) can offset itself INTO the left/main pane when split.
  let mainRowW = $state(0);
  $effect(() => {
    const el = mainRow;
    if (!el) return;
    const measure = () => (mainRowW = el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  $effect(() => {
    const w = app.splitOpen ? Math.round(mainRowW * (1 - splitFraction)) : 0;
    document.documentElement.style.setProperty("--split-ref-w", `${w}px`);
  });

  // Friendly label for the current section (shown in the toolbar so the
  // icon-only nav isn't a mystery).
  const VIEW_LABELS: Record<string, string> = {
    home: "Home",
    list: "List",
    note: "Note",
    index: "The Hub",
    mirror: "The Mirror",
    feedback: "The Hub",
    "feedback-board": "Feedback",
    activity: "Activity",
    ledger: "The Ledger",
    planner: "Planner",
    hub: "The Hub",
    atlas: "The Atlas",
    blueprints: "The Hub",
    blueprint: "Blueprints",
    passwords: "Passwords",
    projects: "Projects",
    project: "Projects",
  };
  let viewLabel = $derived(VIEW_LABELS[app.view] ?? "");
  // The Library lives inside the Hub (Sprint 84); these views all render it.
  const HUB_VIEWS = new Set(["hub", "index", "blueprints", "feedback"]);

  // Toolbar breadcrumb (Sprint 82): the section, and the open item's name when
  // there is one. The section is a link back where that makes sense.
  const CRUMB_ICON = {
    note: "M5 3h7l3 3v11H5zM12 3v3h3",
    blueprint: "M3 4h5v5H3zM12 11h5v5h-5zM8 6.5h2.5a1.5 1.5 0 0 1 1.5 1.5v3",
    board: "M3 4h4v12H3zM8 4h4v8H8zM13 4h4v10h-4z",
    list: "M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01",
    view: "M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z",
    project: "M3 6.5h5l1.5 2H17v7.5H3zM3 6.5V4.5h4.5l1.5 2",
  };
  // An item filed under a project shows the project as its section (Sprint 83),
  // linking to the project page.
  function sectionFor(kind: "note" | "blueprint" | "board", id: number | null | undefined, fallback: string, go: () => void) {
    const p = id == null ? null : app.projectOf(kind, id);
    return p ? { section: p.name, go: () => app.openProject(p.id) } : { section: fallback, go };
  }
  let crumbs = $derived.by(() => {
    switch (app.view) {
      case "note":
        return { icon: CRUMB_ICON.note, leaf: app.selectedNote?.title ?? "", ...sectionFor("note", app.selectedNote?.id, "Notes", () => app.openIndex()) };
      case "blueprint":
        return { icon: CRUMB_ICON.blueprint, leaf: app.selectedBlueprint?.title ?? "", ...sectionFor("blueprint", app.selectedBlueprint?.id, "Blueprints", () => app.openBlueprints()) };
      case "feedback-board":
        return {
          icon: CRUMB_ICON.board, ...sectionFor("board", app.selectedFeedbackBoardId, "Boards", () => app.openFeedback()),
          leaf: app.feedbackBoards.find((b) => b.id === app.selectedFeedbackBoardId)?.title ?? "",
        };
      case "project":
        return { icon: CRUMB_ICON.project, section: "Projects", leaf: app.selectedProject?.name ?? "", go: () => app.openProjects() };
      case "projects":
        return { icon: CRUMB_ICON.project, section: "Projects", leaf: "", go: undefined };
      case "list":
        return { icon: CRUMB_ICON.list, section: app.selected?.isBacklog ? "Backlog" : "Lists", leaf: app.selected?.isBacklog ? "" : (app.selected?.title ?? ""), go: undefined };
      default:
        return { icon: CRUMB_ICON.view, section: viewLabel, leaf: "", go: undefined };
    }
  });

  // Close guard (Sprint 80): ⌘W sits next to ⌘E, so a window close request
  // (⌘W or the red traffic light) asks first instead of closing. A second ⌘W
  // while the dialog is open confirms. Best-effort: no-op in a plain browser.
  let closeConfirmOpen = $state(false);

  async function closeWindowNow() {
    closeConfirmOpen = false;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().destroy();
  }

  // The wide views (Atlas, Ledger, Mirror) collapse the sidebar every time
  // they open (app.openAtlas / openLedger / openMirror). Leaving them for any
  // other view brings it back if it was showing before.
  const WIDE_VIEWS = new Set(["atlas", "ledger", "mirror"]);
  $effect(() => {
    const wide = WIDE_VIEWS.has(app.view);
    if (!wide) untrack(() => app.leaveWideView());
  });

  onMount(() => {
    theme.init();
    app.init();

    let unlisten: (() => void) | undefined;
    let disposed = false;
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) =>
        getCurrentWindow().onCloseRequested((event) => {
          event.preventDefault();
          if (closeConfirmOpen) void closeWindowNow();
          else closeConfirmOpen = true;
        }),
      )
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch((err) => console.warn("[close guard] couldn't intercept window close:", err));
    return () => {
      disposed = true;
      unlisten?.();
    };
  });

  function isTypingInEditable(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  // A deliberately small shortcut set (Sprint 83): ⌘1–⌘5 open Today, Week, Hub,
  // Ledger and Projects, ⌘0 enters Focus; ⌘\ toggles the sidebar,
  // ⌘K (palette), Esc (dismiss) and ? (help) are the only other keys claimed.
  // macOS Dock badge (Sprint 79): open tasks in this week's Mon–Fri lists,
  // shown on the app icon. Cleared at zero. Best-effort (no-op in a browser).
  $effect(() => {
    const n = app.weekOpenCount;
    void import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => getCurrentWindow().setBadgeCount(n > 0 ? n : undefined))
      .catch((err) => console.warn("[dock badge] couldn't set the badge:", err));
  });

  function handleKeydown(e: KeyboardEvent) {
    app.touchVault(); // reset the vault idle-lock timer on any activity
    const mod = e.metaKey || e.ctrlKey;

    // Command palette — the universal finder / fallback for everything else.
    if (mod && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      app.paletteOpen = !app.paletteOpen;
      return;
    }

    if (!mod) {
      if (e.key === "Escape") {
        if (app.helpOpen) {
          app.helpOpen = false;
        } else if (app.selectedTodoId !== null) {
          app.selectTodo(null);
        }
        return;
      }
      // Only intercept "?" when the user isn't typing in a field.
      if (e.key === "?" && !isTypingInEditable(e.target)) {
        e.preventDefault();
        app.helpOpen = !app.helpOpen;
      }
      return;
    }

    // ⌘1–⌘5 + ⌘0 — the daily shortcuts (Sprint 83).
    switch (e.key) {
      case "1": // Today's list
        e.preventDefault();
        app.openTodayList();
        break;
      case "2": // Week planner
        e.preventDefault();
        app.openPlanner();
        break;
      case "3": // The Hub
        e.preventDefault();
        app.openHub();
        break;
      case "4": // The Ledger
        e.preventDefault();
        app.openLedger();
        break;
      case "5": // Projects
        e.preventDefault();
        app.openProjects();
        break;
      case "0": // Focus mode (screensaver)
        e.preventDefault();
        app.enterFocus();
        break;
      case "\\": // Show / hide the sidebar (Sprint 79)
        e.preventDefault();
        app.toggleSidebar();
        break;
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} onpointerdown={() => app.touchVault()} />

<div class="flex h-screen overflow-hidden">
  {#if !app.sidebarCollapsed}
    <Sidebar />
  {/if}
  <div
    class="flex min-w-0 flex-1 flex-col overflow-hidden transition-colors"
    class:bg-neutral-100={HUB_VIEWS.has(app.view)}
    class:dark:bg-neutral-950={HUB_VIEWS.has(app.view)}
  >
    <!-- Toolbar row (Sprint 82, "quiet + Go to"): where you are on the left
         (back + breadcrumb), Search and one Go-to menu on the right. Drag region. -->
    <div class="flex h-12 shrink-0 items-center gap-3 px-3" data-tauri-drag-region>
      {#if app.sidebarCollapsed}
        <button type="button" class="tbtn" title="Show sidebar — ⌘\" aria-label="Show sidebar" onclick={() => app.toggleSidebar()}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" class="h-4 w-4"><rect x="2.5" y="4" width="15" height="12" rx="2" /><line x1="7.5" y1="4" x2="7.5" y2="16" /></svg>
        </button>
      {/if}
      {#if app.canGoBack}
        <button type="button" class="tbtn" title="Back" aria-label="Back" onclick={() => app.back()}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M12 5l-5 5 5 5" /></svg>
        </button>
      {/if}
      <nav class="flex min-w-0 items-center gap-2 text-[13.5px]" aria-label="You are here">
        <span class="crumb-ic" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5"><path d={crumbs.icon} /></svg>
        </span>
        {#if crumbs.leaf}
          {#if crumbs.go}
            <button type="button" class="shrink-0 rounded px-0.5 font-medium text-neutral-500 transition-colors hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100" onclick={crumbs.go}>{crumbs.section}</button>
          {:else}
            <span class="shrink-0 font-medium text-neutral-500 dark:text-neutral-400">{crumbs.section}</span>
          {/if}
          <span class="text-neutral-300 dark:text-neutral-600">/</span>
          <span class="truncate font-semibold text-neutral-800 dark:text-neutral-100">{crumbs.leaf}</span>
        {:else}
          <span class="truncate font-semibold text-neutral-800 dark:text-neutral-100">{crumbs.section}</span>
        {/if}
      </nav>
      <span class="flex-1" data-tauri-drag-region></span>
      <button
        type="button"
        class="flex h-8 w-52 items-center gap-2 rounded-[9px] border border-neutral-200/80 bg-neutral-100/80 pl-3 pr-1.5 text-[13px] text-neutral-500 transition-colors hover:border-neutral-300 dark:border-neutral-700/70 dark:bg-neutral-800/70 dark:text-neutral-400 dark:hover:border-neutral-600"
        title="Search everything & jump anywhere"
        onclick={() => (app.paletteOpen = true)}
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="h-3.5 w-3.5"><path d="M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zM13 13l3.5 3.5" /></svg>
        <span class="flex-1 text-left">Search</span>
        <kbd class="rounded-[5px] border border-neutral-200 bg-white px-1.5 text-[11px] font-semibold text-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400">⌘K</kbd>
      </button>
      <button
        type="button"
        class="grid h-[38px] w-[38px] place-items-center rounded-full border transition-colors {app.splitOpen ? 'border-transparent text-white' : 'border-neutral-200 bg-white text-neutral-500 hover:text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'}"
        style={app.splitOpen ? "background: var(--accent)" : ""}
        title={app.splitOpen ? "Close split view" : "Split view — a reference beside what you're editing"}
        aria-label="Split view"
        aria-pressed={app.splitOpen}
        onclick={() => app.toggleSplit()}
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" class="h-4 w-4"><rect x="2.5" y="4" width="15" height="12" rx="2" /><line x1="11.5" y1="4" x2="11.5" y2="16" /></svg>
      </button>
      <GoToMenu />
    </div>
    <div bind:this={mainRow} class="flex min-h-0 flex-1" class:select-none={dragging}>
    <div
      class="min-w-0 overflow-y-auto"
      style={app.splitOpen ? `flex:0 0 ${splitFraction * 100}%` : "flex:1 1 0%"}
    >
    {#if app.loading}
      <p class="p-8 text-sm text-neutral-400 dark:text-neutral-500">Loading…</p>
    {:else if app.error}
      <div
        class="m-8 max-w-2xl rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      >
        <p class="font-medium">Something went wrong.</p>
        <p class="mt-1 text-xs">{app.error}</p>
      </div>
    {:else if app.view === "home"}
      <Welcome />
    {:else if app.view === "note"}
      <NoteView />
    {:else if app.view === "index"}
      <HubView focusLibrary />
    {:else if app.view === "mirror"}
      <MirrorView />
    {:else if app.view === "atlas"}
      <AtlasView />
    {:else if app.view === "feedback"}
      <HubView focusLibrary libraryKind="board" />
    {:else if app.view === "feedback-board"}
      <FeedbackBoardView />
    {:else if app.view === "activity"}
      <ActivityView />
    {:else if app.view === "ledger"}
      <LedgerView />
    {:else if app.view === "projects"}
      <ProjectsView />
    {:else if app.view === "project"}
      {#key app.selectedProjectId}<ProjectView />{/key}
    {:else if app.view === "planner"}
      <PlannerView />
    {:else if app.view === "hub"}
      <HubView />
    {:else if app.view === "passwords"}
      <PasswordsView />
    {:else if app.view === "blueprints"}
      <HubView focusLibrary libraryKind="blueprint" />
    {:else if app.view === "blueprint"}
      <BlueprintView />
    {:else}
      <ListView />
    {/if}
    </div>
    {#if app.splitOpen}
      <div
        class="w-1.5 shrink-0 cursor-col-resize bg-neutral-200/70 transition-colors hover:bg-blue-400/60 dark:bg-neutral-700/60"
        class:!bg-blue-400={dragging}
        role="separator"
        aria-orientation="vertical"
        tabindex="-1"
        onpointerdown={startDrag}
        onpointermove={onDrag}
        onpointerup={endDrag}
      ></div>
      <div class="min-w-0 flex-1 overflow-hidden border-neutral-200/70 dark:border-neutral-700/70">
        <SecondaryPane />
      </div>
    {/if}
    </div>
  </div>
</div>

{#if app.focusMode}
  <FocusMode />
{/if}

{#if app.paletteOpen}
  <CommandPalette />
{/if}

{#if app.formattingHelpOpen}
  <FormattingHelp />
{/if}

{#if app.helpOpen}
  <HelpModal />
{/if}

<ImageViewer />

{#if closeConfirmOpen}
  <CloseConfirm onKeep={() => (closeConfirmOpen = false)} onClose={closeWindowNow} />
{/if}

{#if app.addModalOpen}
  <AddEntityModal onClose={() => (app.addModalOpen = false)} />
{/if}

{#if app.detailTodo}
  {#key app.detailTodo.id}
    <Inspector todo={app.detailTodo} />
  {/key}
{/if}

{#if app.flash}
  <div
    class="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-neutral-900/85 px-4 py-2 text-xs text-white shadow-lg dark:bg-neutral-100/90 dark:text-neutral-900"
    in:fade={{ duration: 120 }}
    out:fade={{ duration: 200 }}
  >
    {app.flash}
  </div>
{/if}

{#if app.capturingCheckin}
  <div
    class="pointer-events-none fixed right-6 top-6 z-[60] flex items-center gap-2 rounded-full bg-red-600/90 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    in:fade={{ duration: 120 }}
    out:fade={{ duration: 200 }}
  >
    <span class="h-2 w-2 animate-pulse rounded-full bg-white"></span>
    📸 Capturing check-in…
  </div>
{/if}

<style>
  .tbtn { width: 32px; height: 32px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; color: #52525b; transition: background 0.15s, color 0.15s; }
  .tbtn:hover { background: rgba(0, 0, 0, 0.06); color: #18181b; }
  :global(.dark) .tbtn { color: #a1a1aa; }
  :global(.dark) .tbtn:hover { background: rgba(255, 255, 255, 0.08); color: #f4f4f5; }
  .crumb-ic { width: 24px; height: 24px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 7px; color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); }
</style>
