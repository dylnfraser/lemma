import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseArticle } from "./parseArticle";

// Random article HTML, mixing the shapes Wikipedia sends (sections, infoboxes, figures, references, maps, pronunciation
// widgets) with every way a page could try to run script. Whatever comes in, nothing that runs may come out.

const DANGEROUS_URLS = [
  "javascript:alert(1)",
  " JaVaScRiPt:alert(1)",
  "java&#x09;script:alert(1)",
  "&#106;avascript:alert(1)",
  "vbscript:msgbox(1)",
  "data:text/html,<script>alert(1)</script>",
  "data:image/svg+xml,<svg onload=alert(1)>",
];
const SAFE_URLS = ["/wiki/Pi", "./Pi", "//upload.wikimedia.org/a.jpg", "https://example.org/", "#cite_note-1"];

const url = fc.constantFrom(...DANGEROUS_URLS, ...SAFE_URLS);
const text = fc.constantFrom("Pi", "π ≈ 3.14", "a &amp; b", "<", '"quoted"', "");
const className = fc.constantFrom(
  "infobox",
  "mw-heading mw-heading2",
  "reference",
  "reflist",
  "navbox",
  "thumb",
  "ext-phonos",
  "mw-kartographer-map",
  "mw-kartographer-maplink",
  "hatnote",
  "gallery",
  "",
);

const attribute = fc.oneof(
  fc.tuple(
    fc.constantFrom("onclick", "onerror", "onload", "onmouseover", "OnFocus", "onanimationstart"),
    fc.constant("alert(1)"),
  ),
  fc.tuple(
    fc.constantFrom("href", "src", "xlink:href", "action", "formaction", "poster", "background", "data", "srcset"),
    url,
  ),
  fc.tuple(fc.constant("srcdoc"), fc.constant("<script>alert(1)</script>")),
  fc.tuple(fc.constant("style"), fc.constantFrom("color:red", "background:url(javascript:alert(1))")),
  fc.tuple(fc.constant("class"), className),
  fc.tuple(
    fc.constantFrom("data-audio", "data-lat", "data-lon", "data-zoom"),
    fc.constantFrom("javascript:alert(1)", "NaN", "48.8", "1e999"),
  ),
  fc.tuple(
    fc.constant("data-ooui"),
    fc.constantFrom('{"href":"javascript:alert(1)"}', '{"href":"//upload.wikimedia.org/a.ogg"}'),
  ),
  fc.tuple(fc.constantFrom("id", "title", "alt"), text),
);

const TAGS = [
  "p",
  "div",
  "span",
  "a",
  "b",
  "i",
  "table",
  "tr",
  "td",
  "th",
  "h2",
  "h3",
  "ul",
  "li",
  "figure",
  "figcaption",
  "img",
  "audio",
  "video",
  "source",
  "sup",
  "section",
  "script",
  "iframe",
  "object",
  "embed",
  "form",
  "button",
  "svg",
  "math",
  "style",
  "link",
  "meta",
  "base",
  "template",
  "noscript",
  "foreignObject",
  "animate",
  "set",
  "use",
];

const attributes = fc
  .array(attribute, { maxLength: 4 })
  .map((pairs) => pairs.map(([name, value]) => ` ${name}="${value.replaceAll('"', "&quot;")}"`).join(""));

const { node } = fc.letrec<{ node: string }>((tie) => ({
  node: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    text,
    fc
      .tuple(fc.constantFrom(...TAGS), attributes, fc.array(tie("node"), { maxLength: 4 }))
      .map(([tag, attrs, children]) => `<${tag}${attrs}>${children.join("")}</${tag}>`),
  ),
}));

// Fields the components render with {@html}, and fields used as a URL (src, href…); the rest are text, which Svelte
// escapes.
const HTML_FIELDS = new Set(["html", "caption", "label", "title", "icon", "description"]);
const URL_FIELDS = new Set(["src", "url", "href", "thumbnail"]);
const LINK_FIELDS = new Set(["url", "href"]);

/** The parsed article's HTML strings and URLs, by walking it. */
function outputs(
  value: unknown,
  key = "",
  found = { html: [] as string[], urls: [] as string[], links: [] as string[] },
) {
  if (typeof value === "string") {
    if (HTML_FIELDS.has(key)) found.html.push(value);
    else if (URL_FIELDS.has(key)) found.urls.push(value);
    if (LINK_FIELDS.has(key)) found.links.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => outputs(item, key, found));
  } else if (value && typeof value === "object") {
    Object.entries(value).forEach(([name, item]) => outputs(item, name, found));
  }
  return found;
}

const SCRIPT_URL = /^\s*(?:javascript|vbscript):/i;
// a data: document runs script when navigated to (a link, a frame), though not as an image or media source
const DATA_DOCUMENT = /^\s*data:(?:text\/html|image\/svg)/i;
const NAVIGATING = "a, area, form, button, input, iframe, frame, object, embed";
// (data-audio is left to playPronunciation, which only plays Wikimedia's clips: see articleExtras.test.ts)
const URL_ATTRIBUTES = ["href", "src", "xlink:href", "action", "formaction", "poster", "background", "data"];
const FORBIDDEN_TAGS =
  "script, iframe, object, embed, frame, frameset, base, meta, link, form, template[shadowrootmode]";

function problems(html: string): string[] {
  const template = document.createElement("template");
  template.innerHTML = html;
  const found: string[] = [];
  for (const element of template.content.querySelectorAll("*")) {
    if (element.matches(FORBIDDEN_TAGS)) found.push(`<${element.localName}>`);
    for (const { name, value } of element.attributes) {
      if (/^on/i.test(name)) found.push(`${name} on <${element.localName}>`);
      if (name === "srcdoc") found.push(`srcdoc on <${element.localName}>`);
      if (!URL_ATTRIBUTES.includes(name.toLowerCase())) continue;
      if (SCRIPT_URL.test(value) || (element.matches(NAVIGATING) && DATA_DOCUMENT.test(value))) {
        found.push(`${name}="${value}" on <${element.localName}>`);
      }
    }
  }
  return found;
}

describe("parseArticle, on any HTML", () => {
  it("never puts out an event handler, a script or a script URL", () => {
    fc.assert(
      fc.property(fc.array(node, { minLength: 1, maxLength: 6 }), (nodes) => {
        const article = parseArticle({ title: "Pi", text: nodes.join("") });
        const { html, urls, links } = outputs(article);
        const found = [
          ...html.flatMap(problems),
          ...urls.filter((url) => SCRIPT_URL.test(url)),
          ...links.filter((link) => DATA_DOCUMENT.test(link)),
        ];
        expect(found).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  }, 60_000);
});
