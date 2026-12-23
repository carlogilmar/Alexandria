// Named card colors → hue. Stored as the name string on the card (null = none).
export const CARD_COLORS: { name: string; hue: number }[] = [
  { name: "red", hue: 0 },
  { name: "orange", hue: 28 },
  { name: "amber", hue: 45 },
  { name: "green", hue: 145 },
  { name: "teal", hue: 175 },
  { name: "blue", hue: 215 },
  { name: "violet", hue: 265 },
  { name: "pink", hue: 330 },
  { name: "gray", hue: 220 },
];

export function cardHue(name: string | null): number | null {
  if (!name) return null;
  const found = CARD_COLORS.find((c) => c.name === name);
  if (!found) return null;
  return name === "gray" ? -1 : found.hue; // -1 sentinel: desaturated
}

// CSS color for the card's accent stripe given a stored color name.
export function cardAccent(name: string | null): string | null {
  if (!name) return null;
  if (name.startsWith("dark-")) return darkAccent(name);
  if (name === "gray") return "hsl(220 8% 60%)";
  const h = cardHue(name);
  return h === null ? null : `hsl(${h} 70% 52%)`;
}

// ---- Dark card fills (Sprint 86, Blueprint cards / shapes / icons) ----
// A deep fill with white text, stored as "dark-<name>" in the same `color`
// column. `hue: null` = neutral ink. The accent (left bar, handles, edges)
// stays bright so it reads on the dark fill.
export const DARK_CARD_COLORS: { name: string; label: string; hue: number | null }[] = [
  { name: "dark-ink", label: "Ink", hue: null },
  { name: "dark-slate", label: "Slate", hue: 215 },
  { name: "dark-blue", label: "Navy", hue: 222 },
  { name: "dark-teal", label: "Deep teal", hue: 178 },
  { name: "dark-green", label: "Forest", hue: 148 },
  { name: "dark-violet", label: "Plum", hue: 268 },
  { name: "dark-red", label: "Wine", hue: 350 },
  { name: "dark-amber", label: "Bronze", hue: 32 },
];

export function isDarkCard(name: string | null | undefined): boolean {
  return !!name && name.startsWith("dark-");
}

/** Background of a dark card (`appDark` = the app's dark mode, a shade deeper). */
export function darkCardFill(name: string | null | undefined, appDark = false): string | null {
  const c = DARK_CARD_COLORS.find((d) => d.name === name);
  if (!c) return null;
  if (c.hue === null) return appDark ? "hsl(220 8% 10%)" : "hsl(220 8% 14%)";
  if (c.name === "dark-slate") return appDark ? "hsl(215 22% 14%)" : "hsl(215 25% 20%)";
  return appDark ? `hsl(${c.hue} 42% 15%)` : `hsl(${c.hue} 48% 21%)`;
}

function darkAccent(name: string): string | null {
  const c = DARK_CARD_COLORS.find((d) => d.name === name);
  if (!c) return null;
  if (c.hue === null) return "hsl(220 8% 68%)";
  if (c.name === "dark-slate") return "hsl(215 30% 66%)";
  return `hsl(${c.hue} 80% 64%)`;
}
