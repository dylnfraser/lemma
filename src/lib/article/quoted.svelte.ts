/**
 * Passages the reader has copied as a quote or a link (QuoteShare), so the article can pencil a faint bracket beside
 * them next time. Only in this browser; a short list per article, the oldest dropping off.
 */
import type { TextAnchor } from "./anchors";

type Quoted = TextAnchor & { at: number };

const STORAGE_KEY = "lemma:quoted:v1";
const MAX_PER_ARTICLE = 12;
const MAX_ARTICLES = 80;

function read(): Record<string, Quoted[]> {
  if (typeof localStorage === "undefined") return {};
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

const state = $state<{ byTitle: Record<string, Quoted[]> }>({ byTitle: read() });

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) state.byTitle = read();
  });
}

export const quoted = {
  forArticle(title: string): readonly Quoted[] {
    return state.byTitle[title] ?? [];
  },

  add(title: string, anchor: TextAnchor) {
    const others = (state.byTitle[title] ?? []).filter((entry) => entry.quote !== anchor.quote || entry.prefix !== anchor.prefix);
    const next = { ...state.byTitle, [title]: [{ ...anchor, at: Date.now() }, ...others].slice(0, MAX_PER_ARTICLE) };
    const titles = Object.keys(next);
    if (titles.length > MAX_ARTICLES) {
      titles
        .sort((a, b) => (next[a][0]?.at ?? 0) - (next[b][0]?.at ?? 0))
        .slice(0, titles.length - MAX_ARTICLES)
        .forEach((old) => delete next[old]);
    }
    state.byTitle = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // not kept: the bracket just won't be there next time
    }
  },
};
