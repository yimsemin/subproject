import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import worker from "../src/worker.mjs";

const origin = "https://subproject.kr";
const request = (path, method = "GET") => new Request(`${origin}${path}`, { method });
const env = {
  ASSETS: { fetch: (req) => new Response("assets", { headers: { "Test-Asset-URL": req.url } }) },
};

test("only one explicit English language parameter overrides the static root", async () => {
  const response = worker.fetch(request("/?lang=en&utm_source=sample"), env);
  assert.equal(response.headers.get("Content-Language"), "en");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(await response.text(), /<html lang="en">/);
  for (const path of ["/", "/?lang=ko", "/?lang=en&lang=ko", "/?lang=EN", "/robots.txt?lang=en"]) {
    const candidate = worker.fetch(request(path), env);
    assert.equal(candidate.headers.get("Test-Asset-URL"), `${origin}${path}`);
  }
  const head = worker.fetch(request("/?lang=en", "HEAD"), env);
  assert.equal(await head.text(), "");
  assert.equal(head.headers.get("Content-Language"), "en");
});

test("legacy English paths redirect only safe methods and preserve other query parameters", () => {
  for (const path of ["/en", "/en/", "/en/index", "/en/index.html"]) {
    const response = worker.fetch(request(`${path}?lang=ko&tag=1&tag=2`), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/?lang=en&tag=1&tag=2");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(worker.fetch(request("/en/?tag=1", "POST"), env).headers.get("Test-Asset-URL"),
    `${origin}/en/?tag=1`);
  assert.equal(worker.fetch(request("/en/another"), env).headers.get("Test-Asset-URL"),
    `${origin}/en/another`);
});

test("only exact mount roots get a temporary slash-preserving redirect", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  for (const path of ["/pptx", "/blockplan", "/estipdf", "/uthabiti", "/moru"]) {
    assert.ok(config.assets.run_worker_first.includes(path), "Asset routing must invoke the Worker for " + path);
    for (const method of ["GET", "HEAD"]) {
      const response = worker.fetch(request(`${path}?lang=en&x=1&x=2`, method), env);
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("Location"), `${path}/?lang=en&x=1&x=2`);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
    }
    for (const adjacent of [`${path}/`, `${path}-next`, `${path}/app.js`]) {
      assert.equal(worker.fetch(request(adjacent), env).headers.get("Test-Asset-URL"), `${origin}${adjacent}`);
    }
    assert.equal(worker.fetch(request(path, "POST"), env).headers.get("Test-Asset-URL"), `${origin}${path}`);
  }
});

test("portfolio links pass English only to opted-in bilingual tools", async () => {
  function links(html) {
    const rows = html.match(/<li class="project"[\s\S]*?<\/li>\n/g);
    return new Set(rows.flatMap((row) => [...row.matchAll(/href="([^"]+)"/g)].map((match) => match[1])));
  }
  const ko = links(await readFile("dist-worker/assets/index.html", "utf8"));
  const en = links(await worker.fetch(request("/?lang=en"), env).text());
  const bilingual = ["wakeup", "simple-light", "videoready", "qr"].map((id) => `${origin}/tools/${id}/`);
  for (const link of bilingual) {
    assert.ok(ko.has(link), link);
    assert.ok(en.delete(`${link}?lang=en`), link);
    ko.delete(link);
  }
  const uthabiti = `${origin}/uthabiti/`;
  assert.ok(ko.delete(uthabiti), "Uthabiti uses its canonical URL in Korean");
  assert.ok(en.delete(`${uthabiti}?lang=en`), "Uthabiti carries English from the English catalog");
  assert.ok(ko.has(`${origin}/pptx/`), "PPTX is not opted in");
  assert.ok(ko.has(`${origin}/tools/tracktxt/`), "TrackTXT is not opted in");
  assert.deepEqual(en, ko, "all other project links must remain unchanged");
});

test("robots restricts only mounted EstiPDF and grants a single exact guide exception", async () => {
  const expected = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /estipdf/",
    "",
    "User-agent: ChatGPT-User",
    "User-agent: Claude-User",
    "User-agent: Perplexity-User",
    "User-agent: Meta-ExternalFetcher",
    "Allow: /",
    "Disallow: /estipdf/",
    "Allow: /estipdf/ai-guide.md$",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
  for (const file of ["dist/robots.txt", "dist-worker/assets/robots.txt"]) {
    assert.equal(await readFile(file, "utf8"), expected, file);
  }
});

test("the old bare tools index goes home, not the individual mounts", () => {
  for (const method of ["GET", "HEAD"]) {
    const response = worker.fetch(request("/tools?lang=en&tag=a&tag=b", method), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/?lang=en&tag=a&tag=b");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  const app = "/tools/wakeup/";
  assert.equal(worker.fetch(request(app), env).headers.get("Test-Asset-URL"), origin + app);
  assert.equal(worker.fetch(request("/tools", "POST"), env).headers.get("Test-Asset-URL"), origin + "/tools");
});
