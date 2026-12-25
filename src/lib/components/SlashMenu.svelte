<script lang="ts">
  // A Notion-style "/" command menu for the markdown textareas. Type `/` at
  // the start of a line or after a space → a popup opens AT THE CARET with
  // insert commands; keep typing to filter, ↑/↓ to move, Enter/Tab to insert,
  // Esc to dismiss. Shared by MarkdownEditor + ArticleEditor.
  //
  // The caret's pixel position in a <textarea> isn't exposed by the DOM, so we
  // use the standard "mirror div" technique: clone the textarea's text + styles
  // into a hidden div and measure a marker span at the caret offset.

  type Cmd = {
    id: string;
    label: string;
    icon: string;
    cat: string; // category header the item groups under
    hint?: string;
    keywords?: string;
    snippet?: string;
    caretOffset?: number; // caret position within the snippet (default: end)
    action?: "link" | "image" | "icon";
  };

  type Props = {
    textarea: HTMLTextAreaElement | undefined;
    // Replace the whole draft and place the caret. The editor owns `draft`.
    onEdit: (nextValue: string, caret: number) => void;
    onLink?: () => void;
    onImage?: () => void;
    onIcon?: () => void;
  };
  let { textarea, onEdit, onLink, onImage, onIcon }: Props = $props();

  const TABLE = "\n| Column | Column |\n| --- | --- |\n| Cell | Cell |\n";
  const MERMAID = "\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```\n";
  const CARDS =
    "\n```cards\n" +
    "heading: Key links\ndesc: Optional section header above the grid\n" +
    "---\n" +
    "title: My site\ndesc: Short description\nlink: https://example.com\ncolor: blue\nicon: 🔗\n" +
    "---\n" +
    "title: A blueprint\ndesc: Bold filled card\nlink: blueprint:1\ncolor: violet\nfilled: true\n" +
    "```\n";
  const FILES =
    "\n```files\n" +
    "M src/lib/foo.ts — extracted the `home-today` slice\n" +
    "A src/lib/bar.ts — **new** module\n" +
    "D src/lib/old.ts — removed\n" +
    "```\n";
  const STATS =
    "\n```stats\nheading: At a glance\nLines: +452 / −611\nFiles: 14\nMigrations: 1\nTests: 90 ✓\n```\n";
  const SPEC =
    "\n```spec\nheading: Migration plan\nRisk: **Low**\nMigration: `0027_drop_articles.sql`\nRollback: revert the migration\nTouches: notes · search · ipc\n```\n";
  const BAR_CHART =
    "\n```chart\ntype: bar\ntitle: Weekly commits\ncolor: blue\n" +
    "Mon: 5\nTue: 8\nWed: 3\nThu: 6\nFri: 9\n```\n";
  const DONUT_CHART =
    "\n```chart\ntype: donut\ntitle: Time split\n" +
    "Coding: 8\nMeetings: 3\nReview: 4\nOther: 2\n```\n";
  const MARQUEE = "\n```marquee blue normal\n🚀 Important — announce it here\n```\n";
  const PROGRESS =
    "\n```progress\nTasks: 4/10\nReading: 60%\nSavings goal: 45 green\n```\n";
  const TREEMAP =
    "\n```treemap blue\nFrontend: 42 - highlight\nBackend: 28\nDocs: 12\nTests: 18\nConfig: 5 - animated\n```\n";
  const LETTERING = "\n```lettering violet\nRemember the deadline\n```\n";
  const WORKFLOW =
    "\n```workflow\nOpen a `pull request`\nGet two approvals\nMerge to `main`\nDeploy\n```\n";
  const SECTION =
    "\n## > Section title\n\nHidden until you expand it. Everything down to the next same-level heading is inside.\n";
  const TERMINAL =
    "\n```terminal zsh — project\n$ sqlx migrate run\nApplied 0028_audit_log (2.14ms)\n$ cargo test --lib\ntest result: ok. 131 passed; 0 failed\n```\n";
  const TREE =
    "\n```tree Backend changes\nsrc/\n  commands/\n    rate_limit.rs - new pulse\n    sync.rs - edit\n  db/\n    audit.rs - new\n```\n";
  const FLOW =
    "\n```flow Request lifecycle\nRequest: ip, token\nRateLimiter: new\nHandler: sync()\nSQLite: sqlx\n```\n";
  const COMPARE =
    "\n```compare Batched read\nSELECT * FROM todos WHERE list_id = ?;\n---\nSELECT id, title FROM todos\nWHERE list_id IN (?, ?, ?) AND archived = 0;\n```\n";
  const LIST =
    "\n```list\nFirst idea — an optional description - violet\nSecond idea - teal\nThird idea\n```\n";
  // An empty ```diagram opens as "Start drawing" (Sprint 85).
  const DIAGRAM = "\n```diagram Diagram\n```\n";
  const BOARD = "\n{{board 1}}\n";
  const BLUEPRINT_REF = "\n{{blueprint 1}}\n";
  const NOTE_REF = "\nnote:1\n";
  const SLIDES =
    "\n```slides Kickoff\n# The big idea\nthe smaller line under it\n---\n# Three bets\nReliability · Speed · Insight\n---\nThank you\n```\n";
  const LINKS =
    "\n```links Related\n[Weather Pipeline Blueprint](blueprint:1)\n[Message Operations Decoupling](note:21)\n[Weather Pipeline 1st PR Testing Notes](note:24)\n```\n";
  const LINKCHIPS =
    "\n```linkchips See also\n[Weather Pipeline Blueprint](blueprint:1)\n[Message Operations Decoupling](note:21)\n```\n";
  // ```tracker (Sprint 84): one GitHub / Jira / Confluence link per line, an
  // optional label after it.
  const TRACKER =
    "\n```tracker Work in flight\nhttps://github.com/ORG/REPO/pull/1 What this PR does\nhttps://SITE.atlassian.net/browse/KEY-1 The ticket\nhttps://SITE.atlassian.net/wiki/spaces/SPACE/pages/1/Page+Title\n```\n";
  const STAGES =
    "\n```stages Product Roadmap\n# Discovery\n- User interviews *3: sessions to validate the problem\n- Market scan\n# Design\n- Wireframes\n- Prototype *2\n# Build\n- Frontend *4\n- Backend *3\n- Infra\n# Launch\n- Beta\n- GA *5: public release\n```\n";
  const TIMELINE =
    "\n```timeline Product Roadmap\n- 2024 Q1 | Discovery : user interviews & market scan - done\n- 2024 Q2 | Design : prototypes & validation - done\n- 2024 Q3 | Build : core engineering - current\n- 2024 Q4 | Launch : GA release - upcoming\n```\n";

  // Grouped by `cat` (the array order == menu order, so category headers appear
  // when the category changes).
  const COMMANDS: Cmd[] = [
    // — Basic —
    { id: "h1", label: "Heading 1", icon: "H₁", cat: "Basic", hint: "# ", keywords: "title heading", snippet: "# " },
    { id: "h2", label: "Heading 2", icon: "H₂", cat: "Basic", hint: "## ", keywords: "subheading", snippet: "## " },
    { id: "h3", label: "Heading 3", icon: "H₃", cat: "Basic", hint: "### ", snippet: "### " },
    { id: "quote", label: "Quote", icon: "❝", cat: "Basic", keywords: "blockquote", snippet: "> " },
    { id: "callout", label: "Callout", icon: "💡", cat: "Basic", keywords: "note tip warning admonition", snippet: "> [!NOTE]\n> " },
    { id: "section", label: "Toggle section", icon: "▸", cat: "Basic", keywords: "collapsible collapse fold toggle section details summary expand hide", snippet: SECTION },
    { id: "code", label: "Code block", icon: "‹›", cat: "Basic", keywords: "fence pre snippet", snippet: "```\n\n```\n", caretOffset: 4 },
    { id: "table", label: "Table", icon: "▦", cat: "Basic", keywords: "grid rows columns", snippet: TABLE },
    { id: "divider", label: "Divider", icon: "—", cat: "Basic", keywords: "hr rule separator", snippet: "\n---\n" },
    { id: "link", label: "Link", icon: "🔗", cat: "Basic", keywords: "url entity href", action: "link" },
    { id: "image", label: "Image", icon: "🖼", cat: "Basic", keywords: "picture photo", action: "image" },
    { id: "icon", label: "Icon", icon: "◈", cat: "Basic", keywords: "icon dev logo lucide devicon jira confluence docker database", action: "icon" },
    // — Lists & ideas —
    { id: "bullet", label: "Bulleted list", icon: "•", cat: "Lists & ideas", keywords: "list ul unordered", snippet: "- " },
    { id: "numbered", label: "Numbered list", icon: "1.", cat: "Lists & ideas", keywords: "list ol ordered", snippet: "1. " },
    { id: "todo", label: "Checklist", icon: "☑", cat: "Lists & ideas", keywords: "task todo checkbox", snippet: "- [ ] " },
    { id: "list", label: "List of ideas", icon: "☰", cat: "Lists & ideas", keywords: "list ideas rows colored items simple notes brainstorm", snippet: LIST },
    { id: "blueprintref", label: "Blueprint card", icon: "◇", cat: "Lists & ideas", keywords: "blueprint reference embed card preview diagram link", snippet: BLUEPRINT_REF },
    { id: "noteref", label: "Note card", icon: "▤", cat: "Lists & ideas", keywords: "note reference embed card preview link page", snippet: NOTE_REF },
    { id: "board", label: "Embed a board", icon: "▥", cat: "Lists & ideas", keywords: "board kanban feedback embed reference read-only columns cards", snippet: BOARD },
    { id: "links", label: "Reference list", icon: "🔗", cat: "Lists & ideas", keywords: "links references related entities notes blueprints boards list see also", snippet: LINKS },
    { id: "tracker", label: "Tracker (PRs, tickets, docs)", icon: "🧭", cat: "Lists & ideas", keywords: "tracker github pull request pr jira ticket confluence doc links work", snippet: TRACKER },
    { id: "linkchips", label: "Reference chips", icon: "🏷", cat: "Lists & ideas", keywords: "links references chips pills see also related compact inline", snippet: LINKCHIPS },
    { id: "workflow", label: "Workflow (steps)", icon: "⛓", cat: "Lists & ideas", keywords: "workflow steps chain process sequence pipeline", snippet: WORKFLOW },
    // — PR blocks —
    { id: "files", label: "Changed files", icon: "🗂", cat: "PR blocks", keywords: "files changed diff pr status added modified deleted", snippet: FILES },
    { id: "stats", label: "Stat cards", icon: "▦", cat: "PR blocks", keywords: "stats metrics numbers summary pr counts", snippet: STATS },
    { id: "spec", label: "Spec sheet", icon: "▤", cat: "PR blocks", keywords: "spec fields key value risk rollback metadata pr", snippet: SPEC },
    { id: "terminal", label: "Terminal", icon: "❯", cat: "PR blocks", keywords: "terminal console command shell output cargo test run animated", snippet: TERMINAL },
    { id: "tree", label: "File tree", icon: "🗂", cat: "PR blocks", keywords: "tree files directory structure folder pulse", snippet: TREE },
    { id: "flow", label: "Flow / pipeline", icon: "⇥", cat: "PR blocks", keywords: "flow pipeline sequence request trace steps diagram", snippet: FLOW },
    { id: "compare", label: "Before / after", icon: "⇄", cat: "PR blocks", keywords: "compare before after diff old new change crossfade", snippet: COMPARE },
    // — Charts & visuals —
    { id: "stages", label: "Stages tree", icon: "🫧", cat: "Charts & visuals", keywords: "stages tree strata milestones bubbles roadmap phases haeckel magnitude timeline plan", snippet: STAGES },
    { id: "slides", label: "Slides", icon: "▭", cat: "Charts & visuals", keywords: "slides deck presentation present slideshow centered big text pitch", snippet: SLIDES },
    { id: "timeline", label: "Timeline", icon: "🕰️", cat: "Charts & visuals", keywords: "timeline milestones roadmap phases dates schedule history progress chronology plan", snippet: TIMELINE },
    { id: "nodediagram", label: "Diagram (editable)", icon: "🗺", cat: "Charts & visuals", keywords: "diagram blueprint nodes cards boxes graph connect arrows flow canvas draw", snippet: DIAGRAM },
    { id: "diagram", label: "Mermaid diagram", icon: "📈", cat: "Charts & visuals", keywords: "mermaid flowchart graph", snippet: MERMAID },
    { id: "cards", label: "Cards", icon: "▤", cat: "Charts & visuals", keywords: "dashboard links tiles heading section", snippet: CARDS },
    { id: "bar-chart", label: "Bar chart", icon: "▊", cat: "Charts & visuals", keywords: "chart graph bar data viz", snippet: BAR_CHART },
    { id: "donut-chart", label: "Donut chart", icon: "◑", cat: "Charts & visuals", keywords: "chart pie donut data viz", snippet: DONUT_CHART },
    { id: "treemap", label: "Treemap", icon: "▧", cat: "Charts & visuals", keywords: "treemap tree map squares proportion size area", snippet: TREEMAP },
    { id: "progress", label: "Progress bars", icon: "▰", cat: "Charts & visuals", keywords: "progress bar percent goal tracker", snippet: PROGRESS },
    { id: "marquee", label: "Marquee banner", icon: "🎞", cat: "Charts & visuals", keywords: "marquee scroll banner ticker announcement", snippet: MARQUEE },
    { id: "lettering", label: "Lettering (big title)", icon: "🅰", cat: "Charts & visuals", keywords: "lettering title announcement banner display big centered", snippet: LETTERING },
  ];

  let open = $state(false);
  let query = $state("");
  let triggerStart = $state(0);
  let active = $state(0);
  let pos = $state({ top: 0, left: 0, above: false });

  let items = $derived.by<Cmd[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.includes(q) ||
        (c.keywords ?? "").includes(q),
    );
  });

  $effect(() => {
    if (active >= items.length) active = Math.max(0, items.length - 1);
  });

  function close() {
    open = false;
    query = "";
  }

  // Compute the caret's viewport coordinates via a mirror div.
  function caretXY(ta: HTMLTextAreaElement, index: number) {
    const s = getComputedStyle(ta);
    const div = document.createElement("div");
    const copy = [
      "boxSizing",
      "width",
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
      "borderTopWidth",
      "borderRightWidth",
      "borderBottomWidth",
      "borderLeftWidth",
      "fontFamily",
      "fontSize",
      "fontWeight",
      "fontStyle",
      "lineHeight",
      "letterSpacing",
      "textTransform",
    ] as const;
    for (const p of copy) div.style[p] = s[p];
    div.style.position = "absolute";
    div.style.visibility = "hidden";
    div.style.whiteSpace = "pre-wrap";
    div.style.wordWrap = "break-word";
    div.style.overflow = "hidden";
    div.style.width = `${ta.clientWidth}px`;
    div.textContent = ta.value.slice(0, index);
    const marker = document.createElement("span");
    marker.textContent = ta.value.slice(index) || ".";
    div.appendChild(marker);
    document.body.appendChild(div);
    const rect = ta.getBoundingClientRect();
    const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
    const top = rect.top + marker.offsetTop - ta.scrollTop + lh;
    const left = rect.left + marker.offsetLeft - ta.scrollLeft;
    document.body.removeChild(div);
    return { top, left };
  }

  function reposition() {
    if (!textarea) return;
    const { top, left } = caretXY(textarea, textarea.selectionStart ?? 0);
    const MENU_H = 320;
    const above = top + MENU_H > window.innerHeight;
    pos = {
      top: above ? top : top,
      left: Math.min(left, window.innerWidth - 280),
      above,
    };
  }

  // Detect (or dismiss) a `/` trigger based on the current caret. A trigger is
  // a `/` at start-of-text / after whitespace, followed by a space-free query.
  function detect() {
    const ta = textarea;
    if (!ta) return close();
    const val = ta.value;
    const caret = ta.selectionStart ?? 0;
    let i = caret - 1;
    while (i >= 0) {
      const ch = val[i];
      if (ch === "/") break;
      if (ch === " " || ch === "\n" || ch === "\t") return close();
      i--;
    }
    if (i < 0 || val[i] !== "/") return close();
    const prev = i === 0 ? "" : val[i - 1];
    if (prev && prev !== " " && prev !== "\n" && prev !== "\t") return close();
    triggerStart = i;
    query = val.slice(i + 1, caret);
    if (!open) active = 0;
    open = true;
    reposition();
  }

  function choose(cmd: Cmd) {
    const ta = textarea;
    if (!ta) return close();
    const val = ta.value;
    const caret = ta.selectionStart ?? 0;
    // Strip the "/query" that triggered the menu.
    const withoutTrigger = val.slice(0, triggerStart) + val.slice(caret);
    if (cmd.action) {
      // Remove the trigger, put the caret where it was, then run the picker.
      onEdit(withoutTrigger, triggerStart);
      close();
      queueMicrotask(() => {
        if (cmd.action === "link") onLink?.();
        else if (cmd.action === "image") onImage?.();
        else if (cmd.action === "icon") onIcon?.();
      });
      return;
    }
    const snippet = cmd.snippet ?? "";
    const next =
      withoutTrigger.slice(0, triggerStart) +
      snippet +
      withoutTrigger.slice(triggerStart);
    const caretAt = triggerStart + (cmd.caretOffset ?? snippet.length);
    onEdit(next, caretAt);
    close();
  }

  // ----- textarea event wiring -----
  function onInput() {
    detect();
  }
  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      active = items.length ? (active + 1) % items.length : 0;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      active = items.length ? (active - 1 + items.length) % items.length : 0;
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (items.length === 0) {
        close();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      choose(items[active] ?? items[0]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }
  function onKeyup(e: KeyboardEvent) {
    // Re-validate the trigger when the caret moves horizontally / by click.
    if (["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(e.key)) {
      return;
    }
    detect();
  }
  function onBlur() {
    // Delay so a click on a menu item registers first.
    setTimeout(close, 120);
  }

  $effect(() => {
    const ta = textarea;
    if (!ta) return;
    ta.addEventListener("input", onInput);
    ta.addEventListener("keydown", onKeydown, true); // capture: beat textarea handlers
    ta.addEventListener("keyup", onKeyup);
    ta.addEventListener("blur", onBlur);
    return () => {
      ta.removeEventListener("input", onInput);
      ta.removeEventListener("keydown", onKeydown, true);
      ta.removeEventListener("keyup", onKeyup);
      ta.removeEventListener("blur", onBlur);
    };
  });
</script>

{#if open && items.length > 0}
  <div
    class="slash-menu"
    style="left: {pos.left}px; {pos.above
      ? `bottom: ${window.innerHeight - pos.top}px`
      : `top: ${pos.top}px`}; {pos.above ? 'transform: translateY(-1.6em)' : ''}"
    role="listbox"
    tabindex="-1"
  >
    {#each items as cmd, i (cmd.id)}
      {#if i === 0 || items[i - 1].cat !== cmd.cat}
        <div class="slash-cat">{cmd.cat}</div>
      {/if}
      <button
        type="button"
        role="option"
        aria-selected={i === active}
        class="slash-item"
        class:slash-active={i === active}
        onmousedown={(e) => e.preventDefault()}
        onmouseenter={() => (active = i)}
        onclick={() => choose(cmd)}
      >
        <span class="slash-icon">{cmd.icon}</span>
        <span class="slash-label">{cmd.label}</span>
        {#if cmd.hint}<span class="slash-hint">{cmd.hint.trim()}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .slash-menu {
    position: fixed;
    z-index: 60;
    width: 260px;
    max-height: 320px;
    overflow-y: auto;
    padding: 0.25rem;
    border-radius: 0.6rem;
    border: 1px solid rgba(0, 0, 0, 0.1);
    background: rgba(255, 255, 255, 0.98);
    box-shadow:
      0 10px 30px rgba(0, 0, 0, 0.18),
      0 0 0 1px rgba(0, 0, 0, 0.04);
    backdrop-filter: blur(8px);
  }
  :global(html.dark) .slash-menu {
    border-color: rgba(255, 255, 255, 0.12);
    background: rgba(28, 28, 32, 0.98);
    box-shadow:
      0 10px 30px rgba(0, 0, 0, 0.5),
      0 0 0 1px rgba(255, 255, 255, 0.06);
  }
  .slash-cat {
    padding: 0.4rem 0.55rem 0.2rem;
    font-size: 0.62rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: rgba(0, 0, 0, 0.4);
  }
  :global(html.dark) .slash-cat {
    color: rgba(255, 255, 255, 0.4);
  }
  .slash-item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: 100%;
    padding: 0.4rem 0.55rem;
    border: 0;
    border-radius: 0.4rem;
    background: transparent;
    text-align: left;
    cursor: pointer;
    color: rgb(38, 38, 38);
  }
  :global(html.dark) .slash-item {
    color: rgb(229, 229, 229);
  }
  .slash-active {
    background: rgba(37, 99, 235, 0.12);
  }
  :global(html.dark) .slash-active {
    background: rgba(96, 165, 250, 0.2);
  }
  .slash-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    flex-shrink: 0;
    font-size: 0.85rem;
    border-radius: 0.35rem;
    background: rgba(0, 0, 0, 0.05);
  }
  :global(html.dark) .slash-icon {
    background: rgba(255, 255, 255, 0.08);
  }
  .slash-label {
    flex: 1;
    font-size: 0.85rem;
  }
  .slash-hint {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.7rem;
    opacity: 0.5;
  }
</style>
