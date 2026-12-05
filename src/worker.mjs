import { headers, html } from "../dist-worker/english.mjs";

const mountRoots = new Set(["/pptx", "/blockplan", "/estipdf", "/uthabiti", "/moru"]);
const legacy = new Set(["/en", "/en/", "/en/index", "/en/index.html"]);

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);

    if (url.pathname === "/tools") {
      return new Response(null, {
        status: 302,
        headers: { ...headers, "Cache-Control": "no-store", Location: "/" + url.search },
      });
    }

    if (mountRoots.has(url.pathname)) {
      return new Response(null, {
        status: 307,
        headers: { ...headers, "Cache-Control": "no-store", Location: `${url.pathname}/${url.search}` },
      });
    }

    if (legacy.has(url.pathname)) {
      url.searchParams.set("lang", "en");
      return new Response(null, {
        status: 302,
        headers: { ...headers, "Cache-Control": "no-store", Location: `/${url.search}` },
      });
    }

    const languages = url.searchParams.getAll("lang");
    if (url.pathname === "/" && languages.length === 1 && languages[0] === "en") {
      return new Response(request.method === "HEAD" ? null : html, {
        headers: {
          ...headers,
          "Content-Type": "text/html; charset=utf-8",
          "Content-Language": "en",
          // Never alias a request-specific language response to the static Korean root.
          "Cache-Control": "no-store",
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
