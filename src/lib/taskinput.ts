// Inline task metadata (Sprint 84): while typing a task, `#tag` adds a tag and
// `@project` files it under a project, e.g. "Fix the login redirect #auth @Mobile".
// Pure — no DOM, no store.

import type { Project } from "$lib/ipc";

export type ParsedTask = {
  text: string; // the title with the recognised tokens removed
  tags: string[];
  project: Project | null;
};

// Project names can have spaces; `@` tokens can't, so both sides compare as
// lowercase letters and digits only ("AMS Pipeline" ⇄ "@amspipeline").
export const normName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// The token to insert for a project: its name without spaces.
export const projectToken = (p: Project) => p.name.replace(/\s+/g, "");

// Best project for a typed `@query`: exact, then prefix, then contains;
// active projects win ties.
export function matchProjects(query: string, projects: Project[]): Project[] {
  const q = normName(query);
  const rank = (p: Project) => {
    const n = normName(p.name);
    const base = !q ? 2 : n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1;
    if (base < 0) return -1;
    return base * 3 + (p.status === "active" ? 0 : p.status === "paused" ? 1 : 2);
  };
  return projects
    .map((p) => [p, rank(p)] as const)
    .filter(([, r]) => r >= 0)
    .sort((a, b) => a[1] - b[1] || a[0].name.localeCompare(b[0].name))
    .map(([p]) => p);
}

// A `#tag` needs a letter, so ticket numbers like "#123" stay in the title.
const TAG_RE = /(^|\s)#([\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*)(?=\s|$)/gu;
const PROJECT_RE = /(^|\s)@([\p{L}\p{N}_-]+)(?=\s|$)/gu;

export function parseTaskInput(raw: string, projects: Project[]): ParsedTask {
  const tags: string[] = [];
  let project: Project | null = null;
  let text = raw.replace(TAG_RE, (_m, pre: string, name: string) => {
    if (!tags.some((t) => t.toLowerCase() === name.toLowerCase())) tags.push(name);
    return pre;
  });
  // An `@word` that matches no project (an email, a handle) stays in the title.
  text = text.replace(PROJECT_RE, (m, pre: string, q: string) => {
    const hit = matchProjects(q, projects)[0];
    if (!hit) return m;
    project = hit;
    return pre;
  });
  return { text: text.replace(/\s+/g, " ").trim(), tags, project };
}

// The `#…` / `@…` token being typed at the caret, if any.
export function tokenAtCaret(
  value: string,
  caret: number,
): { kind: "#" | "@"; query: string; start: number } | null {
  const m = /(^|\s)([#@])([\p{L}\p{N}_-]*)$/u.exec(value.slice(0, caret));
  if (!m) return null;
  return { kind: m[2] as "#" | "@", query: m[3], start: caret - m[3].length - 1 };
}
