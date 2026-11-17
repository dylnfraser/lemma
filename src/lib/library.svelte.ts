/**
 * The reader's own library: articles read recently, articles saved for later, and where they stopped in each. It lives
 * only in this browser (localStorage); nothing is sent anywhere. Other tabs stay in step through the storage event.
 */

export type LibraryEntry = {
  title: string;
  description: string;
  /** A small thumbnail URL, or an empty string. */
  thumbnail: string;
  /** When it was read (history) or saved, in ms since the epoch. */
  at: number;
  /** The article's reader-facing categories, when known (for the library's "mostly about …" line). */
  categories?: string[];
};

/** How often an article has been opened, and whether it was read to the end. */
export type VisitRecord = {
  /** Times opened (one per visit, however long). */
  count: number;
  /** The last visit, ms since the epoch. */
  last: number;
  /** When the reader first reached the end, if they have. */
  finished?: number;
};

/** One article read in a month (counted once per month, however many visits). */
type MonthRead = { title: string; categories: string[] };

type Stats = {
  /** Distinct articles ever opened in this browser (as far as the library remembers). */
  total: number;
  /** Per "YYYY-MM", the articles read that month; only the last few months are kept. */
  months: Record<string, MonthRead[]>;
  /** The 100-articles ribbon has been shown (it only appears once). */
  ribbonShown?: boolean;
};

/** What clearHistory takes away, so it can be put back. */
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
/** Read to here (0–1) counts as finished. */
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
          : // first run with stats: start from what the history already knows
            { ...emptyStats(), total: Array.isArray(value.history) ? value.history.length : 0 },
    };
  } catch {
    return emptyLibrary();
  }
}

const state = $state<Stored>(read());

let writePending = false;

function write() {
  writePending = false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked (private mode): the library just doesn't persist
  }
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

  /**
   * Puts an article at the top of the history, and counts the visit (for "came back 3×", the month's reading and the
   * 100th article). Pass `categories` when they're known; they're kept for the library's "mostly about …" line.
   */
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
    // assign, then read back: the stored array is the state proxy, not the literal (pushing to that would be lost)
    state.stats.months[month] ??= [];
    const reads = state.stats.months[month];
    if (!reads.some((read) => read.title === entry.title)) reads.push({ title: entry.title, categories: stored.categories ?? [] });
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

  /** Empties the history (and reading positions); returns what was there, for `restoreHistory` (undo). */
  clearHistory(): HistorySnapshot {
    const snapshot: HistorySnapshot = { history: $state.snapshot(state.history), positions: $state.snapshot(state.positions) };
    state.history = [];
    state.positions = {};
    write();
    return snapshot;
  },

  /** Puts back a history taken away by `clearHistory`, keeping anything read since. */
  restoreHistory(snapshot: HistorySnapshot) {
    const since = state.history;
    const titles = new Set(since.map((entry) => entry.title));
    state.history = [...since, ...snapshot.history.filter((entry) => !titles.has(entry.title))].slice(0, MAX_HISTORY);
    state.positions = { ...snapshot.positions, ...state.positions };
    write();
  },

  /** Visit count, last visit and whether it was finished, or null if the library hasn't seen the article. */
  visits(title: string): VisitRecord | null {
    return state.visits[title] ?? null;
  },

  /** Whether the reader has read the article to the end. */
  isFinished(title: string): boolean {
    return !!state.visits[title]?.finished || (state.positions[title]?.progress ?? 0) >= FINISHED_PROGRESS;
  },

  /** Distinct articles opened in this browser, as far as the library remembers. */
  get totalRead(): number {
    return state.stats.total;
  },

  /** Articles read in a month ("YYYY-MM", default this one), each once, with their categories when known. */
  readIn(month = monthKey(Date.now())): readonly MonthRead[] {
    return state.stats.months[month] ?? [];
  },

  /** Whether the one-time 100-articles ribbon is still to be shown. */
  get ribbonDue(): boolean {
    return state.stats.total >= 100 && !state.stats.ribbonShown;
  },

  markRibbonShown() {
    if (state.stats.ribbonShown) return;
    state.stats.ribbonShown = true;
    write();
  },

  /** Everything, as plain data (for export). */
  snapshot() {
    return $state.snapshot({ saved: state.saved, history: state.history, positions: state.positions, visits: state.visits });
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
