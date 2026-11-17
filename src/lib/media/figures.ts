import type { ArticleBlock, ImagesBlock } from "$lib/article/types";

/** The caption a picture block shows under it: a set's shared caption, or else its (first) picture's own. */
export function blockCaption(block: ImagesBlock): string {
  return block.images.length > 1 ? block.caption || block.images[0]?.caption || "" : block.images[0]?.caption || block.caption || "";
}

const numbers = new WeakMap<readonly ArticleBlock[], Map<ArticleBlock, number>>();

/**
 * The figure number of a picture block ("fig. 3"), counting the captioned pictures and picture sets in the article in
 * order; undefined for blocks without a caption (a number with nothing beside it says nothing). Numbers belong to the
 * article, not to what's on screen, so folding a section doesn't renumber the figures after it. Worked out once per
 * article.
 */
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
