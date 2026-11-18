/** Varied wording for UI strings, e.g. `toast(pick(["Saved.", "Kept for later."]))`. */
import { seededUnit } from "./seeded";

/** With a `seed` the choice is stable (same on server and client); otherwise random. */
export function pick(variants: readonly string[], seed?: string | number): string {
  if (variants.length === 0) return "";
  const unit = seed === undefined ? Math.random() : seededUnit(seed);
  return variants[Math.floor(unit * variants.length)];
}
