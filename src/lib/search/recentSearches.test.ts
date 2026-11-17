import { beforeEach, describe, expect, it } from "vitest";
import { recentSearches } from "./recentSearches.svelte";

describe("recentSearches", () => {
  beforeEach(() => recentSearches.clear());

  it("keeps the newest first, without duplicates", () => {
    recentSearches.add("octopus");
    recentSearches.add("  Alan   Turing ");
    recentSearches.add("Octopus");
    expect(recentSearches.queries).toEqual(["Octopus", "Alan Turing"]);
    expect(JSON.parse(localStorage.getItem("lemma:recent-searches:v1")!)).toEqual(["Octopus", "Alan Turing"]);
  });

  it("ignores empty queries", () => {
    recentSearches.add("   ");
    expect(recentSearches.queries).toEqual([]);
  });

  it("removes one, or all", () => {
    recentSearches.add("a");
    recentSearches.add("b");
    recentSearches.remove("A");
    expect(recentSearches.queries).toEqual(["b"]);
    recentSearches.clear();
    expect(recentSearches.queries).toEqual([]);
  });

  it("keeps at most twelve", () => {
    for (let i = 0; i < 20; i++) recentSearches.add(`q${i}`);
    expect(recentSearches.queries).toHaveLength(12);
    expect(recentSearches.queries[0]).toBe("q19");
  });
});
