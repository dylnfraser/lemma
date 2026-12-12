/**
 * The reader's own library: articles read recently, articles saved for later, and where they stopped in each. It lives
 * only in this browser (localStorage); nothing is sent anywhere. Other tabs stay in step through the storage event.
 */

import { persist } from "./storage.svelte";

export type LibraryEntry = {
  title: string;
  description: string;
  /** A small thumbnail URL, or an empty string. */
  thumbnail: string;
  /** When it was read (history) or saved, in ms since the epoch. */
  at: number;
  /** Reader-facing categories, when known. */
  categories?: string[];
};

export type VisitRecord = {
  count: number;
  last: number;
  /** When the reader first reached the end. */
  finished?: number;
};

type MonthRead = { title: string; categories: string[] };

type Stats = {
  /** Distinct articles ever opened. */
  total: number;
  /** Keyed by "YYYY-MM"; only the last MONTHS_KEPT months are kept. */
  months: Record<string, MonthRead[]>;
  ribbonShown?: boolean;
};

export type HistorySnapshot = { history: LibraryEntry[]; positions: Record<string, ReadingPosition> };

export type ReadingPosition = {
  /** The section heading the reader was in (empty: before the first heading). */
  headingId: string;
  headingText: string;
  /** Pixels scrolled past that heading's top. */
  offset: number;
  /** How far through the article, 0–1. */
  progress: number;
  at: number;
};

type Stored = {
  history: LibraryEntry[];
  saved: LibraryEntry[];
  positions: Record<string, ReadingPosition>;
  visits: Record<string, VisitRecord>;
  stats: Stats;
};

const STORAGE_KEY = "lemma:library:v1";
const MAX_HISTORY = 60;
const MAX_POSITIONS = 120;
const MAX_VISITS = 600;
const MONTHS_KEPT = 3;
export const FINISHED_PROGRESS = 0.97;

export function monthKey(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function emptyStats(): Stats {
  return { total: 0, months: {} };
}

function emptyLibrary(): Stored {
  return { history: [], saved: [], positions: {}, visits: {}, stats: emptyStats() };
}

function read(): Stored {
  if (typeof localStorage === "undefined") return emptyLibrary();
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!value || typeof value !== "object") return emptyLibrary();
    return {
      history: Array.isArray(value.history) ? value.history : [],
      saved: Array.isArray(value.saved) ? value.saved : [],
      positions: value.positions && typeof value.positions === "object" ? value.positions : {},
      visits: value.visits && typeof value.visits === "object" ? value.visits : {},
      stats:
        value.stats && typeof value.stats === "object" && typeof value.stats.total === "number"
          ? { ...emptyStats(), ...value.stats }
          : // stats didn't exist yet: seed the total from the history
            { ...emptyStats(), total: Array.isArray(value.history) ? value.history.length : 0 },
    };
  } catch {
    return emptyLibrary();
  }
}

const state = $state<Stored>(read());

let writePending = false;
/** Titles whose reading position changed since the last write (see the storage event below). */
const unwrittenPositions = new Set<string>();

/** Returns whether the browser kept the library. */
function write(): boolean {
  writePending = false;
  unwrittenPositions.clear();
  return persist(STORAGE_KEY, state);
}

/**
 * Writes once the browser is idle: reading positions are saved each time scrolling pauses, and storing the whole
 * library then would take its turn on the scroll path. Several saves before then make one write.
 */
function writeSoon() {
  if (writePending) return;
  writePending = true;
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => writePending && write(), { timeout: 2000 });
  else setTimeout(() => writePending && write(), 200);
}

if (typeof window !== "undefined") {
  // leaving or hiding the page: anything still waiting is written now
  const flush = () => writePending && write();
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    const next = read();
    // positions this tab hasn't written yet would be lost by taking the other tab's wholesale: keep each one that's
    // newer than the other tab's, and the pending write stores them
    for (const title of unwrittenPositions) {
      const mine = state.positions[title];
      if (!mine || mine.at <= (next.positions[title]?.at ?? 0)) continue;
      next.positions[title] = $state.snapshot(mine);
      const finished = state.visits[title]?.finished;
      if (finished && next.visits[title] && !next.visits[title].finished) next.visits[title].finished = finished;
    }
    state.history = next.history;
    state.saved = next.saved;
    state.positions = next.positions;
    state.visits = next.visits;
    state.stats = next.stats;
  });
}

const withoutTitle = (entries: LibraryEntry[], title: string) => entries.filter((entry) => entry.title !== title);

export const library = {
  get history(): readonly LibraryEntry[] {
    return state.history;
  },
  get saved(): readonly LibraryEntry[] {
    return state.saved;
  },

  isSaved(title: string): boolean {
    return state.saved.some((entry) => entry.title === title);
  },

  /** Puts an article at the top of the history and counts the visit. */
  recordVisit(entry: Omit<LibraryEntry, "at">) {
    const now = Date.now();
    const previous = state.history.find((old) => old.title === entry.title);
    const categories = entry.categories ?? previous?.categories;
    const stored: LibraryEntry = { ...entry, at: now };
    if (categories?.length) stored.categories = categories.slice(0, 20);
    else delete stored.categories;
    state.history = [stored, ...withoutTitle(state.history, entry.title)].slice(0, MAX_HISTORY);

    const visit = state.visits[entry.title];
    if (!visit) state.stats.total += 1;
    const month = monthKey(now);
    // read back after assigning: pushing to the literal would bypass the state proxy
    state.stats.months[month] ??= [];
    const reads = state.stats.months[month];
    if (!reads.some((read) => read.title === entry.title))
      reads.push({ title: entry.title, categories: stored.categories ?? [] });
    else if (stored.categories) reads.find((read) => read.title === entry.title)!.categories = stored.categories;
    for (const key of Object.keys(state.stats.months).sort().slice(0, -MONTHS_KEPT)) delete state.stats.months[key];

    state.visits[entry.title] = { ...visit, count: (visit?.count ?? 0) + 1, last: now };
    const titles = Object.keys(state.visits);
    if (titles.length > MAX_VISITS) {
      titles
        .sort((a, b) => state.visits[a].last - state.visits[b].last)
        .slice(0, titles.length - MAX_VISITS)
        .forEach((old) => delete state.visits[old]);
    }
    write();
  },

  removeFromHistory(title: string) {
    state.history = withoutTitle(state.history, title);
    delete state.positions[title];
    write();
  },

  /** Empties the history and reading positions; returns a snapshot for `restoreHistory`. */
  clearHistory(): HistorySnapshot {
    const snapshot: HistorySnapshot = {
      history: $state.snapshot(state.history),
      positions: $state.snapshot(state.positions),
    };
    state.history = [];
    state.positions = {};
    write();
    return snapshot;
  },

  /** Undoes `clearHistory`, keeping anything read since. */
  restoreHistory(snapshot: HistorySnapshot) {
    const since = state.history;
    const titles = new Set(since.map((entry) => entry.title));
    state.history = [...since, ...snapshot.history.filter((entry) => !titles.has(entry.title))].slice(0, MAX_HISTORY);
    state.positions = { ...snapshot.positions, ...state.positions };
    write();
  },

  visits(title: string): VisitRecord | null {
    return state.visits[title] ?? null;
  },

  isFinished(title: string): boolean {
    return !!state.visits[title]?.finished || (state.positions[title]?.progress ?? 0) >= FINISHED_PROGRESS;
  },

  get totalRead(): number {
    return state.stats.total;
  },

  /** Articles read in a month ("YYYY-MM", default this one). */
  readIn(month = monthKey(Date.now())): readonly MonthRead[] {
    return state.stats.months[month] ?? [];
  },

  get ribbonDue(): boolean {
    return state.stats.total >= 100 && !state.stats.ribbonShown;
  },

  markRibbonShown() {
    if (state.stats.ribbonShown) return;
    state.stats.ribbonShown = true;
    write();
  },

  /** Plain data, for export. */
  snapshot() {
    return $state.snapshot({
      saved: state.saved,
      history: state.history,
      positions: state.positions,
      visits: state.visits,
    });
  },

  /** Saves the article, or unsaves it if it already is; returns whether it's now saved. */
  toggleSaved(entry: Omit<LibraryEntry, "at">): boolean {
    const saved = library.isSaved(entry.title);
    state.saved = saved ? withoutTitle(state.saved, entry.title) : [{ ...entry, at: Date.now() }, ...state.saved];
    write();
    return !saved;
  },

  position(title: string): ReadingPosition | null {
    return state.positions[title] ?? null;
  },

  savePosition(title: string, position: Omit<ReadingPosition, "at">) {
    state.positions[title] = { ...position, at: Date.now() };
    unwrittenPositions.add(title);
    const visit = state.visits[title];
    if (position.progress >= FINISHED_PROGRESS && visit && !visit.finished) visit.finished = Date.now();
    // keep only the most recent positions
    const titles = Object.keys(state.positions);
    if (titles.length > MAX_POSITIONS) {
      titles
        .sort((a, b) => state.positions[a].at - state.positions[b].at)
        .slice(0, titles.length - MAX_POSITIONS)
        .forEach((old) => delete state.positions[old]);
    }
    writeSoon();
  },

  clearPosition(title: string) {
    if (!(title in state.positions)) return;
    delete state.positions[title];
    write();
  },
};
