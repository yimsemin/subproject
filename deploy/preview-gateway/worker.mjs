const host = "develop.subproject.workers.dev";
const routes = [
  { path: "/pptx/", upstream: "https://develop-finalpptx.subproject.workers.dev" },
  { path: "/uthabiti/", upstream: "https://develop-dwam-uthabiti.subproject.workers.dev" },
];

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
  if (request.method !== "GET" && !head) {
    return reply("Method not allowed", 405, { Allow: "GET, HEAD" });
  }
  if (url.pathname === "/") {
    return reply(
      '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>subProject 미리보기</title><main><h1>subProject 미리보기</h1><ul><li><a href="/pptx/">_최종.pptx</a></li><li><a href="/uthabiti/">Uthabiti</a></li></ul><a href="https://subproject.kr/">정식 사이트</a></main>',
      200,
      { "Content-Type": "text/html; charset=utf-8" },
    );
  }

  const match = routes.find(({ path }) => url.pathname === path.slice(0, -1) || url.pathname.startsWith(path));
  if (!match || /%2f|%5c|%2e/i.test(url.pathname)) return reply("Preview not available", 404);
  if (url.pathname === match.path.slice(0, -1)) {
    return reply(null, 308, { Location: match.path + url.search });
  }

  const target = new URL(match.upstream);
  target.pathname = url.pathname;
  target.search = url.search;
  const headers = new Headers();
  for (const name of ["accept", "accept-language", "range", "user-agent"]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  let result;
  try {
    result = await fetchPreview(target, { method: request.method, headers, redirect: "manual", cache: "no-store" });
  } catch {
    return reply("Preview is temporarily unavailable", 502);
  }

  if (result.status >= 300 && result.status < 400 && result.headers.has("location")) {
    const to = new URL(result.headers.get("location"), target);
    if (to.origin === target.origin && to.pathname.startsWith(match.path)) {
      return reply(null, result.status, { Location: to.pathname + to.search + to.hash });
    }
    return reply("Unexpected preview redirect", 502);
  }
  if (result.status >= 500) return reply("Preview is temporarily unavailable", 502);
  const copy = new Headers(result.headers);
  copy.delete("set-cookie");
  copy.delete("clear-site-data");
  copy.set("cache-control", "no-store");
  copy.set("x-robots-tag", "noindex");
  copy.set("x-content-type-options", "nosniff");
  return new Response(head ? null : result.body, { status: result.status, headers: copy });
}

export default { fetch: (request) => routePreview(request) };
