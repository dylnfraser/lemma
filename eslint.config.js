import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import ts from "typescript-eslint";

export default ts.config(
  { ignores: ["build/", ".svelte-kit/", ".wrangler/", "node_modules/"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // types cover this, and it misfires on type-only globals
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // the site is served from the root, so links need no base path from resolve()
      "svelte/no-navigation-without-resolve": "off",
      // lists here are re-rendered whole; keys are added where items move or keep state
      "svelte/require-each-key": "off",
      // {@html} is only given HTML that has been through DOMPurify (parseArticle, newsStory) or built by Lemma itself
      "svelte/no-at-html-tags": "off",
      // flags plain Sets and Dates used as local scratch values, which needn't be reactive
      "svelte/prefer-svelte-reactivity": "off",
      // {" "} keeps a space that Svelte would otherwise trim
      "svelte/no-useless-mustaches": "off",
    },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { projectService: true, extraFileExtensions: [".svelte"], parser: ts.parser } },
  },
);
