/** Deterministic pseudo-randomness, so the server and browser render the same thing. */

/** FNV-1a hash of `seed`, scaled to [0, 1). */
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
