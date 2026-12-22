// Sprint 86: the new Blueprint elements — shape geometry, linked-item kinds and
// icon rendering. Pure helpers shared by the node components, the Add menu and
// the editor. (A shape / icon / linked item is a `card` row with an extra
// column; see migration 0039.)
import type { BlueprintRefKind, BlueprintShape } from "$lib/ipc";
import { STORY_ICON_MAP, STORY_ICONS, iconInlineSvg } from "$lib/storyIcons";

export const SHAPES: {
  id: BlueprintShape;
  name: string;
  /** Default node size on the canvas. */
  w: number;
  h: number;
  /** 34×26 preview for the Add menu. */
  mini: string;
}[] = [
  {
    id: "decision",
    name: "Decision",
    w: 160,
    h: 108,
    mini: '<svg viewBox="0 0 34 26" aria-hidden="true"><path d="M17 2 32 13 17 24 2 13z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    id: "database",
    name: "Database",
    w: 140,
    h: 110,
    mini: '<svg viewBox="0 0 34 26" aria-hidden="true"><ellipse cx="17" cy="5" rx="10" ry="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 5v15c0 1.7 4.5 3 10 3s10-1.3 10-3V5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    id: "queue",
    name: "Queue",
    w: 180,
    h: 66,
    mini: '<svg viewBox="0 0 34 26" aria-hidden="true"><path d="M6 6h20a3 7 0 010 14H6a3 7 0 010-14z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M26 6a3 7 0 000 14M21 6a3 7 0 000 14" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".6"/></svg>',
  },
];

export function shapeDef(id: string | null | undefined) {
  return SHAPES.find((s) => s.id === id) ?? SHAPES[0];
}

/** SVG geometry for a shape drawn at w×h (1px inset for the stroke). `body` is
 *  the filled outline; `line` extra unfilled strokes; `pad` keeps the name
 *  inside the visible face. */
export function shapeGeometry(
  shape: BlueprintShape,
  w: number,
  h: number,
): { body: string; line: string; top?: string; pad: string } {
  const i = 1.5;
  if (shape === "database") {
    const ry = Math.max(6, Math.min(16, h * 0.14));
    const rx = w / 2 - i;
    return {
      body: `M${i} ${ry + i} A${rx} ${ry} 0 0 0 ${w - i} ${ry + i} V${h - ry - i} A${rx} ${ry} 0 0 1 ${i} ${h - ry - i} Z`,
      top: `M${i} ${ry + i} A${rx} ${ry} 0 0 1 ${w - i} ${ry + i} A${rx} ${ry} 0 0 1 ${i} ${ry + i} Z`,
      line: "",
      pad: `${ry * 2 + 4}px 12px 8px`,
    };
  }
  if (shape === "queue") {
    const rx = Math.max(6, Math.min(14, w * 0.08));
    const ry = h / 2 - i;
    return {
      body: `M${rx + i} ${i} H${w - rx - i} A${rx} ${ry} 0 0 1 ${w - rx - i} ${h - i} H${rx + i} A${rx} ${ry} 0 0 1 ${rx + i} ${i} Z`,
      line: `M${w - rx - i} ${i} A${rx} ${ry} 0 0 0 ${w - rx - i} ${h - i}`,
      pad: `4px ${rx * 2 + 10}px 4px ${rx + 10}px`,
    };
  }
  // decision: a diamond. The name sits in the middle half.
  return {
    body: `M${w / 2} ${i} L${w - i} ${h / 2} L${w / 2} ${h - i} L${i} ${h / 2} Z`,
    line: "",
    pad: `${h * 0.2}px ${w * 0.2}px`,
  };
}

// ---- linked items ----
export const REF_KINDS: Record<BlueprintRefKind, { label: string; color: string; icon: string }> = {
  note: {
    label: "Note",
    color: "#2563eb",
    icon: '<path d="M6 3h7l5 5v12a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M13 3v5h5M8 13h8M8 17h5"/>',
  },
  board: {
    label: "Board",
    color: "#0d9488",
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  },
  blueprint: {
    label: "Blueprint",
    color: "#7c3aed",
    icon: '<rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M10 7h4a2 2 0 012 2v5"/>',
  },
  task: {
    label: "Task",
    color: "#16a34a",
    icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 5-6"/>',
  },
};

export function refKindSvg(kind: BlueprintRefKind): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${REF_KINDS[kind].icon}</svg>`;
}

// ---- icon nodes ----
/** Concept line icons offered in the icon picker (brand logos are left out). */
export const CONCEPT_ICONS = STORY_ICONS.filter((i) => i.kind === "concept");

/** How an icon node's stored value renders: a concept SVG (`c:<key>`), or the
 *  text itself (an emoji). Empty = not picked yet. */
export function iconContent(icon: string | null): { svg: string } | { text: string } | null {
  if (!icon) return null;
  if (icon.startsWith("c:")) {
    const found = STORY_ICON_MAP.get(icon.slice(2));
    return found ? { svg: iconInlineSvg(found) } : null;
  }
  return { text: icon };
}

/** The first emoji in a string (with skin tones / ZWJ sequences), or null. */
export function firstEmoji(s: string): string | null {
  const m = s.match(
    /\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?)*|[\u{1F1E6}-\u{1F1FF}]{2}/u,
  );
  return m ? m[0] : null;
}

// ---- checklists ----
/** Done / total of the `- [ ]` / `- [x]` items in a card description. */
export function checklistProgress(md: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  let inFence = false;
  for (const line of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^\s*(?:[-*+]|\d+[.)])\s+\[( |x|X)\](?=\s)/.exec(line);
    if (!m) continue;
    total++;
    if (m[1] !== " ") done++;
  }
  return { done, total };
}

export const CHECKLIST_SEED = "- [ ] First task\n- [ ] Second task\n- [ ] Third task";
