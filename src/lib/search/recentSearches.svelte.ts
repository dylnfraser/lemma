/** Recent searches, newest first, in localStorage. Only recorded once the reader acts on a search. */

const STORAGE_KEY = "lemma:recent-searches:v1";
const MAX = 12;

function read(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

const state = $state({ queries: read() });

function save(queries: string[]) {
  state.queries = queries;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queries));
  } catch {
    // storage full or blocked: the list lasts until reload
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) state.queries = read();
  });
}

export const recentSearches = {
  get queries(): readonly string[] {
    return state.queries;
  },

  /** Puts `query` at the top (moving it up if it was already there). */
  add(query: string) {
    const trimmed = query.trim().replace(/\s+/g, " ");
    if (!trimmed) return;
    save([trimmed, ...state.queries.filter((existing) => !same(existing, trimmed))].slice(0, MAX));
  },

  remove(query: string) {
    save(state.queries.filter((existing) => !same(existing, query)));
  },

  clear() {
    save([]);
  },
};
