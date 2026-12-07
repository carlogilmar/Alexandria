// Projects (Sprint 83): pure helpers shared by the Projects index and a
// project page — what belongs to a project, its weekly rhythm, its last
// activity. No DOM, no store import (the caller passes the data in).

import type { BlueprintSummary, FeedbackBoardSummary, NoteSummary, Project, TaskRow } from "$lib/ipc";
import { parseSqlUtc } from "$lib/tasktime";

// Same order as the backend palette (commands/projects.rs).
export const PROJECT_COLORS = [
  "#0d9488", "#0284c7", "#7c3aed", "#d97706", "#db2777",
  "#16a34a", "#e11d48", "#4f46e5", "#ca8a04", "#0891b2",
];

export const STATUS_LABEL: Record<Project["status"], string> = {
  active: "Active",
  paused: "Paused",
  done: "Done",
};

export type ProjectContent = {
  tasks: TaskRow[];
  notes: NoteSummary[];
  blueprints: BlueprintSummary[];
  boards: FeedbackBoardSummary[];
};

export function contentOf(
  projectId: number,
  links: Record<string, number>,
  data: { tasks: TaskRow[]; notes: NoteSummary[]; blueprints: BlueprintSummary[]; boards: FeedbackBoardSummary[] },
): ProjectContent {
  const has = (kind: string, id: number) => links[`${kind}:${id}`] === projectId;
  return {
    tasks: data.tasks.filter((t) => has("task", t.id)),
    notes: data.notes.filter((n) => !n.archived && has("note", n.id)),
    blueprints: data.blueprints.filter((b) => !b.archived && has("blueprint", b.id)),
    boards: data.boards.filter((b) => !b.archived && has("board", b.id)),
  };
}

const DAY = 86_400_000;

/** Monday 00:00 (local) of the week containing `d`. */
export function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

function listDay(t: TaskRow): Date | null {
  if (t.isBacklog || !t.listDate) return null;
  const d = new Date(t.listDate + "T00:00:00");
  return isNaN(d.getTime()) ? null : d;
}

/** Which week (0 = oldest … n-1 = this week) a date falls in, or -1. */
function weekIndex(d: Date | null, n: number, thisMonday: Date): number {
  if (!d) return -1;
  const back = Math.round((thisMonday.getTime() - mondayOf(d).getTime()) / (7 * DAY));
  return back >= 0 && back < n ? n - 1 - back : -1;
}

export type WeekCol = { done: number; open: number; stale: number; monday: Date };

/** The last `n` weeks: finished tasks by finish week, open tasks on their
 *  list's week (backlog ones on this week); `stale` = open for 2+ weeks. */
export function weeklyBricks(tasks: TaskRow[], n: number, now = new Date()): WeekCol[] {
  const thisMonday = mondayOf(now);
  const cols: WeekCol[] = Array.from({ length: n }, (_, i) => ({
    done: 0,
    open: 0,
    stale: 0,
    monday: new Date(thisMonday.getTime() - (n - 1 - i) * 7 * DAY),
  }));
  for (const t of tasks) {
    if (t.status === "done") {
      const i = weekIndex(parseSqlUtc(t.completedAt) ?? listDay(t), n, thisMonday);
      if (i >= 0) cols[i].done++;
    } else {
      const day = listDay(t) ?? now;
      const i = Math.max(0, weekIndex(day, n, thisMonday));
      if (now.getTime() - day.getTime() > 14 * DAY) cols[i].stale++;
      else cols[i].open++;
    }
  }
  return cols;
}

/** Latest activity across a project's content (ms), or null. */
export function lastActivity(c: ProjectContent): number | null {
  let best = 0;
  const see = (s: string | null | undefined) => {
    const d = parseSqlUtc(s);
    if (d && d.getTime() > best) best = d.getTime();
  };
  for (const t of c.tasks) {
    see(t.completedAt);
    see(t.createdAt);
  }
  for (const x of [...c.notes, ...c.blueprints, ...c.boards]) see(x.updatedAt);
  return best || null;
}

/** "today" · "yesterday" · "3 days ago" · "2 weeks ago" · "Mar 4" */
export function agoText(ms: number, now = Date.now()): string {
  const days = Math.floor((now - ms) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Days a task has been waiting (from its list's day, else its creation). */
export function waitingDays(t: TaskRow, now = Date.now()): number {
  const d = listDay(t) ?? parseSqlUtc(t.createdAt);
  return d ? Math.max(0, Math.floor((now - d.getTime()) / DAY)) : 0;
}

/** Short initials for a project tile: "AMS Pipeline" → "AP", "Weather" → "W". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
