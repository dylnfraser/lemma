/**
 * The reader's own marks on articles: highlights and margin notes. Like the library, they live only in this browser
 * (localStorage) and other tabs stay in step through the storage event.
 *
 * A mark is stored as the quoted text plus a little context either side (prefix/suffix), so it can be found again
 * when the article loads, even if the page has been edited a little since.
 */

/** A highlight's colour: three soft marker inks, defined per theme in app.css (--hl-yellow, --hl-green, --hl-pink). */
export type HighlightColor = "yellow" | "green" | "pink";

export const HIGHLIGHT_COLORS: readonly { id: HighlightColor; label: string }[] = [
  { id: "yellow", label: "Butter" },
  { id: "green", label: "Sage" },
  { id: "pink", label: "Rose" },
];

export type Annotation = {
  id: string;
  title: string;
  kind: "highlight" | "note";
  /** Highlights only; yellow when unset (highlights made before there were colours). */
  color?: HighlightColor;
  quote: string;
  note?: string;
  prefix?: string;
  suffix?: string;
  headingId?: string;
  at: number;
};

const STORAGE_KEY = "lemma:notes:v1";
const MAX_NOTES = 2000;

function read(): Annotation[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!Array.isArray(value)) return [];
    return value.filter(
      (entry): entry is Annotation =>
        entry && typeof entry === "object" && typeof entry.id === "string" && typeof entry.quote === "string",
    );
  } catch {
    return [];
  }
}

const state = $state<{ all: Annotation[] }>({ all: read() });

function write() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.all));
  } catch {
    // storage full or blocked (private mode): notes just don't persist
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state.all = read();
  });
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const notes = {
  /** Every annotation, newest first. */
  get all(): Annotation[] {
    return state.all;
  },

  forArticle(title: string): Annotation[] {
    return state.all.filter((entry) => entry.title === title);
  },

  add(annotation: Omit<Annotation, "id" | "at">): Annotation {
    const entry: Annotation = { ...annotation, id: newId(), at: Date.now() };
    state.all = [entry, ...state.all].slice(0, MAX_NOTES);
    write();
    return entry;
  },

  update(id: string, patch: Partial<Pick<Annotation, "note" | "color">>) {
    state.all = state.all.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
    write();
  },

  remove(id: string) {
    state.all = state.all.filter((entry) => entry.id !== id);
    write();
  },

  clear() {
    state.all = [];
    write();
  },
};
