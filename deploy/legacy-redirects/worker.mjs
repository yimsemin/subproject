import discovery from "./tracktxt-discovery.mjs";
import { PPTX_PUBLIC_PATHS } from "./pptx-public-paths.mjs";

export const EARLIEST_START = Date.parse("2026-12-05T15:00:00Z");
export const TRACKTXT_CUTOFF = Date.parse("2026-12-06T15:00:00Z");
export const WEBSITE_CUTOFF = Date.parse("2026-12-31T15:00:00Z");
const APEX = "https://subproject.kr";
const TRACKTXT_PATH = "/tools/tracktxt/api/resolve";
const TRACKTXT_HOST = "tracktxt.subproject.kr";
const LEGACY_DISCOVERY = '</llms.txt>; rel="describedby"; type="text/markdown"';

const main = (path) => new Map([["/", path], ["/index.html", path]]);
const mapping = (path, entries) => new Map([...main(path), ...entries]);
const sites = new Map([
  ["simple-light.subproject.kr", mapping("/tools/simple-light/", [
    ["/en", "/tools/simple-light/"], ["/en/", "/tools/simple-light/"], ["/en/index.html", "/tools/simple-light/"],
  ])],
  ["wakeup.subproject.kr", main("/tools/wakeup/")],
  ["videoready.subproject.kr", main("/tools/videoready/")],
  ["pptx.subproject.kr", mapping("/pptx/", PPTX_PUBLIC_PATHS.map((path) => [path, "/pptx" + path]))],
  ["blockplan.subproject.kr", mapping("/blockplan/", [
    ["/topdesign", "/blockplan/topdesign"], ["/topdesign/", "/blockplan/topdesign"],
    ["/topdesign.html", "/blockplan/topdesign"],
  ])],
  ["estipdf.subproject.kr", mapping("/estipdf/", [
    ["/ai-guide.md", "/estipdf/ai-guide.md"],
  ])],
  [TRACKTXT_HOST, main("/tools/tracktxt/")],
  ["uthabiti.subproject.kr", main("/uthabiti/")],
]);

const safe = (request) => request.method === "GET" || request.method === "HEAD";
function reply(request, status, body, extras = {}) {
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store",
      "x-robots-tag": "noindex", ...extras },
  });
}
const notFound = (request) => reply(request, 404, "Not Found");
const apiGone = (request) => reply(request, 410, JSON.stringify({
  error: "legacy_api_retired", endpoint: APEX + TRACKTXT_PATH,
}), { "content-type": "application/json; charset=utf-8" });

function englishSearch(url) {
  const explicit = url.searchParams.get("lang");
  // Match the old Simple Light UI: the first explicit supported language overrides /en/.
  const language = explicit === "ko" ? "ko" : "en";
  if (url.searchParams.getAll("lang").length === 1 && explicit === language) return url.search;
  const fields = url.search ? url.search.slice(1).split("&") : [];
  const otherFields = fields.filter((field) => !new URLSearchParams(field).has("lang"));
  return "?" + [...otherFields, "lang=" + language].join("&");
}

async function tracktxt(request, url, binding) {
  if (request.method !== "GET" && request.method !== "POST") {
    return reply(request, 405, JSON.stringify({error:{code:"METHOD_NOT_ALLOWED",message:"GET 또는 POST 요청만 지원합니다."}}),
      {allow:"GET, POST", "content-type":"application/json; charset=utf-8",
        link:LEGACY_DISCOVERY, "x-content-type-options":"nosniff"});
  }
  const headers = new Headers();
  for (const key of ["accept", "content-type", "content-length"]) {
    const value = request.headers.get(key);
    if (value !== null) headers.set(key, value);
  }
  // A service binding calls the exact mounted Worker, not public same-zone fetch.
  const target = APEX + TRACKTXT_PATH + url.search;
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method === "POST") Object.assign(init, { body: request.body, duplex: "half" });
  try {
    const response = await binding.fetch(new Request(target, init));
    if (response.status >= 300 && response.status < 400) {
      return reply(request, 502, "Unexpected upstream redirect");
    }
    const outward = new Headers();
    for (const key of ["content-type", "allow", "x-tracktxt-cache", "retry-after"]) {
      const value = response.headers.get(key);
      if (value !== null) outward.set(key, value);
    }
    outward.set("Link", LEGACY_DISCOVERY);
    outward.set("X-Content-Type-Options", "nosniff");
    outward.set("Cache-Control", "no-store");
    outward.set("X-Robots-Tag", "noindex");
    return new Response(response.body, { status: response.status, headers: outward });
  } catch {
    return reply(request, 502, "TrackTXT compatibility endpoint unavailable");
  }
}

export function handleLegacy(request, env, now = Date.now()) {
  const url = new URL(request.url);
  const site = url.protocol === "https:" && sites.get(url.host);
  if (!site || now < EARLIEST_START) return notFound(request);
  if (url.host === TRACKTXT_HOST) {
    if (url.pathname === "/api/resolve") {
      if (now >= TRACKTXT_CUTOFF) return apiGone(request);
      return tracktxt(request, url, env.TRACKTXT);
    }
    if (Object.hasOwn(discovery, url.pathname)) {
      if (!safe(request)) return notFound(request);
      if (now >= TRACKTXT_CUTOFF) return apiGone(request);
      const [type, body] = discovery[url.pathname];
      return reply(request, 200, body, { "content-type": type });
    }
  }
  const path = site.get(url.pathname);
  if (!path || !safe(request)) return notFound(request);
  if (now >= WEBSITE_CUTOFF) return reply(request, 410, "This legacy website has been retired.");
  const search = url.host === "simple-light.subproject.kr" && url.pathname.startsWith("/en")
    ? englishSearch(url) : url.search;
  // No fragment in Location: user agents inherit the old fragment during redirect.
  return reply(request, 307, null, {
    location: APEX + path + search,
    ...(url.host === "estipdf.subproject.kr" ? { "referrer-policy":"no-referrer" } : {}),
  });
}

export default { fetch: (request, env) => handleLegacy(request, env) };
