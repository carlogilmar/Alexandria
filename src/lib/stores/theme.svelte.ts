// Sprint 84: Dark mode is Off · On · Scheduled. While dark, the whole app is
// black (plain black sidebar, neutral blue accent) and the themes are set
// aside; otherwise the selected theme over a light app. Scheduled = dark from
// `darkFrom` to `darkTo` (local "HH:MM", may wrap past midnight), re-checked
// every minute. (Replaced the light/dark/system cycle.)
export type DarkSetting = "off" | "on" | "scheduled";
const DARK_KEY = "darkMode";
const DARK_FROM_KEY = "darkFrom";
const DARK_TO_KEY = "darkTo";
const DARK_PAUSE_KEY = "darkPausedUntil";

/** The next moment (ms) the clock reads `hm` ("HH:MM"), after `now`. */
function nextAt(hm: string, now = new Date()): number {
  const [h, m] = hm.split(":").map(Number);
  const d = new Date(now);
  d.setHours(h || 0, m || 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Is `now` inside the from→to window ("HH:MM"; wraps past midnight)? */
export function inDarkWindow(from: string, to: string, now = new Date()): boolean {
  const mins = (s: string) => {
    const [h, m] = s.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const f = mins(from), t = mins(to), n = now.getHours() * 60 + now.getMinutes();
  if (f === t) return false;
  return f < t ? n >= f && n < t : n >= f || n < t;
}
const TINT_KEY = "sidebarTint";
const BRAND_KEY = "brandLabel";
const CHECKINS_KEY = "checkinsEnabled"; // Sprint 42 — camera check-ins opt-in

// Default sidebar app-brand label (Sprint 31). Editable + persisted.
export const DEFAULT_BRAND = "Alert Media Engineering Toolbox";

// Selectable themes ("tints"), used while Dark mode is OFF. `hue` null =
// neutral grey. `dark: true` = a dark SIDEBAR surface (light text) over the
// light app. Order = order in the Go to menu.
export type Tint = {
  name: string;
  label: string;
  hue: number | null;
  dark?: boolean;
  // Opaque surface under an fx animation.
  base?: string;
  // Canvas particle surfaces (Sprint 65): a hand-rolled <canvas> animation
  // (SidebarFx.svelte) renders over `base` instead of the CSS aurora blobs.
  // Always dark surfaces (light text), light-mode only — like aurora.
  fx?: "fireworks" | "meteor" | "bauhaus" | "bauhaus-night" | "ripple";
  // Primary-action accent (buttons/CTAs follow the selected theme). For plain
  // hue tints it's derived from `hue`; animated/fx/ink tints set it explicitly.
  accent?: string;
  // Sprint 84: multi-colour themes add a PROGRESS colour (done, bricks, the
  // Hub button's gradient end) and a HIGHLIGHT colour. Without them both fall
  // back to the old look (see applyTint), so older themes are unchanged.
  accent2?: string;
  accent3?: string;
};

// The accent color a tint contributes to primary buttons (see `--accent`).
export function tintAccent(tint: Tint | undefined): string {
  if (!tint) return "#2563eb";
  if (tint.accent) return tint.accent;
  if (tint.hue != null) return `hsl(${tint.hue} 65% 48%)`;
  return "#2563eb"; // ink / neutral default
}

// Sprint 84 cut the list to the author's four (Ink default). Removed: Rose,
// Forest, Wine, the CSS aurora tints (Ember, Cosmos, Daybreak) and the Glitter,
// Constellation and Rain canvas tints. A stored removed tint falls back to Ink.
export const SIDEBAR_TINTS: Tint[] = [
  // Ink is the default (solid black surface, light text).
  { name: "ink", label: "Ink", hue: null, dark: true, accent: "#2563eb" },
  // A light blue wash.
  { name: "blue", label: "Blue", hue: 217 },
  // Canvas animations on a dark surface (SidebarFx.svelte); Focus mode uses
  // the same animation as its backdrop.
  {
    name: "fireworks",
    label: "Fireworks",
    hue: null,
    dark: true,
    base: "hsl(228 55% 7%)",
    fx: "fireworks",
    accent: "#f43f5e",
  },
  {
    name: "meteor",
    label: "Meteor shower",
    hue: null,
    dark: true,
    base: "hsl(222 50% 8%)",
    fx: "meteor",
    accent: "#3b82f6",
  },
  // Sprint 84: three-colour themes (actions · progress · highlights).
  // Bauhaus is a LIGHT surface (dark text); Ripple is "Ember" on near-black.
  {
    name: "bauhaus",
    label: "Bauhaus",
    hue: null,
    base: "#f3eee4",
    fx: "bauhaus",
    accent: "#e63946",
    accent2: "#1d4ed8",
    accent3: "#e9a426",
  },
  // The same shapes on a dark base (the look Focus mode uses for Bauhaus).
  {
    name: "bauhaus-night",
    label: "Bauhaus night",
    hue: null,
    dark: true,
    base: "#15171c",
    fx: "bauhaus-night",
    accent: "#e63946",
    accent2: "#3b82f6",
    accent3: "#e9a426",
  },
  {
    name: "ripple",
    label: "Ripple",
    hue: null,
    dark: true,
    base: "#111418",
    fx: "ripple",
    accent: "#f97316",
    accent2: "#0ea5e9",
    accent3: "#f43f5e",
  },
];

function findTint(name: string): Tint | undefined {
  return SIDEBAR_TINTS.find((t) => t.name === name);
}

function readStoredTint(): string {
  if (typeof localStorage === "undefined") return "ink";
  const v = localStorage.getItem(TINT_KEY);
  return v && SIDEBAR_TINTS.some((t) => t.name === v) ? v : "ink";
}

function readStoredDark(): DarkSetting {
  if (typeof localStorage === "undefined") return "off";
  const v = localStorage.getItem(DARK_KEY);
  if (v === "off" || v === "on" || v === "scheduled") return v;
  if (v === "1") return "on";
  if (v === "0") return "off";
  return localStorage.getItem("theme") === "dark" ? "on" : "off"; // the old light/dark/system choice
}

function readStoredBrand(): string {
  if (typeof localStorage === "undefined") return DEFAULT_BRAND;
  const v = localStorage.getItem(BRAND_KEY);
  return v !== null ? v : DEFAULT_BRAND;
}

class ThemeStore {
  // Dark mode setting (persisted) and its schedule.
  darkSetting = $state<DarkSetting>("off");
  darkFrom = $state("19:00");
  darkTo = $state("07:00");
  // Picking a theme during a scheduled dark window pauses the schedule until
  // that window ends (ms; 0 = not paused).
  darkPausedUntil = $state(0);
  // Whether the app is dark right now (from the setting + the clock).
  darkMode = $state(false);
  private darkTimer: ReturnType<typeof setInterval> | undefined;
  // The app's effective mode.
  resolved = $state<"light" | "dark">("light");
  // Selectable sidebar background tint (see SIDEBAR_TINTS).
  sidebarTint = $state<string>("ink");
  // Editable sidebar app-brand label (Sprint 31).
  brandLabel = $state<string>(DEFAULT_BRAND);
  // Camera check-ins (Sprint 42). Opt-in, default OFF.
  checkinsEnabled = $state<boolean>(false);

  init() {
    if (typeof document === "undefined") return;
    this.sidebarTint = readStoredTint();
    this.darkSetting = readStoredDark();
    if (typeof localStorage !== "undefined") {
      this.darkFrom = localStorage.getItem(DARK_FROM_KEY) || "19:00";
      this.darkTo = localStorage.getItem(DARK_TO_KEY) || "07:00";
      this.darkPausedUntil = Number(localStorage.getItem(DARK_PAUSE_KEY)) || 0;
    }
    // the schedule is re-checked every minute; the app re-renders its colours
    // only when the window opens or closes
    this.darkTimer = setInterval(() => {
      if (this.darkSetting === "scheduled" && this.scheduledDark() !== this.darkMode) this.apply();
    }, 60_000);
    this.brandLabel = readStoredBrand();
    if (typeof localStorage !== "undefined") {
      this.checkinsEnabled = localStorage.getItem(CHECKINS_KEY) === "1";
    }
    this.apply();
  }

  setDarkSetting(next: DarkSetting) {
    this.darkSetting = next;
    this.setPause(0);
    if (typeof localStorage !== "undefined") localStorage.setItem(DARK_KEY, next);
    this.apply();
  }

  private setPause(ms: number) {
    this.darkPausedUntil = ms;
    if (typeof localStorage !== "undefined") localStorage.setItem(DARK_PAUSE_KEY, String(ms));
  }

  private scheduledDark(): boolean {
    return inDarkWindow(this.darkFrom, this.darkTo) && Date.now() >= this.darkPausedUntil;
  }

  setDarkSchedule(from: string, to: string) {
    this.darkFrom = from;
    this.darkTo = to;
    this.setPause(0);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(DARK_FROM_KEY, from);
      localStorage.setItem(DARK_TO_KEY, to);
    }
    this.apply();
  }

  /** Quick toggle (⌘K): flips between On and Off. */
  toggleDarkMode() {
    this.setDarkSetting(this.darkMode ? "off" : "on");
  }

  // Picking a theme always shows it: it leaves Dark mode (On → off; a
  // scheduled dark window is paused until it ends, so tomorrow's still runs).
  setSidebarTint(name: string) {
    if (this.darkMode) {
      if (this.darkSetting === "on") {
        this.darkSetting = "off";
        if (typeof localStorage !== "undefined") localStorage.setItem(DARK_KEY, "off");
      } else if (this.darkSetting === "scheduled") {
        this.setPause(nextAt(this.darkTo));
      }
    }
    this.sidebarTint = name;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(TINT_KEY, name);
    }
    this.apply();
  }

  setCheckinsEnabled(on: boolean) {
    this.checkinsEnabled = on;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CHECKINS_KEY, on ? "1" : "0");
    }
  }

  // Set the app-brand label; empty/blank resets to the default. Persisted.
  setBrandLabel(text: string) {
    const next = text.trim() || DEFAULT_BRAND;
    this.brandLabel = next;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(BRAND_KEY, next);
    }
  }

  private apply() {
    if (typeof document === "undefined") return;
    const isDark =
      this.darkSetting === "on" ||
      (this.darkSetting === "scheduled" && this.scheduledDark());
    this.darkMode = isDark;
    document.documentElement.classList.toggle("dark", isDark);
    this.resolved = isDark ? "dark" : "light";
    this.applyTint();
  }

  // True when the sidebar is a dark surface (Dark mode, or a dark theme); the
  // Sidebar renders its contents with light text.
  get isSidebarDark(): boolean {
    if (this.darkMode) return true;
    return findTint(this.sidebarTint)?.dark ?? false;
  }

  // The active tint's canvas-fx animation name, or null. The Sidebar renders
  // SidebarFx from this.
  get sidebarFx(): Tint["fx"] | null {
    if (this.darkMode) return null;
    return findTint(this.sidebarTint)?.fx ?? null;
  }

  // The animation Focus mode (the screensaver) shows behind its dark stage.
  get selectedFx(): Tint["fx"] | null {
    // Every fx theme runs there; Bauhaus draws a dark-stage variant
    // (SidebarFx `stage`). Ink / Blue / Dark mode get an accent aurora.
    if (this.darkMode) return null;
    return findTint(this.sidebarTint)?.fx ?? null;
  }

  // Write the sidebar tint as CSS vars on <html>; the Sidebar reads them.
  // Translucent (so macOS vibrancy still shows through). Neutral = original
  // (transparent bg, faint neutral border). Dark tints = a deep, mostly-opaque
  // surface, same in light and dark mode.
  private applyTint() {
    if (typeof document === "undefined") return;
    const root = document.documentElement.style;

    // Primary-action accent follows the selected tint (buttons/CTAs use var(--accent)).
    // Dark mode sets the themes aside: neutral blue accent, plain black sidebar.
    const sel = this.darkMode ? undefined : findTint(this.sidebarTint);
    const acc = tintAccent(sel);
    root.setProperty("--accent", acc);
    // Progress / highlight colours (Sprint 84). Single-accent themes reuse the
    // accent, and the Hub button keeps its old accent→violet gradient.
    root.setProperty("--accent-2", sel?.accent2 ?? acc);
    root.setProperty("--accent-3", sel?.accent3 ?? acc);
    root.setProperty("--hub-to", sel?.accent2 ?? `color-mix(in srgb, ${acc} 45%, #7c3aed)`);

    if (this.darkMode) {
      root.setProperty("--sidebar-bg", "hsl(0 0% 6%)");
      root.setProperty("--sidebar-border", "rgba(255, 255, 255, 0.10)");
      return;
    }

    // Light app: the selected theme's sidebar surface.
    const tint = findTint(this.sidebarTint);
    const hue = tint?.hue ?? null;

    if (tint?.fx) {
      // Opaque base — the animated blobs/noise (aurora) or canvas particles
      // (fx) render on top of it inside the Sidebar itself. Dark surfaces get a
      // light border, light auroras a dark one.
      root.setProperty(
        "--sidebar-bg",
        tint.base ?? (tint.dark ? "hsl(228 42% 9%)" : "hsl(0 0% 98%)"),
      );
      root.setProperty(
        "--sidebar-border",
        tint.dark ? "rgba(255, 255, 255, 0.14)" : "rgba(0, 0, 0, 0.1)",
      );
    } else if (tint?.dark) {
      root.setProperty(
        "--sidebar-bg",
        hue == null ? "hsl(0 0% 9% / 0.94)" : `hsl(${hue} 30% 14% / 0.95)`,
      );
      root.setProperty(
        "--sidebar-border",
        hue == null ? "rgba(255, 255, 255, 0.12)" : `hsl(${hue} 45% 70% / 0.22)`,
      );
    } else if (hue == null) {
      root.setProperty("--sidebar-bg", "transparent");
      root.setProperty("--sidebar-border", "rgba(212, 212, 212, 0.4)");
    } else {
      root.setProperty("--sidebar-bg", `hsl(${hue} 70% 55% / 0.12)`);
      root.setProperty("--sidebar-border", `hsl(${hue} 45% 45% / 0.28)`);
    }
  }
}

export const theme = new ThemeStore();
