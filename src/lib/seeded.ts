/**
 * Stable "randomness": the same input always gives the same number, so things that should look a little irregular
 * (a note's tilt, which phrasing a toast uses today) don't jitter between renders or differ between server and browser.
 */

/** A number in [0, 1) derived from `seed` (FNV-1a over the string's UTF-16 units, then scaled). */
export function seededUnit(seed: string | number): number {
  const text = String(seed);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

/** A number in [min, max) derived from `seed`. */
export function seededBetween(seed: string | number, min: number, max: number): number {
  return min + seededUnit(seed) * (max - min);
}
