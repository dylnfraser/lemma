import { describe, expect, it } from "vitest";
import { seededBetween, seededUnit } from "./seeded";
import { pick } from "./voice";

describe("pick", () => {
  const variants = ["Saved.", "Kept for later.", "On the shelf."];

  it("is stable for a seed", () => {
    expect(pick(variants, "Octopus")).toBe(pick(variants, "Octopus"));
  });

  it("spreads seeds across the variants", () => {
    const chosen = new Set(Array.from({ length: 50 }, (_, i) => pick(variants, `title ${i}`)));
    expect(chosen.size).toBe(3);
  });

  it("returns an empty string for no variants", () => {
    expect(pick([])).toBe("");
  });
});

describe("seeded numbers", () => {
  it("stay in range", () => {
    for (let i = 0; i < 100; i++) {
      const unit = seededUnit(i);
      expect(unit).toBeGreaterThanOrEqual(0);
      expect(unit).toBeLessThan(1);
      const tilt = seededBetween(`note ${i}`, -1.5, 1.5);
      expect(Math.abs(tilt)).toBeLessThanOrEqual(1.5);
    }
  });
});
