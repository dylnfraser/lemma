/** A run of a title: either text that matches what was typed, or the text around it. */
export type MatchPart = { text: string; match: boolean };

/**
 * Splits `title` into runs, marking the characters that match `query` so they can be drawn in the accent colour.
 * Each word of the query is looked for in the title (case- and accent-insensitive), preferring the start of a word
 * ("tur" in "Alan Turing" marks "Tur", not a "tur" inside another word); words that aren't found mark nothing.
 */
export function matchParts(title: string, query: string): MatchPart[] {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
  // folding can change lengths (a precomposed letter becomes two units), so fold letter by letter and keep the map
  const letters = [...title];
  const folded = letters.map(fold);
  const haystack = folded.join("");
  // index in the folded string -> index of the letter it came from
  const owner: number[] = [];
  folded.forEach((part, index) => {
    for (let i = 0; i < part.length; i++) owner.push(index);
  });

  const marked = new Array<boolean>(letters.length).fill(false);
  const words = fold(query).split(/\s+/).filter(Boolean);
  for (const word of words) {
    let at = -1;
    for (let from = haystack.indexOf(word); from !== -1; from = haystack.indexOf(word, from + 1)) {
      if (at === -1) at = from;
      if (from === 0 || /[^\p{L}\p{N}]/u.test(haystack[from - 1])) {
        at = from;
        break;
      }
    }
    if (at === -1) continue;
    for (let i = at; i < at + word.length; i++) marked[owner[i]] = true;
  }

  const parts: MatchPart[] = [];
  letters.forEach((letter, index) => {
    const last = parts.at(-1);
    if (last && last.match === marked[index]) last.text += letter;
    else parts.push({ text: letter, match: marked[index] });
  });
  return parts;
}
