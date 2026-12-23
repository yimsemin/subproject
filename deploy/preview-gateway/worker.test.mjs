import assert from "node:assert/strict";
import { test } from "node:test";
import { routePreview } from "./worker.mjs";

const root = "https://develop.subproject.workers.dev";
const target = "https://develop-finalpptx.subproject.workers.dev";
const reject = () => assert.fail("Unexpected upstream call");
const request = (path, init) => new Request(root + path, init);

test("home and shared assets use only the homepage develop preview", async () => {
  for (const path of ["/", "/en/", "/?lang=en", "/style.css", "/_shared/launcher/v2.js",
    "/_shared/preferences/v1.js", "/_shared/preferences/portal.js"]) {
    const page = await routePreview(request(path), (url) => {
      assert.equal(url.href, "https://develop-grim-subproject.subproject.workers.dev" + path);
      return new Response("homepage preview");
    });
    assert.equal(await page.text(), "homepage preview");
    assert.equal(page.headers.get("x-robots-tag"), "noindex");
  }
  assert.equal((await routePreview(request("/en?x=1"), reject)).headers.get("location"), "/en/?x=1");
  assert.equal((await routePreview(request("/tools/?lang=en&x=1"), reject)).headers.get("location"), "/en/?x=1");
  const moved = await routePreview(request("/?lang=en"), (url) =>
    new Response(null, { status: 302, headers: { Location: "/en/" } }));
  assert.equal(moved.headers.get("location"), "/en/");
  assert.equal((await routePreview(request("/tools/"), reject)).headers.get("location"), "/");
});

test("unavailable paths never fall through to live services", async () => {
  for (const path of ["/blockplanish/", "/pptxish/", "/hwpxish/", "/pptx/%2Felsewhere", "/tools/_unknown/", "/tools/qr/%2fother", "/_shared/unknown.js"]) {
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

test("HWPX runtime uses only the named preview", async () => {
  const response = await routePreview(request("/hwpx/runtime/python_stdlib.zip"), (url) => {
    assert.equal(url.href, "https://develop-keir-finalhwpx.subproject.workers.dev/hwpx/runtime/python_stdlib.zip");
    return new Response("runtime");
  });
  assert.equal(await response.text(), "runtime");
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


test("aggregate tools and BlockPlan remain under their own mounts", async () => {
  for (const path of ["/tools/wakeup/sw.js", "/tools/simple-light/?lang=en", "/tools/videoready/", "/tools/qr/?lang=en", "/tools/qr/encoder.js", "/tools/future-tool/", "/tools/future-tool/assets/script.js?build=1"]) {
    const result = await routePreview(request(path), (url) => {
      assert.equal(url.href, "https://develop-pwns-subproject-tools.subproject.workers.dev" + path);
      return new Response("tool");
    });
    assert.equal(await result.text(), "tool");
  }
  const result = await routePreview(request("/blockplan/topdesign"), (url) => {
    assert.equal(url.href, "https://develop-nick-blockplan.subproject.workers.dev/blockplan/topdesign");
    return new Response("topdesign");
  });
  assert.equal(await result.text(), "topdesign");
});


test("only the exact TrackTXT resolver forwards bounded anonymous JSON POST", async () => {
  const path = "/tools/tracktxt/api/resolve";
  const body = '{"url":"https://open.spotify.com/track/example"}';
  const post = (path, body, headers = {}) =>
    request(path, { method: "POST", body, headers: { "Content-Type": "application/json", ...headers } });
  const result = await routePreview(post(path, body, {
    Cookie: "a=b", Authorization: "Bearer x", Origin: root,
  }), async (url, init) => {
    assert.equal(url.href, "https://develop-hagg-subproject-tracktxt.subproject.workers.dev" + path);
    assert.equal(await init.body.text(), body);
    assert.equal(init.headers.get("content-type"), "application/json");
    for (const key of ["origin", "cookie", "authorization"]) assert.equal(init.headers.get(key), null);
    return Response.json({ ok: true });
  });
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal((await routePreview(post(path + "/", body), reject)).status, 405);
  assert.equal((await routePreview(post(path, body, { Origin: "https://elsewhere.example" }), reject)).status, 403);
  assert.equal((await routePreview(post(path, body, { "Content-Type": "text/plain" }), reject)).status, 415);
  assert.equal((await routePreview(post(path, "x".repeat(24_577)), reject)).status, 413);
  assert.equal((await routePreview(post(path, body), () => Response.redirect(root + path))).status, 502);
});

test("routes Moru without widening the match", async () => {
  const slashless = await routePreview(request("/moru?ref=sample"), () => { throw Error("Unexpected upstream"); });
  assert.equal(slashless.status, 308);
  assert.equal(slashless.headers.get("location"), "/moru/?ref=sample");
  const result = await routePreview(request("/moru/moru.webp?x=1"), (url) => {
    assert.equal(url.href, "https://develop-toby-moru.subproject.workers.dev/moru/moru.webp?x=1");
    return new Response("ok", { headers: { "content-type": "image/webp" } });
  });
  assert.equal(result.status, 200);
  assert.equal((await routePreview(request("/morux/"), () => { throw Error("Unexpected upstream"); })).status, 404);
});

test("new aggregate paths canonicalize without an edit and never fall back to production", async () => {
  const target = "https://develop-pwns-subproject-tools.subproject.workers.dev";
  const slashless = await routePreview(request("/tools/future-tool?lang=en"), reject);
  assert.equal(slashless.headers.get("location"), "/tools/future-tool/?lang=en");
  let calls = 0;
  const unknown = await routePreview(request("/tools/unknown-tool/"), (url) => {
    calls++; assert.equal(url.href, target + "/tools/unknown-tool/");
    return new Response("not built", { status: 404, headers: { "Set-Cookie": "ignored" } });
  });
  assert.equal(calls, 1);
  assert.equal(unknown.status, 404);
  assert.equal(unknown.headers.get("set-cookie"), null);
  assert.equal(unknown.headers.get("x-robots-tag"), "noindex");
  assert.equal((await routePreview(request("/tools/future-tool/", { method: "POST" }), reject)).status, 405);
  assert.equal((await routePreview(request("/tools/future-tool/"), () => Response.redirect("https://subproject.kr/tools/future-tool/"))).status, 502);
  assert.equal((await routePreview(request("/tools/future-tool/"), () => Response.redirect(target + "/tools/other-tool/"))).status, 502);
  const special = await routePreview(request("/tools/tracktxt/"), (url) => {
    assert.equal(url.origin, "https://develop-hagg-subproject-tracktxt.subproject.workers.dev");
    return new Response("independent");
  });
  assert.equal(await special.text(), "independent");
});
