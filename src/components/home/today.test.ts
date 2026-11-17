import { describe, expect, it } from "vitest";
import { dateLine, dayOfYear } from "./today";

describe("dayOfYear", () => {
  it("counts from 1 January", () => {
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(1);
    expect(dayOfYear(new Date(2026, 10, 16))).toBe(320);
    expect(dayOfYear(new Date(2024, 11, 31))).toBe(366);
  });
});

describe("dateLine", () => {
  it("reads like a masthead", () => {
    expect(dateLine(new Date(2026, 10, 16, 9))).toEqual({ date: "Monday, 16 November 2026", edition: "No. 320" });
  });
});
