import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each test loads fresh copies of the stores, since they read localStorage once when first imported.
async function load() {
  vi.resetModules();
  const [{ notes }, { library }, { storageTrouble }] = await Promise.all([
    import("./notes.svelte"),
    import("./library.svelte"),
    import("./storage.svelte"),
  ]);
  return { notes, library, storageTrouble };
}

const note = (quote: string) => ({ title: "Octopus", kind: "note" as const, quote, note: `about ${quote}` });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("notes", () => {
  it("keeps every note, past the old 2,000 cap", async () => {
    const existing = Array.from({ length: 2000 }, (_, i) => ({ ...note(`q${i}`), id: `n${i}`, at: i }));
    localStorage.setItem("lemma:notes:v1", JSON.stringify(existing.reverse()));
    const { notes } = await load();
    notes.add(note("q2000"));
    expect(notes.all).toHaveLength(2001);
    expect(notes.all[0].quote).toBe("q2000");
    expect(notes.all.at(-1)?.quote).toBe("q0");
    expect(JSON.parse(localStorage.getItem("lemma:notes:v1")!)).toHaveLength(2001);
  });
});

describe("a refused write", () => {
  it("is noticed once, so the reader can be told", async () => {
    const { notes, library, storageTrouble } = await load();
    expect(storageTrouble.noteDue).toBe(false);

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    notes.add(note("lost"));
    expect(storageTrouble.noteDue).toBe(true);

    storageTrouble.dismiss();
    library.toggleSaved({ title: "Octopus", description: "", thumbnail: "" });
    expect(storageTrouble.noteDue).toBe(false);
  });
});

describe("two tabs", () => {
  it("keep a reading position still waiting to be written when the other tab writes", async () => {
    const { library } = await load();
    // no idle callback in jsdom: the timer fallback must not fire during the test
    vi.useFakeTimers();
    try {
      library.savePosition("Octopus", { headingId: "Diet", headingText: "Diet", offset: 40, progress: 0.5 });

      // the other tab saves something else, from a copy of the library that never saw this tab's position
      const other = {
        history: [],
        saved: [{ title: "Squid", description: "", thumbnail: "", at: 1 }],
        positions: {},
        visits: {},
        stats: { total: 0, months: {} },
      };
      localStorage.setItem("lemma:library:v1", JSON.stringify(other));
      window.dispatchEvent(new StorageEvent("storage", { key: "lemma:library:v1" }));

      expect(library.isSaved("Squid")).toBe(true);
      expect(library.position("Octopus")?.headingId).toBe("Diet");

      vi.runAllTimers();
      const stored = JSON.parse(localStorage.getItem("lemma:library:v1")!);
      expect(stored.positions.Octopus.headingId).toBe("Diet");
      expect(stored.saved[0].title).toBe("Squid");
    } finally {
      vi.useRealTimers();
    }
  });

  it("take the other tab's position when it's newer", async () => {
    const { library } = await load();
    vi.useFakeTimers();
    try {
      library.savePosition("Octopus", { headingId: "Diet", headingText: "Diet", offset: 40, progress: 0.5 });
      const newer = { headingId: "Senses", headingText: "Senses", offset: 0, progress: 0.7, at: Date.now() + 1000 };
      localStorage.setItem(
        "lemma:library:v1",
        JSON.stringify({
          history: [],
          saved: [],
          positions: { Octopus: newer },
          visits: {},
          stats: { total: 0, months: {} },
        }),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: "lemma:library:v1" }));
      expect(library.position("Octopus")?.headingId).toBe("Senses");
    } finally {
      vi.useRealTimers();
    }
  });
});
