export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "theme";
const TINT_KEY = "sidebarTint";
const BRAND_KEY = "brandLabel";
const CHECKINS_KEY = "checkinsEnabled"; // Sprint 42 — camera check-ins opt-in

// Default sidebar app-brand label (Sprint 31). Editable + persisted.
export const DEFAULT_BRAND = "Alert Media Engineering Toolbox";

// Selectable sidebar tints. `hue` null = neutral grey. `dark: true` = a solid
// dark surface (the sidebar flips to light text — see ThemeStore.isSidebarDark
// + Sidebar.svelte). Tints are a LIGHT-MODE feature: in dark mode the sidebar
// is ALWAYS a plain black surface and the tint is ignored (applyTint /
// sidebarAurora). Order = swatch order in the UI.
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
  fx?: "fireworks" | "meteor";
  // Primary-action accent (buttons/CTAs follow the selected theme). For plain
  // hue tints it's derived from `hue`; animated/fx/ink tints set it explicitly.
  accent?: string;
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
];

function findTint(name: string): Tint | undefined {
  return SIDEBAR_TINTS.find((t) => t.name === name);
}

function readStoredTint(): string {
  if (typeof localStorage === "undefined") return "ink";
  const v = localStorage.getItem(TINT_KEY);
  return v && SIDEBAR_TINTS.some((t) => t.name === v) ? v : "ink";
}

function systemPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStored(): Theme {
  if (typeof localStorage === "undefined") return "system";
  const v = localStorage.getItem(STORAGE_KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

function readStoredBrand(): string {
  if (typeof localStorage === "undefined") return DEFAULT_BRAND;
  const v = localStorage.getItem(BRAND_KEY);
  return v !== null ? v : DEFAULT_BRAND;
}

class ThemeStore {
  preference = $state<Theme>("system");
  // Resolved (effective) theme — what's actually applied right now.
  resolved = $state<"light" | "dark">("light");
  // Selectable sidebar background tint (see SIDEBAR_TINTS).
  sidebarTint = $state<string>("ink");
  // Editable sidebar app-brand label (Sprint 31).
  brandLabel = $state<string>(DEFAULT_BRAND);
  // Camera check-ins (Sprint 42). Opt-in, default OFF.
  checkinsEnabled = $state<boolean>(false);

  init() {
    if (typeof document === "undefined") return;
    this.preference = readStored();
    this.sidebarTint = readStoredTint();
    this.brandLabel = readStoredBrand();
    if (typeof localStorage !== "undefined") {
      this.checkinsEnabled = localStorage.getItem(CHECKINS_KEY) === "1";
    }
    this.apply();

    // Re-apply when the system preference flips, but only if we're following
    // the system. Each user-driven preference change goes through set().
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", () => {
      if (this.preference === "system") this.apply();
    });
  }

  set(next: Theme) {
    this.preference = next;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, next);
    }
    this.apply();
  }

  cycle() {
    const order: Theme[] = ["system", "light", "dark"];
    const idx = order.indexOf(this.preference);
    this.set(order[(idx + 1) % order.length]);
  }

  setSidebarTint(name: string) {
    this.sidebarTint = name;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(TINT_KEY, name);
    }
    this.applyTint();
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
      this.preference === "dark" ||
      (this.preference === "system" && systemPrefersDark());
    document.documentElement.classList.toggle("dark", isDark);
    this.resolved = isDark ? "dark" : "light";
    // The tint background depends on light/dark, so recompute it here too.
    this.applyTint();
  }

  // True when the selected tint is a dark surface — the Sidebar then renders its
  // contents with light text (adds the `dark` class locally) regardless of the
  // app's light/dark mode.
  get isSidebarDark(): boolean {
    return findTint(this.sidebarTint)?.dark ?? false;
  }

  // The active tint's canvas-fx animation name, or null. Light-mode only, same
  // as aurora — dark mode forces a plain black sidebar. The Sidebar renders
  // SidebarFx from this.
  get sidebarFx(): Tint["fx"] | null {
    if (this.resolved === "dark") return null;
    return findTint(this.sidebarTint)?.fx ?? null;
  }

  // The selected tint's canvas-fx name IGNORING app light/dark — Focus mode (the
  // screensaver) is always a dark stage, so it shows the animation regardless of
  // app theme, unlike the sidebar. Light-surface fx (champagne Glitter) still
  // apply here — Focus renders them with SidebarFx's `dark` flag so they read on
  // the dark stage.
  get selectedFx(): Tint["fx"] | null {
    return findTint(this.sidebarTint)?.fx ?? null;
  }

  // Write the sidebar tint as CSS vars on <html>; the Sidebar reads them.
  // Translucent (so macOS vibrancy still shows through). Neutral = original
  // (transparent bg, faint neutral border). Dark tints = a deep, mostly-opaque
  // surface, same in light and dark mode.
  private applyTint() {
    if (typeof document === "undefined") return;
    const root = document.documentElement.style;

    // Primary-action accent follows the selected tint in BOTH light and dark
    // mode (buttons/CTAs use var(--accent)); set it before the dark early-return.
    root.setProperty("--accent", tintAccent(findTint(this.sidebarTint)));

    // Dark mode: ALWAYS a solid black sidebar — the tint is a light-mode-only
    // choice (colour washes / dark surfaces never read consistently over the
    // dark app), so it's ignored entirely here.
    if (this.resolved === "dark") {
      root.setProperty("--sidebar-bg", "hsl(0 0% 6%)");
      root.setProperty("--sidebar-border", "rgba(255, 255, 255, 0.10)");
      return;
    }

    // Light mode: apply the selected tint.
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
