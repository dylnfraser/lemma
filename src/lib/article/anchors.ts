/**
 * Anchoring a passage the reader marked (a highlight, a note, a quote they shared) so it can be found again when the
 * article loads: the quoted text plus a little of the text either side. When the quote occurs more than once, the
 * context picks the right occurrence; when the article has been edited since, the best remaining match wins.
 */
import { collectText, normalizeQuery } from "./findText";

export type TextAnchor = { quote: string; prefix: string; suffix: string };

const CONTEXT_CHARS = 32;

/** How many characters at the end of `a` match the end of `b` (or the starts, with `fromStart`). */
function overlap(a: string, b: string, fromStart: boolean): number {
  let count = 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const x = fromStart ? a[i] : a[a.length - 1 - i];
    const y = fromStart ? b[i] : b[b.length - 1 - i];
    if (x !== y) break;
    count++;
  }
  return count;
}

/** Every start index of `needle` in `text`. */
function indicesOf(text: string, needle: string): number[] {
  const found: number[] = [];
  if (!needle) return found;
  for (let index = text.indexOf(needle); index !== -1; index = text.indexOf(needle, index + 1)) found.push(index);
  return found;
}

/** Picks the occurrence whose surroundings best match the anchor's context (the first, on a tie). */
export function bestOccurrence(text: string, anchor: TextAnchor): number {
  const needle = normalizeQuery(anchor.quote);
  const candidates = indicesOf(text, needle);
  if (candidates.length <= 1) return candidates[0] ?? -1;
  const prefix = normalizeQuery(anchor.prefix);
  const suffix = normalizeQuery(anchor.suffix);
  let best = candidates[0];
  let bestScore = -1;
  for (const index of candidates) {
    const before = text.slice(Math.max(0, index - prefix.length - 1), index).trimEnd();
    const after = text.slice(index + needle.length, index + needle.length + suffix.length + 1).trimStart();
    const score = overlap(before, prefix.trimEnd(), false) + overlap(after, suffix.trimStart(), true);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  }
  return best;
}

/** The DOM range in `root` for an anchor, or null if the passage isn't on the page (folded away, or edited out). */
export function rangeForAnchor(root: Element, anchor: TextAnchor): Range | null {
  return rangesForAnchors(root, [anchor])[0];
}

/** Ranges for several anchors, reading the page's text once. */
export function rangesForAnchors(root: Element, anchors: readonly TextAnchor[]): (Range | null)[] {
  if (anchors.length === 0) return [];
  const { text, map } = collectText(root);
  return anchors.map((anchor) => {
    const index = bestOccurrence(text, anchor);
    if (index < 0) return null;
    const length = normalizeQuery(anchor.quote).length;
    let first = index;
    while (first < index + length && !map[first]) first++;
    let last = index + length - 1;
    while (last >= first && !map[last]) last--;
    const start = map[first];
    const end = map[last];
    if (!start || !end) return null;
    const range = root.ownerDocument.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset + 1);
    return range;
  });
}

/** A range's boxes merged into one per line, relative to `origin` (in its coordinate space). */
export function lineBoxes(range: Range, origin: DOMRect): { left: number; top: number; width: number; height: number }[] {
  const lines: { left: number; top: number; right: number; bottom: number }[] = [];
  for (const rect of range.getClientRects()) {
    if (rect.width < 1 || rect.height < 1) continue;
    const line = lines.find((other) => Math.abs(other.top - rect.top) < rect.height / 2 || Math.abs(other.bottom - rect.bottom) < rect.height / 2);
    if (line) {
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.top = Math.min(line.top, rect.top);
      line.bottom = Math.max(line.bottom, rect.bottom);
    } else {
      lines.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
    }
  }
  return lines.map((line) => ({
    left: line.left - origin.left,
    top: line.top - origin.top,
    width: line.right - line.left,
    height: line.bottom - line.top,
  }));
}

/**
 * The anchor for a selected range inside `root`: its text and some context either side, taken from the same
 * normalised text the search uses, so finding it again gives back the same passage.
 */
export function anchorForRange(root: Element, range: Range): TextAnchor | null {
  const original = range.toString().replace(/\s+/g, " ").trim();
  const quote = normalizeQuery(original);
  if (!quote) return null;
  const { text, map } = collectText(root);
  // of the occurrences, the one that starts nearest where the selection does
  let chosen = -1;
  for (const index of indicesOf(text, quote)) {
    const position = map[index];
    if (!position) continue;
    const probe = root.ownerDocument.createRange();
    probe.setStart(position.node, position.offset);
    // the first occurrence at or after the selection's start (or the last one, failing that)
    chosen = index;
    if (probe.compareBoundaryPoints(Range.START_TO_START, range) >= 0) break;
  }
  if (chosen < 0) return null;
  return {
    // as it reads on the page (for the library's list of notes); matching ignores case anyway
    quote: original,
    prefix: text.slice(Math.max(0, chosen - CONTEXT_CHARS), chosen),
    suffix: text.slice(chosen + quote.length, chosen + quote.length + CONTEXT_CHARS),
  };
}
