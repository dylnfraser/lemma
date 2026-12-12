import { describe, expect, it } from "vitest";
import { dayGroup, monthInProse, topTopic } from "./readingProse";

describe("monthInProse", () => {
  it("says nothing before the first article", () => {
    expect(monthInProse([])).toBeNull();
  });

  it("spells out small numbers and names the topic that stands out", () => {
    const reads = [
      { categories: ["Cephalopods", "1758 taxa"] },
      { categories: ["Cephalopods"] },
      { categories: ["Living people"] },
    ];
    expect(monthInProse(reads)).toBe("You've read three articles this month, mostly about cephalopods.");
  });

  it("falls back to a plain line when no topic stands out", () => {
    expect(monthInProse([{ categories: [] }, { categories: ["Rivers of France"] }])).toBe(
      "You've read two articles this month.",
    );
    expect(monthInProse([{ categories: ["Octopuses"] }])).toBe("You've read one article this month.");
  });
});

describe("topTopic", () => {
  it("ignores bookkeeping categories", () => {
    expect(topTopic([{ categories: ["Living people"] }, { categories: ["Living people"] }])).toBeNull();
  });
});

describe("dayGroup", () => {
  const now = new Date(2026, 10, 17, 15, 0).getTime();
  it("groups by calendar day", () => {
    expect(dayGroup(new Date(2026, 10, 17, 0, 5).getTime(), now)).toBe("Today");
    expect(dayGroup(new Date(2026, 10, 16, 23, 0).getTime(), now)).toBe("Yesterday");
    expect(dayGroup(new Date(2026, 10, 12).getTime(), now)).toBe("Last week");
    expect(dayGroup(new Date(2026, 9, 1).getTime(), now)).toBe("Earlier");
  });
});
