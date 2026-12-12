/**
 * The reader's settings. Like the library they live only in this browser
 * (localStorage), and other tabs stay in step. They're applied as attributes on <html> (see app.css): app.html applies
 * the stored ones before the first paint, so a dark or sepia page never flashes light, and this keeps them current.
 */

export type Theme = "system" | "light" | "sepia" | "dark";
export type BodyFont = "mixed" | "serif" | "sans";
export type LineWidth = "narrow" | "normal" | "wide";
/** How footnote markers show in the text: as numbers, as small dots, or not at all. */
export type CitationStyle = "show" | "subtle" | "hidden";
/** The hand-drawn notes and marks (src/components/hand). */
export type MarginNotes = "on" | "off";
/** See src/lib/sound.ts. */
export type Sound = "off" | "on";

export const THEMES: readonly Theme[] = ["system", "light", "sepia", "dark"];
/** mixed: serif headings and titles over sans text; serif or sans: one typeface throughout. */
export const BODY_FONTS: readonly BodyFont[] = ["serif", "mixed", "sans"];
export const LINE_WIDTHS: readonly LineWidth[] = ["narrow", "normal", "wide"];
export const CITATION_STYLES: readonly CitationStyle[] = ["show", "subtle", "hidden"];
export const MARGIN_NOTES: readonly MarginNotes[] = ["on", "off"];
export const SOUNDS: readonly Sound[] = ["off", "on"];
/** Text sizes as multiples of the default; the setting is an index into this. */
export const TEXT_SIZES = [0.9, 1, 1.1, 1.2, 1.32] as const;
const DEFAULT_TEXT_SIZE = 1;

export type ReaderSettings = {
  theme: Theme;
  textSize: number;
  font: BodyFont;
  width: LineWidth;
  citations: CitationStyle;
  notes: MarginNotes;
  sound: Sound;
};

// app.html applies the same defaults before first paint: keep the two in step
const DEFAULTS: ReaderSettings = {
  theme: "system",
  textSize: DEFAULT_TEXT_SIZE,
  font: "serif",
  width: "normal",
  citations: "show",
  notes: "on",
  sound: "off",
};
// app.html reads the same key
const STORAGE_KEY = "lemma:settings:v1";

const pick = <T>(options: readonly T[], value: unknown, fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

function read(): ReaderSettings {
  if (typeof localStorage === "undefined") return { ...DEFAULTS };
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") ?? {};
    return {
      theme: pick(THEMES, value.theme, DEFAULTS.theme),
      textSize: pick(
        TEXT_SIZES.map((_, i) => i),
        value.textSize,
        DEFAULTS.textSize,
      ),
      font: pick(BODY_FONTS, value.font, DEFAULTS.font),
      width: pick(LINE_WIDTHS, value.width, DEFAULTS.width),
      citations: pick(CITATION_STYLES, value.citations, DEFAULTS.citations),
      notes: pick(MARGIN_NOTES, value.notes, DEFAULTS.notes),
      sound: pick(SOUNDS, value.sound, DEFAULTS.sound),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

const state = $state<ReaderSettings>(read());

const systemDark = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

// late hour (11pm-5am, dark pages only): sets data-late. app.html applies the same rule before first paint
const LATE_KEY = "lemma:late-hour";
type LatePreference = "seen" | "off" | null;

function readLate(): LatePreference {
  try {
    const value = localStorage.getItem(LATE_KEY);
    return value === "seen" || value === "off" ? value : null;
  } catch {
    return null;
  }
}

export function isLateHour(date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 23 || hour < 5;
}

const late = $state({ active: false, preference: null as LatePreference });

/** Puts the settings on <html>: data-theme (as chosen), data-scheme (light or dark, "system" resolved), and the rest. */
function apply() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = state.theme;
  root.dataset.scheme = state.theme === "dark" || (state.theme === "system" && systemDark?.matches) ? "dark" : "light";
  // native controls and scrollbars follow the chosen scheme, not the system's
  root.style.colorScheme = root.dataset.scheme;
  root.dataset.font = state.font;
  root.dataset.width = state.width;
  root.dataset.citations = state.citations;
  root.dataset.notes = state.notes;
  root.style.setProperty("--text-scale", String(TEXT_SIZES[state.textSize]));
  applyLate();
}

function applyLate() {
  const root = document.documentElement;
  late.preference = readLate();
  late.active = root.dataset.scheme === "dark" && isLateHour() && late.preference !== "off";
  if (late.active) root.dataset.late = "";
  else delete root.dataset.late;
}

function writeLate(value: "seen" | "off") {
  late.preference = value;
  try {
    localStorage.setItem(LATE_KEY, value);
  } catch {
    // storage blocked
  }
}

export const lateHour = {
  get active() {
    return late.active;
  },
  get noteDue() {
    return late.active && late.preference === null;
  },
  /** The hour can change while the page is open. */
  refresh: () => typeof document !== "undefined" && applyLate(),
  dismiss: () => writeLate("seen"),
  undo() {
    writeLate("off");
    changeColours(applyLate);
  },
};

function write() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked (private mode): the settings just don't persist
  }
}

/** Disables transitions for two frames so controls don't fade from the old theme's colours mid-reveal. */
function withoutTransitions(change: () => void) {
  const root = document.documentElement;
  root.dataset.recolouring = "";
  change();
  // force style recalc while transitions are off
  void root.offsetHeight;
  requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.recolouring));
}

/** Viewport coordinates the theme reveal starts from. */
export type RevealOrigin = { x: number; y: number };

/** Changes the page's colours with a short cross-fade where the browser can, or a circular reveal from `origin`. */
function changeColours(change: () => void, origin?: RevealOrigin) {
  const update = () => withoutTransitions(change);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduced) return update();
  const root = document.documentElement;
  if (!origin) {
    document.startViewTransition(update);
    return;
  }
  // app.css disables the default cross-fade for .theme-reveal
  root.classList.add("theme-reveal");
  const transition = document.startViewTransition(update);
  transition.ready
    .then(() => {
      const radius = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
      const at = `at ${origin.x}px ${origin.y}px`;
      root.animate(
        { clipPath: [`circle(0px ${at})`, `circle(${radius}px ${at})`] },
        { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {});
  transition.finished.finally(() => root.classList.remove("theme-reveal"));
}

if (typeof window !== "undefined") {
  apply();
  systemDark?.addEventListener("change", () => state.theme === "system" && changeColours(apply));
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    Object.assign(state, read());
    apply();
  });
}

function update(change: Partial<ReaderSettings>, origin?: RevealOrigin) {
  const recolour = change.theme !== undefined && change.theme !== state.theme;
  Object.assign(state, change);
  write();
  if (recolour) changeColours(apply, origin);
  else apply();
}

export const settings = {
  get theme() {
    return state.theme;
  },
  get textSize() {
    return state.textSize;
  },
  get font() {
    return state.font;
  },
  get width() {
    return state.width;
  },
  get citations() {
    return state.citations;
  },
  get notes() {
    return state.notes;
  },
  get sound() {
    return state.sound;
  },
  get isDefault() {
    return (Object.keys(DEFAULTS) as (keyof ReaderSettings)[]).every((key) => state[key] === DEFAULTS[key]);
  },

  setTheme: (theme: Theme, origin?: RevealOrigin) => update({ theme }, origin),
  setFont: (font: BodyFont) => update({ font }),
  setWidth: (width: LineWidth) => update({ width }),
  setCitations: (citations: CitationStyle) => update({ citations }),
  setNotes: (notes: MarginNotes) => update({ notes }),
  setSound: (sound: Sound) => update({ sound }),
  /** Steps the text size up (1) or down (-1), within the available sizes. */
  stepTextSize: (by: 1 | -1) => update({ textSize: Math.min(Math.max(state.textSize + by, 0), TEXT_SIZES.length - 1) }),
  reset: () => update({ ...DEFAULTS }),
};
