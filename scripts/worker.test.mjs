import assert from "node:assert/strict";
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

test("only exact mount roots get a temporary slash-preserving redirect", () => {
  for (const path of ["/tools", "/pptx"]) {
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
