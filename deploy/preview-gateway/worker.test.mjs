import assert from "node:assert/strict";
import { test } from "node:test";
import { routePreview } from "./worker.mjs";

const root = "https://develop.subproject.workers.dev";
const target = "https://develop-finalpptx.subproject.workers.dev";
const reject = () => assert.fail("Unexpected upstream call");
const request = (path, init) => new Request(root + path, init);

test("home shows the available preview without calling an upstream", async () => {
  const page = await routePreview(request("/"), reject);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-robots-tag"), "noindex");
  assert.match(await page.text(), /href="\/pptx\//);
});

test("unavailable paths never fall through to live services", async () => {
  for (const path of ["/blockplan/", "/pptxish/", "/pptx/%2Felsewhere", "/tools/wakeup/"]) {
    assert.equal((await routePreview(request(path), reject)).status, 404);
  }
  assert.equal((await routePreview(new Request("https://subproject.kr/pptx/"), reject)).status, 404);
  assert.equal((await routePreview(request("/pptx/", { method: "POST" }), reject)).status, 405);
});

test("canonical path keeps the query on the common hostname", async () => {
  const response = await routePreview(request("/pptx?lang=en&arg=1&arg=2"), reject);
  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "/pptx/?lang=en&arg=1&arg=2");
});

test("PPTX assets are forwarded only to the named develop deployment without credentials", async () => {
  const headers = { Cookie: "s=secret", Authorization: "Bearer x", Range: "bytes=0-1" };
  const response = await routePreview(request("/pptx/src/app.js?x=1&x=2", { headers }), (url, init) => {
    assert.equal(url.href, target + "/pptx/src/app.js?x=1&x=2");
    assert.equal(init.headers.get("range"), "bytes=0-1");
    assert.equal(init.headers.get("cookie"), null);
    assert.equal(init.headers.get("authorization"), null);
    return new Response("ok", { headers: { "Set-Cookie": "unexpected=1", "Content-Type": "text/javascript" } });
  });
  assert.equal(await response.text(), "ok");
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("content-type"), "text/javascript");
});

test("only same-preview redirects stay under the mounted path", async () => {
  const redirect = (location) => () => Response.redirect(location);
  assert.equal(
    (await routePreview(request("/pptx/src/"), redirect(target + "/pptx/new.js"))).headers.get("location"),
    "/pptx/new.js",
  );
  assert.equal((await routePreview(request("/pptx/"), redirect("https://subproject.kr/"))).status, 502);
  assert.equal((await routePreview(request("/pptx/"), redirect(target + "/outside"))).status, 502);
});

test("failed previews fail closed and HEAD has no body", async () => {
  assert.equal((await routePreview(request("/pptx/"), () => { throw new Error("down"); })).status, 502);
  const head = await routePreview(request("/pptx/", { method: "HEAD" }), (url, init) => {
    assert.equal(init.method, "HEAD");
    return new Response("unexpected body");
  });
  assert.equal(await head.text(), "");
});

test("Uthabiti uses only its public develop Preview and keeps the mounted URL", async () => {
  const r = await routePreview(request("/uthabiti/?lang=en"), (url, init) => {
    assert.equal(url.href, "https://develop-dwam-uthabiti.subproject.workers.dev/uthabiti/?lang=en");
    assert.equal(init.method, "GET");
    return new Response("Uthabiti");
  });
  assert.equal(await r.text(), "Uthabiti");
  assert.equal((await routePreview(request("/uthabiti/enka-api/uid/invalid", { method: "POST" }), reject)).status, 405);
});
