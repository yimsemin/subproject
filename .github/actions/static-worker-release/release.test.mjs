import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { channelFor, pack, runtimeChanged, targetFor, verify } from "./package.mjs";
import { promoteVerified } from "./publish.mjs";

test("release event, branch, and repository are required", () => {
  const event = (e, branch, repo = "yimsemin/estiPDF") =>
    channelFor({ GITHUB_EVENT_NAME: e, GITHUB_REF: "refs/heads/" + branch, GITHUB_REPOSITORY: repo });
  assert.equal(event("push", "main"), "production");
  assert.equal(event("workflow_dispatch", "develop"), "preview");
  assert.equal(event("push", "develop"), null);
  assert.equal(event("pull_request", "main"), null);
  assert.equal(event("push", "main", "other/estipdf"), null);
  assert(!runtimeChanged(["docs/deployment-addresses.md", "README.md"]));
  assert(runtimeChanged(["public/_headers"]));
  assert(runtimeChanged(["vite.config.ts"]));
});

test("EstiPDF route headers remain scoped, and route changes are rejected", () => {
  const top = mkdtempSync(join(tmpdir(), "static-release-"));
  try {
    const dist = join(top, "dist");
    const out = join(top, "out");
    mkdirSync(join(dist, "assets"), { recursive: true });
    const write = (p, content) => writeFileSync(join(dist, p), content);
    write("index.html", '<script src="/estipdf/assets/app.js"></script><link href="/estipdf/assets/app.css">');
    write("assets/app.js", "");
    write("assets/app.css", "");
    write("ai-guide.md", "");
    write("robots.txt", "");
    write("_headers", "/*\n  Content-Security-Policy: connect-src https://docs.google.com\n  Referrer-Policy: no-referrer\n  X-Robots-Tag: noindex\n");
    const target = targetFor("yimsemin/estiPDF");
    const sha = "a".repeat(40);
    const probes = pack(out, dist, target, sha);
    assert(probes.has("/estipdf/?tool=setup"));
    assert(!probes.has("/robots.txt"));
    assert.throws(() => verify(out, target, "b".repeat(40)));
    assert.throws(() => verify(out, targetFor("yimsemin/blockplan"), sha));
    writeFileSync(join(out, "wrangler.release.json"), '{"routes":["example.com/*"]}');
    assert.throws(() => verify(out, target, sha));
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

test("failed, stale, or replaced candidates cannot take or retake traffic", async () => {
  const before = "11111111-1111-4111-8111-111111111111";
  const next = "22222222-2222-4222-8222-222222222222";
  let active = before;
  const calls = [];
  const ops = {
    current: () => active,
    upload: () => next,
    candidateCheck: () => {},
    liveCheck: () => {},
    latest: () => true,
    activate: (v) => { calls.push(v); active = v; },
  };
  assert.equal(await promoteVerified({ ...ops, latest: () => false }), "superseded");
  await assert.rejects(promoteVerified({ ...ops, candidateCheck: () => { throw Error("bad candidate"); } }), /bad candidate/);
  assert.deepEqual(calls, []);
  await assert.rejects(promoteVerified({ ...ops, liveCheck: () => { throw Error("bad live"); } }), /bad live/);
  assert.deepEqual(calls, [next, before]);
  await assert.rejects(promoteVerified({
    ...ops, liveCheck: () => { active = "external"; throw Error("bad live"); },
  }), /bad live/);
  assert.deepEqual(calls, [next, before, next]);
  assert.equal(active, "external");
});

test("HWPX probes the entire runtime and excludes unrelated files", t => {
  const root = mkdtempSync(join(tmpdir(), "hwpx-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dist = join(root, "dist");
  const out = join(root, "package");
  for (const dir of ["src", "runtime", "vendor/wheels"]) mkdirSync(join(dist, dir), { recursive: true });
  for (const file of ["index.html", "THIRD_PARTY_NOTICES.md", "src/app.js", "src/app.css", "src/series.css",
    "src/ops.py", "src/worker.js", "src/wheels.js", "runtime/pyodide.mjs", "runtime/pyodide.asm.mjs",
    "runtime/pyodide.asm.wasm", "runtime/python_stdlib.zip", "runtime/pyodide-lock.json",
    "vendor/wheels/lxml-6.1-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
    "vendor/wheels/pillow-12.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
    "vendor/wheels/python_hwpx-7.0-py3-none-any.whl"]) writeFileSync(join(dist, file), file);
  const target = targetFor("yimsemin/_finalhwpx");
  const sha = "b".repeat(40);
  const probes = pack(out, dist, target, sha);
  assert.equal(probes.size, 16);
  assert(probes.has("/hwpx/runtime/python_stdlib.zip"));
  const app = join(out, "assets/hwpx");
  for (const name of ["private.zip", "src/other.py", "report.json", "other.whl", "vendor/wheels/python_hwpx-8-py3-none-any.whl"]) {
    writeFileSync(join(app, name), "");
    assert.throws(() => verify(out, target, sha), /Unexpected HWPX asset/);
    rmSync(join(app, name));
  }
  rmSync(join(app, "src/ops.py"));
  assert.throws(() => verify(out, target, sha), /Incomplete HWPX package/);
});
