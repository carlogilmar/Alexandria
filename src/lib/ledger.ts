// The Ledger (Sprint 81): pure data shaping for LedgerView. No DOM.
// Every task becomes a day index counted from `base` (the Monday of the first
// week shown), so weeks are simply floor(day / 7).
import type { LedgerData } from "$lib/ipc";
import { fmtWork, parseSqlUtc, tagColor } from "$lib/tasktime";

export type LedgerTag = { id: number; name: string; color: string };
export type LTask = {
  id: number;
  title: string;
  /** Day the task was added (or its list's day, if earlier). */
  start: number;
  /** Day it was finished; null while open. */
  done: number | null;
  /** Days from start to done (0 = same day); for open tasks, days waiting. */
  dur: number;
  /** Week it sits on: the finish week, or the list's week while open. */
  week: number;
  wip: boolean;
  notes: boolean;
  time: string;
  tags: LedgerTag[];
};
export type LedgerModel = {
  base: Date;
  today: number;
  weeks: number;
  first: number;
  done: LTask[];
  open: LTask[];
};

const DAY = 86_400_000;
const MIN_WEEKS = 12;

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayOf = (d: Date) => {
  const m = midnight(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
};
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export function dayIndex(base: Date, d: Date): number {
  return Math.round((midnight(d).getTime() - base.getTime()) / DAY);
}
export function dateOf(base: Date, day: number): Date {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + day);
  return d;
}
export function isoOf(base: Date, day: number): string {
  const d = dateOf(base, day);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function isoWeek(d: Date): number {
  const t = midnight(d);
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
  const jan4 = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round(((t.getTime() - jan4.getTime()) / DAY - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}

export function buildModel(data: LedgerData, now = new Date()): LedgerModel {
  const tagsOf = new Map<number, LedgerTag[]>();
  for (const t of data.tags) {
    const list = tagsOf.get(t.todoId) ?? [];
    list.push({ id: t.id, name: t.name, color: tagColor({ id: t.id, color: t.color }) });
    tagsOf.set(t.todoId, list);
  }

  // first pass: real dates, to find where the chart starts
  type Raw = { t: (typeof data.tasks)[number]; start: Date; done: Date | null; list: Date | null };
  const raws: Raw[] = [];
  let earliest = midnight(now);
  for (const t of data.tasks) {
    const created = parseSqlUtc(t.createdAt) ?? now;
    const list = t.listDate ? fromIso(t.listDate) : null;
    const start = list && list < midnight(created) ? list : midnight(created);
    const done = t.status === "done" ? parseSqlUtc(t.completedAt) : null;
    if (t.status === "done" && !done) continue; // no finish date: can't place it
    if (t.status !== "done" && !list) continue; // open backlog work isn't scheduled
    raws.push({ t, start, done, list });
    if (start < earliest) earliest = start;
  }
  const minStart = mondayOf(now);
  minStart.setDate(minStart.getDate() - 7 * (MIN_WEEKS - 1));
  const base = mondayOf(earliest < minStart ? earliest : minStart);
  const today = dayIndex(base, now);

  const done: LTask[] = [];
  const open: LTask[] = [];
  let first = today;
  for (const { t, start, done: d, list } of raws) {
    const s = dayIndex(base, start);
    first = Math.min(first, s);
    const common = {
      id: t.id,
      title: t.text,
      start: s,
      wip: t.status === "wip",
      notes: t.hasNotes,
      time: fmtWork(t.workSeconds),
      tags: tagsOf.get(t.id) ?? [],
    };
    if (d) {
      const di = dayIndex(base, d);
      done.push({ ...common, done: di, dur: Math.max(0, di - s), week: Math.floor(di / 7) });
    } else {
      const li = dayIndex(base, list!);
      open.push({ ...common, done: null, dur: Math.max(0, today - s), week: Math.floor(Math.min(li, today) / 7) });
    }
  }
  done.sort((a, b) => a.done! - b.done! || a.id - b.id);
  return { base, today, weeks: Math.floor(today / 7) + 1, first, done, open };
}

// ---------- threads: names you keep repeating in titles ----------

// Generic words that repeat in any task list without naming a project.
const STOP = new Set(
  `the and for with from into onto over under about after before this that these those your our their its
  not all are can should what how why when where who via per out off more less part one two new old
  pr prs review reviews reviewing fix fixes fixed add added update updates updated check checks test tests
  testing tested meeting meetings sync continue finish finished read create created deploy deployed merge
  merged doc docs documentation ticket tickets comment comments local dev implement implementation send
  address next study self customer work working task tasks plan planning prepare prep write draft notes
  note call email follow setup set run make use using get see open close prod production staging support
  issue issues bug bugs feature features pass first second last week day today tomorrow ask move team
  rebase start started done list lists clean cleanup review try look check investigate verify`.split(/\s+/),
);

export function threadRegex(name: string): RegExp {
  return new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
}

/** Names repeated across at least `min` titles, most frequent first. */
export function suggestThreads(titles: string[], min = 3): { name: string; count: number }[] {
  const prefixes = new Set<string>();
  for (const t of titles) for (const m of t.matchAll(/\b([A-Za-z]+)-\d+/g)) prefixes.add(m[1].toLowerCase());
  const count = new Map<string, number>();
  const casing = new Map<string, Map<string, number>>();
  for (const t of titles) {
    const seen = new Set<string>();
    for (const m of t.matchAll(/[A-Za-z][A-Za-z0-9]{2,}/g)) {
      const word = m[0];
      const key = word.toLowerCase();
      if (STOP.has(key) || prefixes.has(key) || seen.has(key)) continue;
      seen.add(key);
      count.set(key, (count.get(key) ?? 0) + 1);
      const c = casing.get(key) ?? new Map<string, number>();
      c.set(word, (c.get(word) ?? 0) + 1);
      casing.set(key, c);
    }
  }
  return [...count.entries()]
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1])
    .map(([key, n]) => {
      // show the spelling you use most ("Swivel", "AMS")
      const best = [...casing.get(key)!.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return { name: best, count: n };
    });
}
