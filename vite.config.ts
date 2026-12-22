import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vitest/config";

// Absolute URL used for social metadata in app.html and for prerendering. Set PUBLIC_SITE_URL in the deployment's build
// variables to the site's real address.
process.env.PUBLIC_SITE_URL ??= "http://localhost:4173";

// The Content-Security-Policy, the second wall behind the sanitizer: if Wikipedia's HTML ever got a script or a
// handler past it, the browser still wouldn't run it or let it talk to anywhere but Wikimedia. SvelteKit puts it in a
// <meta> tag on every page (they're all static) and hashes its own inline scripts; the two in app.html are hashed here,
// from the file itself, so editing them can't silently break the policy. Headers a <meta> can't carry (frame-ancestors,
// nosniff, the referrer policy) are in static/_headers.
const inlineScriptHashes = [...readFileSync("src/app.html", "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
  ([, body]) => `sha256-${createHash("sha256").update(body).digest("base64")}` as const,
);
const WIKIMEDIA = [
  "https://*.wikipedia.org",
  "https://wikimedia.org",
  "https://*.wikimedia.org",
  "https://*.wikidata.org",
] as const;

export default defineConfig(({ command }) => ({
  plugins: [
    sveltekit({
      // In dev, components inject their own CSS instead of loading it as separate virtual stylesheet modules. Those
      // modules occasionally fail to load in dev ("failed to load virtual css module"), and Vite then serves the raw
      // .svelte file as CSS: its styles lose their scoping and leak onto the whole page. Builds are unaffected.
      vitePlugin: { emitCss: command !== "serve" },

      compilerOptions: {
        // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
        runes: ({ filename }) => (filename.split(/[/\\]/).includes("node_modules") ? undefined : true),
      },

      // Lemma talks to Wikipedia from the browser, so it ships as a pure static SPA: every route is rendered in the
      // browser from the fallback shell (index.html), served by Cloudflare Workers Static Assets with
      // `not_found_handling: "single-page-application"` and zero Worker invocations.
      adapter: adapter({ fallback: "index.html" }),
      csp: {
        mode: "hash",
        directives: {
          "default-src": ["self"],
          "script-src": ["self", ...inlineScriptHashes],
          // Svelte's style attributes and transitions, and Wikipedia's TemplateStyles, are inline
          "style-src": ["self", "unsafe-inline"],
          "img-src": ["self", "data:", ...WIKIMEDIA],
          "media-src": ["self", ...WIKIMEDIA],
          "font-src": ["self"],
          "connect-src": ["self", ...WIKIMEDIA],
          "frame-src": ["none"],
          "object-src": ["none"],
          "base-uri": ["self"],
          "form-action": ["self"],
        },
      },
      prerender: { origin: process.env.PUBLIC_SITE_URL },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
}));
