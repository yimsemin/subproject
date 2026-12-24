import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const input = process.argv[2];
assert.ok(input, "Usage: node scripts/check-workers-preview.mjs <site-url>");
const base = new URL(input);
assert.ok(["http:", "https:"].includes(base.protocol), "Use an HTTP(S) preview URL.");
const productionOrigin = "https://subproject.kr";

const cases = [
  ["/", 200, "index.html", "text/html"],
  ["/en/", 200, "en/index.html", "text/html"],
  ["/en/?utm_source=preview&x=1", 200, "en/index.html", "text/html"],
  ["/?lang=fr", 200, "index.html", "text/html"],
  ["/?lang=en&lang=ko", 200, "index.html", "text/html"],
  ["/", 200, "index.html", "text/html"],
  ["/sitemap.xml", 200, "sitemap.xml", "xml"],
  ["/robots.txt", 200, "robots.txt", "text/plain"],
  ["/style.css", 200, "style.css", "text/css"],
  ["/og-image.png", 200, "og-image.png", "image/png"],
  ["/og-image-en.png", 200, "og-image-en.png", "image/png"],
  ["/subproject/language.js", 200, "subproject/language.js", "javascript"],
  ["/subproject/preferences.js", 200, "subproject/preferences.js", "javascript"],
  ["/subproject/preferences.css", 200, "subproject/preferences.css", "text/css"],
  ["/_shared/launcher/v2.css", 200, "_shared/launcher/v2.css", "text/css"],
  ["/_shared/launcher/v2.js", 200, "_shared/launcher/v2.js", "javascript"],
  ["/_shared/launcher/embed-v2.js", 200, "_shared/launcher/embed-v2.js", "javascript"],
  ["/_shared/launcher/v1.css", 200, "_shared/launcher/v1.css", "text/css"],
  ["/_shared/launcher/v1.js", 200, "_shared/launcher/v1.js", "javascript"],
  ["/_shared/launcher/tools-v1.json", 200, "_shared/launcher/tools-v1.json", "application/json"],
  ["/favicon.png", 200, "favicon.png", "image/png"],
  ["/__missing_preview_route__/another/", 404, "404.html", "text/html"],
  ["/localized.mjs", 404, "404.html", "text/html"],
  ["/en/not-a-page/", 404, "404.html", "text/html"],
];

const get = (path, method) => fetch(new URL(path, base), {
  method,
  redirect: "manual",
  signal: AbortSignal.timeout(10_000),
});
const expectedCanonical = `${productionOrigin}/en/`;

for (const [path, status, file, type] of cases) {
  const response = await get(path);
  assert.equal(response.status, status, path);
  assert.ok(response.headers.get("content-type")?.includes(type), `${path}: content type`);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
  assert.ok(response.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), path);
  const body = Buffer.from(await response.arrayBuffer());
  const expected = await readFile(new URL(`../dist-worker/assets/${file}`, import.meta.url));
  if (path === "/robots.txt" && base.origin === productionOrigin) {
    // Cloudflare prepends its policy comments and managed rules to the site's file.
    const managedPrefix = /^(?:#[^\r\n]*\r?\n|\r?\n)*?# BEGIN Cloudflare Managed Content\r?\n[\s\S]*?\n# END Cloudflare Managed Content(?:\r?\n)+/i;
    const siteRules = body.toString("utf8").replace(managedPrefix, "");
    assert.equal(siteRules, expected.toString("utf8"), `${path}: site rules`);
  } else {
    assert.deepEqual(body, expected, `${path}: response body`);
  }
  if (file === "en/index.html") {
    assert.ok(body.includes('<html lang="en">'), path);
    assert.ok(body.includes(`rel="canonical" href="${expectedCanonical}"`), path);
    assert.ok(body.includes(`hreflang="en" href="${expectedCanonical}"`), path);
  } else if (file === "index.html") {
    assert.ok(body.includes('<html lang="ko">'), path);
    assert.ok(body.includes(`hreflang="en" href="${expectedCanonical}"`), path);
  } else if (file === "sitemap.xml") {
    assert.ok(body.includes(`<loc>${expectedCanonical}</loc>`), path);
    assert.ok(!body.includes("?lang="), path);
  }
  console.log(`OK ${status} ${path}`);
}

for (const path of ["/en", "/en/index", "/en/index.html"]) {
  const response = await get(`${path}?x=one&x=two`);
  assert.ok([301, 307, 308].includes(response.status), path);
  const location = new URL(response.headers.get("location"), base);
  assert.equal(location.pathname + location.search, "/en/?x=one&x=two", path);
  console.log(`OK ${path} → /en/`);
}

for (const path of ["/", "/tools"]) {
  const response = await get(`${path}?utm_source=preview&lang=en&x=one&x=two`);
  assert.equal(response.status, 302, path);
  const location = new URL(response.headers.get("location"), base);
  assert.equal(location.origin, base.origin, path);
  assert.equal(location.pathname + location.search, "/en/?utm_source=preview&x=one&x=two", path);
  assert.equal(response.headers.get("cache-control"), "no-store", path);
  console.log(`OK ${path}?lang=en → /en/ with other parameters preserved`);
}

for (const path of ["/pptx", "/hwpx", "/blockplan", "/estipdf", "/uthabiti"]) {
  const query = "?lang=en&tag=1&tag=2";
  for (const method of ["GET", "HEAD"]) {
    const response = await get(path + query, method);
    assert.equal(response.status, 307, `${method} ${path}`);
    assert.equal(response.headers.get("location"), `${path}/${query}`);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  const neighbor = await get(`${path}-neighbor/`);
  assert.equal(neighbor.status, 404, `${path}-neighbor/`);
  console.log(`OK ${path} normalizes only the exact mount root`);
}

const head = await get("/en/", "HEAD");
assert.equal(head.status, 200);
assert.equal(await head.text(), "");
console.log("OK HEAD /en/");
