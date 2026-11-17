/**
 * Small judgements about an article as something to read: where its back matter starts, which sentence to lift out
 * as a pull quote.
 */
import type { ArticleBlock } from "./types";

/** Section titles that begin the back matter (See also, Notes, References…), rather than the article proper. */
export const BACK_MATTER =
  /^(see also|notes|footnotes|explanatory notes|citations|references|notes and references|sources|bibliography|works cited|further reading|external links)$/i;

/** Back-matter sections that start folded: long lists the reader rarely wants open. */
export const FOLDED_BACK_MATTER = /^(references|notes and references|citations|footnotes|sources|bibliography|works cited|further reading|external links)$/i;

/** The id of the first back-matter h2, or "". */
export function backMatterHeadingId(blocks: ArticleBlock[]): string {
  for (const block of blocks) {
    if (block.type === "heading" && block.heading.level === 2 && BACK_MATTER.test(block.heading.text.trim())) return block.heading.id;
  }
  return "";
}

/** Ids of the back-matter sections that start folded. */
export function foldedBackMatterIds(blocks: ArticleBlock[]): string[] {
  return blocks.flatMap((block) =>
    block.type === "heading" && block.heading.level === 2 && FOLDED_BACK_MATTER.test(block.heading.text.trim()) ? [block.heading.id] : [],
  );
}

const textOf = (html: string) =>
  html
    .replace(/<sup[^>]*>.*?<\/sup>/gs, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** The first sentence of a paragraph's text, if it ends cleanly. */
export function firstSentence(text: string): string {
  // a full stop that isn't an initial or an abbreviation ("St.", "c."): followed by a space and a capital
  const match = /^(.{40,260}?[.!?])(?=\s+["“‘(]?[A-Z])/.exec(text);
  return match ? match[1] : /[.!?]$/.test(text) && text.length <= 260 ? text : "";
}

/** Long enough to earn a pull quote: about a quarter of an hour's reading. */
export const PULL_QUOTE_MIN_WORDS = 3500;

/**
 * A sentence to lift out of a long article: the opening sentence of a section in the middle of it, which tends to say
 * something general and striking rather than a detail. Returns the block to show it before (the next section's
 * heading) and the sentence; null for short articles or when nothing fits.
 */
export function pullQuote(blocks: ArticleBlock[], words: number): { before: number; text: string } | null {
  if (words < PULL_QUOTE_MIN_WORDS) return null;
  const sections: number[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type !== "heading" || block.heading.level !== 2) continue;
    if (BACK_MATTER.test(block.heading.text.trim())) break;
    sections.push(i);
  }
  if (sections.length < 4) return null;
  // try the middle section first, then its neighbours outward
  const middle = Math.floor(sections.length / 2);
  const order = [0, 1, -1, 2, -2].map((step) => middle + step).filter((index) => index > 0 && index < sections.length - 1);
  for (const index of order) {
    const start = sections[index];
    const end = sections[index + 1];
    const paragraph = blocks.slice(start + 1, end).find((block) => block.type === "html" && block.kind === "paragraph");
    if (paragraph?.type !== "html") continue;
    const text = firstSentence(textOf(paragraph.html));
    if (text.length >= 60) return { before: end, text };
  }
  return null;
}
