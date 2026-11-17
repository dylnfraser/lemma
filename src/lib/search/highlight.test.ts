import { describe, expect, it } from "vitest";
import { matchParts } from "./highlight";

const marked = (title: string, query: string) =>
  matchParts(title, query)
    .map((part) => (part.match ? `[${part.text}]` : part.text))
    .join("");

describe("matchParts", () => {
  it("marks a prefix", () => {
    expect(marked("Octopus", "oct")).toBe("[Oct]opus");
  });

  it("prefers the start of a word", () => {
    expect(marked("Saturn turbine", "tur")).toBe("Saturn [tur]bine");
    expect(marked("Alan Turing", "tur")).toBe("Alan [Tur]ing");
  });

  it("falls back to a match inside a word", () => {
    expect(marked("Saturn", "tur")).toBe("Sa[tur]n");
  });

  it("marks each word of the query", () => {
    expect(marked("Alan Turing", "turing alan")).toBe("[Alan] [Turing]");
  });

  it("ignores accents and case", () => {
    expect(marked("Émile Zola", "emile")).toBe("[Émile] Zola");
  });

  it("marks nothing when nothing matches", () => {
    expect(matchParts("Octopus", "squid")).toEqual([{ text: "Octopus", match: false }]);
    expect(matchParts("Octopus", "  ")).toEqual([{ text: "Octopus", match: false }]);
  });
});
