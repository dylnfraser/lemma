// Runs only for paths that aren't a file in ./build. Routes the app renders in the browser (articles, search, the
// library…) get the SPA shell; anything else is a missing file and gets a real 404, so a stale /_app/immutable/ chunk
// after a deploy or a /favicon.ico fails loudly instead of arriving as HTML with a 200.
// "/200" rather than "/200.html": Cloudflare serves 200.html for it directly, where "/200.html" would be redirected to
// "/200" (its extensionless form).

/** The app's browser-rendered routes (src/routes); keep in step with them. */
const APP_ROUTE = /^\/(?:wiki\/.+|category\/.+|file\/.+|search\/?|library\/?)$/;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const shell = new URL("/200", request.url);
    const response = await env.ASSETS.fetch(new Request(shell, request));
    // keep the shell's body and headers, but it stands in for the page the reader asked for, or for a missing one
    const status = APP_ROUTE.test(pathname) ? 200 : 404;
    return new Response(response.body, { status, headers: response.headers });
  },
};
