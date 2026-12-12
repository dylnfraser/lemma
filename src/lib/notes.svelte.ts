// Highlights and notes, in localStorage and synced across tabs. Anchored by quote plus prefix/suffix (see anchors.ts).
// There's no cap: every note is the reader's own writing, so none is ever dropped to make room. If the browser runs out
// of space the write fails and the reader is told (storage.svelte.ts).

import { persist } from "./storage.svelte";

/** colours are --hl-* in app.css */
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
  /** highlights only; unset (older highlights) means yellow */
  color?: HighlightColor;
  quote: string;
  note?: string;
  prefix?: string;
  suffix?: string;
  headingId?: string;
  at: number;
};

const STORAGE_KEY = "lemma:notes:v1";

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

/** Returns whether the browser kept the notes. */
function write(): boolean {
  return persist(STORAGE_KEY, state.all);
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
  /** newest first */
  get all(): Annotation[] {
    return state.all;
  },

  forArticle(title: string): Annotation[] {
    return state.all.filter((entry) => entry.title === title);
  },

  add(annotation: Omit<Annotation, "id" | "at">): Annotation {
    const entry: Annotation = { ...annotation, id: newId(), at: Date.now() };
    state.all = [entry, ...state.all];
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
