import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const input = process.argv[2];
assert.ok(input, "Usage: node scripts/check-workers-preview.mjs <preview-url>");
const base = new URL(input);
assert.ok(["http:", "https:"].includes(base.protocol), "Use an HTTP(S) preview URL.");

const cases = [
  ["/", 200, "index.html", "text/html"],
  ["/en/", 200, "en/index.html", "text/html"],
  ["/en/?utm_source=preview", 200, "en/index.html", "text/html"],
  ["/sitemap.xml", 200, "sitemap.xml", "xml"],
  ["/robots.txt", 200, "robots.txt", "text/plain"],
  ["/style.css", 200, "style.css", "text/css"],
  ["/favicon.png", 200, "favicon.png", "image/png"],
  ["/__missing_preview_route__/another/", 404, "404.html", "text/html"],
];

for (const [path, status, file, type] of cases) {
  const response = await fetch(new URL(path, base), {
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, status, path);
  assert.ok(response.headers.get("content-type")?.includes(type), `${path}: content type`);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
  assert.ok(response.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), path);
  const expected = await readFile(new URL(`../dist/${file}`, import.meta.url));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, `${path}: response body`);
  console.log(`OK ${status} ${path}`);
}

const english = await fetch(new URL("/en?utm_source=preview", base), {
  redirect: "manual",
  signal: AbortSignal.timeout(10_000),
});
assert.ok([301, 302, 307, 308].includes(english.status), "/en should redirect");
assert.equal(
  new URL(english.headers.get("location"), base).href,
  new URL("/en/?utm_source=preview", base).href,
);
console.log("OK /en redirects to /en/ and preserves the query");
