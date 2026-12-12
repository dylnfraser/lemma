import { describe, expect, it } from "vitest";
import { anchorForRange, bestOccurrence, rangeForAnchor } from "./anchors";

const html = (markup: string) => {
  const root = document.createElement("div");
  root.innerHTML = markup;
  return root;
};

describe("text anchors", () => {
  it("picks the occurrence whose context matches", () => {
    const text = "the cat sat. later the cat ran off.";
    expect(bestOccurrence(text, { quote: "the cat", prefix: "later ", suffix: " ran" })).toBe(
      text.lastIndexOf("the cat"),
    );
    expect(bestOccurrence(text, { quote: "the cat", prefix: "", suffix: " sat" })).toBe(0);
    expect(bestOccurrence(text, { quote: "a dog", prefix: "", suffix: "" })).toBe(-1);
  });

  it("round-trips a selection to the same passage", () => {
    const root = html("<p>One fish, <b>two</b> fish.</p><p>Red fish, blue fish.</p>");
    const second = root.querySelectorAll("p")[1].firstChild!;
    const range = document.createRange();
    range.setStart(second, 4);
    range.setEnd(second, 8);
    const anchor = anchorForRange(root, range)!;
    expect(anchor.quote).toBe("fish");
    expect(anchor.prefix.endsWith("red ")).toBe(true);
    const found = rangeForAnchor(root, anchor)!;
    expect(found.startContainer).toBe(second);
    expect(found.startOffset).toBe(4);
  });
});
