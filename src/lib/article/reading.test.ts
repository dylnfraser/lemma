import { describe, expect, it } from "vitest";
import { firstSentence, foldedBackMatterIds, pullQuote } from "./reading";
import type { ArticleBlock } from "./types";

const heading = (id: string, text: string, level = 2): ArticleBlock => ({
  type: "heading",
  sectionIds: [],
  heading: { id, text, tag: `H${level}` as "H2", level, parentId: null, childIds: [], ancestorIds: [] },
});
const paragraph = (text: string): ArticleBlock => ({
  type: "html",
  kind: "paragraph",
  sectionIds: [],
  html: `<p>${text}</p>`,
});

describe("reading helpers", () => {
  it("takes a clean first sentence", () => {
    expect(firstSentence("The octopus has three hearts and blue blood in its body. It also has ink.")).toBe(
      "The octopus has three hearts and blue blood in its body.",
    );
    expect(firstSentence("Short. Then more")).toBe("");
  });

  it("lifts a pull quote from a middle section of a long article", () => {
    const blocks = [
      paragraph("Lead."),
      ...["A", "B", "C", "D", "E"].flatMap((name) => [
        heading(name, name),
        paragraph(
          `Section ${name} opens with a sentence that is long enough to stand on its own as a quote. More follows.`,
        ),
      ]),
      heading("refs", "References"),
    ];
    const quote = pullQuote(blocks, 5000)!;
    expect(quote.text).toBe("Section C opens with a sentence that is long enough to stand on its own as a quote.");
    expect(blocks[quote.before].type).toBe("heading");
    expect(pullQuote(blocks, 500)).toBeNull();
  });

  it("folds the long back matter", () => {
    expect(
      foldedBackMatterIds([
        heading("a", "History"),
        heading("s", "See also"),
        heading("r", "References"),
        heading("e", "External links"),
      ]),
    ).toEqual(["r", "e"]);
  });
});
