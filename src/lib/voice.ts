/**
 * Small variations in the interface's wording, so repeat visits don't read identically (see docs/VOICE.md). Give two
 * or three phrasings that all say the same thing; `pick` chooses one.
 *
 *   toast(pick(["Saved.", "Kept for later.", "On the shelf."]));
 *   pick(["Nothing here yet.", "A blank page."], title)   // the same choice every time for this title
 */
import { seededUnit } from "./seeded";

/**
 * One of `variants`. With a `seed` (a title, a date, an id) the choice is stable for that seed, which suits text that
 * renders on the server and in the browser or that shouldn't change while you look at it; without one it's random.
 */
export function pick(variants: readonly string[], seed?: string | number): string {
  if (variants.length === 0) return "";
  const unit = seed === undefined ? Math.random() : seededUnit(seed);
  return variants[Math.floor(unit * variants.length)];
}
