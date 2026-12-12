import type { ArticleBlock, ImagesBlock } from "$lib/article/types";

/** a set's shared caption, else its first picture's */
export function blockCaption(block: ImagesBlock): string {
  return block.images.length > 1
    ? block.caption || block.images[0]?.caption || ""
    : block.images[0]?.caption || block.caption || "";
}

const numbers = new WeakMap<readonly ArticleBlock[], Map<ArticleBlock, number>>();

/** counts captioned image blocks across the whole article, so folding doesn't renumber; undefined if uncaptioned */
export function figureNumber(blocks: readonly ArticleBlock[], block: ArticleBlock): number | undefined {
  let found = numbers.get(blocks);
  if (!found) {
    found = new Map();
    let count = 0;
    for (const candidate of blocks) {
      if (candidate.type === "images" && blockCaption(candidate)) found.set(candidate, ++count);
    }
    numbers.set(blocks, found);
  }
  return found.get(block);
}
