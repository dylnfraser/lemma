/**
 * Outside app.css, font-size and border-radius must use the tokens, and gaps of 4px or more must use --space-*.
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

function allowed(value: string): boolean {
  const v = value.replace(/\s*!important$/, "").trim();
  if (KEYWORDS.has(v)) return true;
  if (!v.includes("var(")) return false;
  // with the var()s removed, only unitless numbers may remain, e.g. calc(var(--x) / 2)
  const rest = v.replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, "");
  return !/\d*\.?\d+(px|rem|em|%|vw|vh|pt)/.test(rest);
}

/** "path:line" -> reason */
const GAP_EXCEPTIONS: Record<string, string> = {};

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
      // also matches inline styles and JS style strings
      for (const match of line.matchAll(/(?<![\w-])(font-size|border-radius)\s*:\s*([^;"'`}]+)/g)) {
        const value = match[2].trim();
        // skip template interpolations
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
