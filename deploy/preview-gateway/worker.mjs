const host = "develop.subproject.workers.dev";
// Verified named Preview origins, not production workers or request-controlled targets.
const homepage = "https://develop-grim-subproject.subproject.workers.dev";
const routes = [
  { path: "/hwpx/", upstream: "https://develop-keir-finalhwpx.subproject.workers.dev" },
  { path: "/pptx/", upstream: "https://develop-finalpptx.subproject.workers.dev" },
  { path: "/uthabiti/", upstream: "https://develop-dwam-uthabiti.subproject.workers.dev" },
  { path: "/blockplan/", upstream: "https://develop-nick-blockplan.subproject.workers.dev" },
  { path: "/estipdf/", upstream: "https://develop-wade-estipdf.subproject.workers.dev" },
  { path: "/workload-balance/", upstream: "https://develop-dabs-workload-balance.subproject.workers.dev" },
  { path: "/tools/tracktxt/", upstream: "https://develop-hagg-subproject-tracktxt.subproject.workers.dev" },
];
const aggregateTools = "https://develop-pwns-subproject-tools.subproject.workers.dev";
function mountFor(pathname) {
  const specific = routes.find(({ path }) => pathname === path.slice(0, -1) || pathname.startsWith(path));
  if (specific) return specific;
  const slug = /^\/tools\/([a-z][a-z0-9-]{0,49})(?=\/|$)/.exec(pathname)?.[1];
  return slug ? { path: "/tools/" + slug + "/", upstream: aggregateTools } : null;
}
const rootFiles = new Set([
  "/", "/en/", "/404.html", "/favicon.png", "/style.css", "/filter.js", "/hero.webp",
  "/cat-and-mouse.webp", "/logo-dark.png", "/logo-light.png", "/og.png", "/og-image.png", "/og-image-en.png", "/profile.jpg",
  "/_shared/launcher/embed-v2.js", "/_shared/launcher/tools-v1.json",
  "/_shared/launcher/v1.css", "/_shared/launcher/v1.js",
  "/_shared/launcher/v2.css", "/_shared/launcher/v2.js",
  "/subproject/language.js", "/subproject/preferences.js", "/subproject/preferences.css",
]);
const englishAliases = new Set(["/en", "/en/index", "/en/index.html"]);
const trackApi = "/tools/tracktxt/api/resolve";
const bodyLimit = 24_576;

async function boundedBody(request) {
  if (Number(request.headers.get("content-length")) > bodyLimit || !request.body) return null;
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(parts);
      size += value.byteLength;
      if (size > bodyLimit) {
        void reader.cancel().catch(() => {});
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

function homepageLinks(result, pathname) {
  if ((pathname !== "/" && pathname !== "/en/") || !result.headers.get("content-type")?.includes("text/html") ||
      typeof HTMLRewriter === "undefined") return result;
  return new HTMLRewriter().on("a[href]", {
    element(element) {
      const href = element.getAttribute("href");
      if (!href?.startsWith("https://subproject.kr/")) return;
      const link = new URL(href);
      if (mountFor(link.pathname)) {
        element.setAttribute("href", link.pathname + link.search + link.hash);
      }
    },
  }).on(".site-header", {
    element(element) {
      const en = pathname === "/en/";
      element.after(en
        ? '<p>Development preview · <a href="https://subproject.kr/en/">Stable site</a></p>'
        : '<p>개발 미리보기 · <a href="https://subproject.kr/">정식 사이트</a></p>', { html: true });
    },
  }).transform(result);
}

function response(body, status, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

export async function routePreview(request, fetchPreview = fetch) {
  const url = new URL(request.url);
  const head = request.method === "HEAD";
  const reply = (body, status, headers) => response(head ? null : body, status, headers);
  if (url.hostname !== host) return reply("Not found", 404);
  const post = request.method === "POST" && url.pathname === trackApi;
  if (request.method !== "GET" && !head && !post) {
    return reply("Method not allowed", 405, { Allow: "GET, HEAD" });
  }
  if (englishAliases.has(url.pathname)) return reply(null, 308, { Location: "/en/" + url.search });
  if (url.pathname === "/tools" || url.pathname === "/tools/") {
    const languages = url.searchParams.getAll("lang");
    if (languages.length !== 1 || languages[0] !== "en") return reply(null, 302, { Location: "/" + url.search });
    url.searchParams.delete("lang");
    return reply(null, 302, { Location: "/en/" + url.search });
  }

  const mount = mountFor(url.pathname);
  const match = mount ?? (rootFiles.has(url.pathname) ? { path: null, upstream: homepage } : null);
  if (!match || /%2f|%5c|%2e/i.test(url.pathname)) return reply("Preview not available", 404);
  if (mount && url.pathname === mount.path.slice(0, -1)) {
    return reply(null, 308, { Location: mount.path + url.search });
  }

  const target = new URL(match.upstream);
  target.pathname = url.pathname;
  target.search = url.search;
  const headers = new Headers();
  for (const name of ["accept", "accept-language", "range", "user-agent"]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  let body;
  if (post) {
    if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) {
      return reply("Origin not allowed", 403);
    }
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return reply("Expected application/json", 415);
    }
    body = await boundedBody(request).catch(() => null);
    if (!body) return reply("Request too large or empty", 413);
    headers.set("content-type", "application/json");
  }
  let result;
  try {
    result = await fetchPreview(target, { method: request.method, headers, body, redirect: "manual", cache: "no-store" });
  } catch {
    return reply("Preview is temporarily unavailable", 502);
  }

  if (result.status >= 300 && result.status < 400 && result.headers.has("location")) {
    const to = new URL(result.headers.get("location"), target);
    if (!post && to.origin === target.origin && (mount ? to.pathname.startsWith(mount.path) : rootFiles.has(to.pathname))) {
      return reply(null, result.status, { Location: to.pathname + to.search + to.hash });
    }
    return reply("Unexpected preview redirect", 502);
  }
  if (result.status >= 500) return reply("Preview is temporarily unavailable", 502);
  if (!head) result = homepageLinks(result, url.pathname);
  const copy = new Headers(result.headers);
  copy.delete("set-cookie");
  copy.delete("clear-site-data");
  copy.set("cache-control", "no-store");
  copy.set("x-robots-tag", "noindex");
  copy.set("x-content-type-options", "nosniff");
  return new Response(head ? null : result.body, { status: result.status, headers: copy });
}

export default { fetch: (request) => routePreview(request) };
