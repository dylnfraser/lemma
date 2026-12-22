// Pure SPA: every route is rendered in the browser from the fallback shell (index.html), so Cloudflare Workers Static
// Assets can serve the entire site with `not_found_handling: "single-page-application"` and zero Worker invocations.
export const ssr = false;
export const prerender = false;
