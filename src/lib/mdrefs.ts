// Work references in markdown (Sprint 84): GitHub pull requests / issues /
// commits, Jira tickets and Confluence pages, recognised from their plain
// URLs. Nothing is fetched (the app stays offline) — everything shown comes
// from the link itself.
//
//  - A link inside a sentence  → a compact CHIP   (`addRefLinks`)
//  - A link alone on its line  → a CARD           (`addRefLinks`; `[title](url)`
//                                                   gives it a title)
//  - ```tracker [title]        → a LIST of links  (`renderTracker` in markdownit.ts)

import type MarkdownIt from "markdown-it";
type Token = ReturnType<MarkdownIt["parse"]>[number];

export type RefKind = "pr" | "issue" | "commit" | "jira" | "doc";

export type Ref = {
  kind: RefKind;
  url: string;
  /** Chip text, e.g. "amspipeline" / "THRT-535" / "AMS Pipeline Runbook". */
  chip: string;
  /** Small trailing chip text, e.g. "#412" / "· ENG". */
  chipSub: string;
  /** Card's small line, e.g. "GitHub · org/repo". */
  meta: string;
  /** Card / tracker title when the author gave none, e.g. "Pull request #412". */
  title: string;
  /** Tracker key column, e.g. "amspipeline #412" / "THRT-535" / "ENG". */
  key: string;
};

const GH = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/(pull|issues|commit)\/([0-9a-f]+|\d+)(?:[/?#].*)?$/i;
const JIRA = /^https?:\/\/[^/\s]+\/browse\/([A-Z][A-Z0-9_]*-\d+)(?:[/?#].*)?$/i;
const CONFLUENCE = /^https?:\/\/[^/\s]+\/wiki\/spaces\/([^/?#\s]+)\/pages\/(\d+)(?:\/([^/?#\s]+))?(?:[/?#].*)?$/i;

function slugTitle(slug: string | undefined): string {
  if (!slug) return "";
  let s = slug.replace(/\+/g, " ");
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep the raw slug */
  }
  return s.trim();
}

/** Recognise a GitHub / Jira / Confluence URL, or null for anything else. */
export function parseRefUrl(url: string): Ref | null {
  const u = url.trim();
  let m = GH.exec(u);
  if (m) {
    const [, owner, repo, what, id] = m;
    if (what.toLowerCase() === "commit") {
      if (!/^[0-9a-f]{7,40}$/i.test(id)) return null;
      const sha = id.slice(0, 7);
      return { kind: "commit", url: u, chip: repo, chipSub: sha, meta: `GitHub · ${owner}/${repo}`, title: `Commit ${sha}`, key: `${repo} ${sha}` };
    }
    if (!/^\d+$/.test(id)) return null;
    const pr = what.toLowerCase() === "pull";
    return {
      kind: pr ? "pr" : "issue",
      url: u,
      chip: repo,
      chipSub: `#${id}`,
      meta: `GitHub · ${owner}/${repo}`,
      title: `${pr ? "Pull request" : "Issue"} #${id}`,
      key: `${repo} #${id}`,
    };
  }
  m = JIRA.exec(u);
  if (m) {
    const key = m[1].toUpperCase();
    return { kind: "jira", url: u, chip: key, chipSub: "", meta: `Jira · ${key.split("-")[0]}`, title: key, key };
  }
  m = CONFLUENCE.exec(u);
  if (m) {
    const space = slugTitle(m[1]);
    const title = slugTitle(m[3]) || "Confluence page";
    return { kind: "doc", url: u, chip: title, chipSub: `· ${space}`, meta: `Confluence · ${space}`, title, key: space };
  }
  return null;
}

const PATH_PR =
  '<circle cx="4" cy="3.5" r="1.6"/><circle cx="4" cy="12.5" r="1.6"/><circle cx="12" cy="12.5" r="1.6"/><path d="M4 5.1v5.8M12 10.9V7a2.5 2.5 0 0 0-2.5-2.5H7.5M9 3l-1.5 1.5L9 6"/>';
const PATH_ISSUE = '<circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/>';
const PATH_COMMIT = '<circle cx="8" cy="8" r="2.6"/><path d="M1.5 8h3.9M10.6 8h3.9"/>';
const PATH_JIRA = '<path d="M2.5 5.5V3.5h11v2a2 2 0 0 0 0 5v2h-11v-2a2 2 0 0 0 0-5z"/><path d="M9.5 4v8" stroke-dasharray="1.5 1.5"/>';
const PATH_DOC = '<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3M6 8h4.5M6 10.5h4.5"/>';
const PATH_LINK = '<path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1"/>';
const PATHS: Record<RefKind | "link", string> = {
  pr: PATH_PR,
  issue: PATH_ISSUE,
  commit: PATH_COMMIT,
  jira: PATH_JIRA,
  doc: PATH_DOC,
  link: PATH_LINK,
};

export function refIcon(kind: RefKind | "link"): string {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[kind]}</svg>`;
}

type Esc = (s: string) => string;

export function refChipHtml(r: Ref, esc: Esc): string {
  return (
    `<a class="md-ref md-ref-chip md-ref-${r.kind}" href="${esc(r.url)}" title="${esc(r.url)}">` +
    refIcon(r.kind) +
    `<span class="md-ref-chip-txt">${esc(r.chip)}</span>` +
    (r.chipSub ? `<span class="md-ref-chip-sub">${esc(r.chipSub)}</span>` : "") +
    `</a>`
  );
}

export function refCardHtml(r: Ref, title: string, esc: Esc): string {
  // Without an author title the card shows what the link says; with one, the
  // title is the big line and the number / key moves to the small line.
  let meta = r.meta;
  if (title) {
    if (r.kind === "jira") meta = `Jira · ${r.key}`;
    else if (r.chipSub && r.kind !== "doc") meta = `${r.meta} · ${r.chipSub}`;
  }
  const mono = !title && r.kind === "jira";
  return (
    `<a class="md-ref md-ref-card md-ref-${r.kind}" href="${esc(r.url)}" title="${esc(r.url)}">` +
    `<span class="md-ref-ic">${refIcon(r.kind)}</span>` +
    `<span class="md-ref-body">` +
    `<span class="md-ref-meta">${esc(meta)}</span>` +
    `<span class="md-ref-title${mono ? " mono" : ""}">${esc(title || r.title)}</span>` +
    `</span>` +
    `<span class="md-ref-go">Open ↗</span>` +
    `</a>`
  );
}

// ---- the markdown-it rule ----

function isLinkOpen(t: Token | undefined): boolean {
  return !!t && t.type === "link_open";
}

/** Split an inline token's children into lines (soft/hard breaks). */
function splitLines(children: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const c of children) {
    if (c.type === "softbreak" || c.type === "hardbreak") lines.push([]);
    else if (!(c.type === "text" && c.content.trim() === "")) lines[lines.length - 1].push(c);
  }
  return lines.filter((l) => l.length > 0);
}

/** A line that is exactly one recognised link → { ref, title }. */
function lineAsRef(line: Token[]): { ref: Ref; title: string } | null {
  if (line.length < 2 || !isLinkOpen(line[0]) || line[line.length - 1].type !== "link_close") return null;
  // only text between the open/close (no nested emphasis etc.)
  const inner = line.slice(1, -1);
  if (inner.some((t) => t.type !== "text" && t.type !== "code_inline")) return null;
  const href = line[0].attrGet("href") ?? "";
  const ref = parseRefUrl(href);
  if (!ref) return null;
  const text = inner.map((t) => t.content).join("").trim();
  const auto = line[0].markup === "linkify" || line[0].markup === "autolink";
  const title = auto || text === href || text === ref.url ? "" : text;
  return { ref, title };
}

/**
 * Chips and cards. A top-level paragraph whose every line is one recognised
 * link becomes a stack of cards; anywhere else, a bare (linkified / <autolink>)
 * recognised link becomes a chip. `[text](url)` links inside a sentence keep
 * the author's text and stay ordinary links.
 */
export function addRefLinks(
  md: MarkdownIt,
  withRange: (html: string, map: [number, number] | null) => string,
): void {
  const esc = (s: string) => md.utils.escapeHtml(s);
  md.core.ruler.push("ref_links", (state) => {
    const tokens = state.tokens;
    // 1) cards: a top-level paragraph made only of link lines
    for (let i = 0; i + 2 < tokens.length; i++) {
      const open = tokens[i];
      if (open.type !== "paragraph_open" || open.level !== 0 || open.hidden) continue;
      const inline = tokens[i + 1];
      if (inline.type !== "inline" || tokens[i + 2].type !== "paragraph_close") continue;
      const lines = splitLines(inline.children ?? []);
      if (lines.length === 0) continue;
      const refs = lines.map(lineAsRef);
      if (refs.some((r) => r === null)) continue;
      const html =
        `<div class="md-ref-cards">` +
        refs.map((r) => refCardHtml(r!.ref, r!.title, esc)).join("") +
        `</div>\n`;
      const t = new state.Token("html_block", "", 0);
      t.content = withRange(html, open.map as [number, number] | null);
      t.block = true;
      t.map = open.map;
      tokens.splice(i, 3, t);
    }
    // 2) chips: bare links anywhere else
    for (const tok of tokens) {
      if (tok.type !== "inline" || !tok.children) continue;
      const ch = tok.children;
      for (let j = 0; j < ch.length; j++) {
        const lo = ch[j];
        if (lo.type !== "link_open" || (lo.markup !== "linkify" && lo.markup !== "autolink")) continue;
        let k = j + 1;
        while (k < ch.length && ch[k].type !== "link_close") k++;
        if (k >= ch.length) continue;
        const ref = parseRefUrl(lo.attrGet("href") ?? "");
        if (!ref) continue;
        const t = new state.Token("html_inline", "", 0);
        t.content = refChipHtml(ref, esc);
        ch.splice(j, k - j + 1, t);
      }
    }
  });
}
