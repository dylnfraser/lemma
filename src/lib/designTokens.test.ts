/**
 * Keeps the type and radius scales from drifting back into one-off values: outside src/app.css (where the tokens are
 * defined), every `font-size` and `border-radius` must come from a token. Sizes 0.03rem apart can't be told apart,
 * but together they make a page look slightly off.
 *
 * Allowed, and why (keep this list short):
 *   - var(...) and anything built from a var (calc/min/max/clamp containing var(), with no raw length of its own)
 *   - 0, inherit, initial, unset, revert: not sizes
 *   - 50%: a circle (border-radius), whatever its size
 * Text sized against its surroundings uses --em-xs/--em-sm/--em-lg (also var), so raw `em` isn't needed.
 *
 * Gaps (`gap`, `row-gap`, `column-gap`) come from the spacing scale (--space-1 … --space-8) too. Raw values are
 * rejected only in rem/px and only from 4px (the smallest step) up. Allowed, and why:
 *   - hairlines under 4px (1px, 2px, 0.1rem): optical, below the scale
 *   - em gaps (0.3em in a hand-written note, the reader settings panel): they scale with their own text, which a
 *     rem token can't
 *   - viewport units (5vh in a clamp between two tokens): they follow the window, not the scale
 *   - anything in GAP_EXCEPTIONS below, each with its reason
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const SKIP = new Set([join(SRC, "app.css")]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(svelte|css|ts)$/.test(name) && !name.endsWith(".test.ts") && !SKIP.has(path) ? [path] : [];
  });
}

const KEYWORDS = new Set(["0", "inherit", "initial", "unset", "revert", "50%"]);

/** Whether a declared value is acceptable: a keyword, or built from tokens with nothing raw of its own. */
function allowed(value: string): boolean {
  const v = value.replace(/\s*!important$/, "").trim();
  if (KEYWORDS.has(v)) return true;
  if (!v.includes("var(")) return false;
  // what's left once the var()s are taken out may only be plain multipliers/divisors, e.g. calc(var(--x) / 2)
  const rest = v.replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, "");
  return !/\d*\.?\d+(px|rem|em|%|vw|vh|pt)/.test(rest);
}

/** "path:line" of gaps that may keep a raw value, with the reason. Keep it empty unless a place truly needs one. */
const GAP_EXCEPTIONS: Record<string, string> = {};

/** Whether a gap value is acceptable: no rem/px length of 4px or more outside a var(). */
function gapAllowed(value: string): boolean {
  const rest = value.replace(/\s*!important$/, "").replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, "");
  for (const [, n, unit] of rest.matchAll(/(?<![\w.-])(\d*\.?\d+)(px|rem)\b/g)) {
    if (Number(n) * (unit === "rem" ? 16 : 1) >= 4) return false;
  }
  return true;
}

function gapViolations(): string[] {
  const found: string[] = [];
  for (const path of files(SRC)) {
    const lines = readFileSync(path, "utf8").split("\n");
    lines.forEach((line, i) => {
      const at = `${relative(SRC, path)}:${i + 1}`;
      if (at in GAP_EXCEPTIONS) return;
      for (const match of line.matchAll(/(?<![\w-])((?:row-|column-)?gap)\s*:\s*([^;"'`}]+)/g)) {
        const value = match[2].trim();
        if (value.startsWith("$") || value === "") continue;
        if (!gapAllowed(value)) found.push(`${at}  ${match[1]}: ${value}`);
      }
    });
  }
  return found;
}

function violations(): string[] {
  const found: string[] = [];
  for (const path of files(SRC)) {
    const lines = readFileSync(path, "utf8").split("\n");
    lines.forEach((line, i) => {
      // CSS declarations, and the same properties written as inline styles or JS style strings
      for (const match of line.matchAll(/(?<![\w-])(font-size|border-radius)\s*:\s*([^;"'`}]+)/g)) {
        const value = match[2].trim();
        // a template interpolation (`${...}`) is computed, not a literal; leave those to review
        if (value.startsWith("$") || value === "") continue;
        if (!allowed(value)) found.push(`${relative(SRC, path)}:${i + 1}  ${match[1]}: ${value}`);
      }
    });
  }
  return found;
}

describe("design tokens", () => {
  it("allows tokens and rejects raw values", () => {
    expect(allowed("var(--text-sm)")).toBe(true);
    expect(allowed("calc(var(--control) / 2)")).toBe(true);
    expect(allowed("50%")).toBe(true);
    expect(allowed("0")).toBe(true);
    expect(allowed("0.85rem")).toBe(false);
    expect(allowed("12px")).toBe(false);
    expect(allowed("0.8em")).toBe(false);
    expect(allowed("calc(0.9rem / var(--text-scale))")).toBe(false);
    expect(allowed("clamp(2rem, 1rem + 2vw, 3rem)")).toBe(false);
  });

  it("has no raw font-size or border-radius outside app.css", () => {
    expect(violations()).toEqual([]);
  });

  it("allows token, hairline and em gaps and rejects raw ones", () => {
    expect(gapAllowed("var(--space-2)")).toBe(true);
    expect(gapAllowed("0 var(--space-1)")).toBe(true);
    expect(gapAllowed("2px")).toBe(true);
    expect(gapAllowed("0.1rem")).toBe(true);
    expect(gapAllowed("0.3em")).toBe(true);
    expect(gapAllowed("clamp(var(--space-6), 5vh, var(--space-8))")).toBe(true);
    expect(gapAllowed("0.5rem")).toBe(false);
    expect(gapAllowed("var(--space-1) 1.1rem")).toBe(false);
    expect(gapAllowed("12px")).toBe(false);
  });

  it("has no raw gap outside app.css", () => {
    expect(gapViolations()).toEqual([]);
  });
});
