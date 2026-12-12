export type MatchPart = { text: string; match: boolean };

/** Splits `title` into runs marking matches for each query word (case- and accent-insensitive, word starts first). */
export function matchParts(title: string, query: string): MatchPart[] {
  const fold = (text: string) =>
    text
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "")
      .toLowerCase();
  // folding can change lengths (é becomes two units), so fold per letter and keep an index map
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
