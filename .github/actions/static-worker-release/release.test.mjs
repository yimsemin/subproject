import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { channelFor, configFor, pack, runtimeChanged, targetFor, verify } from "./package.mjs";
import { check, inBatches, promoteVerified } from "./publish.mjs";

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
  for (const file of ["buildPages.js", "build.js", "build.mjs", "site-files.mjs"]) assert(runtimeChanged(["scripts/" + file]));
  assert(runtimeChanged(["icon.svg"]));
  assert(!runtimeChanged(["scripts/serve.mjs", "scripts/engine.mjs", "scripts/test.js", "tests/build.mjs"]));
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

const sourceApps = {
  "yimsemin/_finalpptx": ["favicon.ico", "LICENSE", "vendor/jszip.min.js", "vendor/jszip.LICENSE.markdown",
    "vendor/dv-decoder/build.sh", "vendor/dv-decoder/COPYING.LGPLv2.1", "vendor/dv-decoder/COPYRIGHT.musl",
    "vendor/dv-decoder/dvdecoder.c", "vendor/dv-decoder/LICENSE.emscripten", "vendor/mediabunny/LICENSE",
    "vendor/mediabunny/LICENSE.aac-encoder"],
  "yimsemin/_finalhwpx": ["src/ops.py", "src/worker.js", "src/wheels.js", "runtime/pyodide.mjs", "runtime/pyodide.asm.mjs",
    "runtime/pyodide.asm.wasm", "runtime/python_stdlib.zip", "runtime/pyodide-lock.json",
    "vendor/wheels/lxml-6.1-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
    "vendor/wheels/pillow-12.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
    "vendor/wheels/python_hwpx-7.0-py3-none-any.whl"],
};

function packedApp(t, repo) {
  const root = mkdtempSync(join(tmpdir(), "source-app-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = ["index.html", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "src/styles.css", "src/app.js", ...sourceApps[repo]];
  const index = '<link href="src/styles.css?v=1"><a href="#top"></a><a href="https://example.com/x.js"></a>' +
    '<script src="./src/app.js"></script>';
  const write = (dir, file, content = file === "index.html" ? index : file) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };
  for (const file of files) write(join(root, "dist"), file);
  const target = targetFor(repo);
  const sha = "b".repeat(40);
  const out = join(root, "package");
  const probes = pack(out, join(root, "dist"), target, sha);
  const app = join(out, "assets", target.slug);
  return {
    files, probes, target,
    check: () => verify(out, target, sha),
    add: (file, content) => write(app, file, content),
    remove: (file) => rmSync(join(app, file)),
  };
}

for (const repo of Object.keys(sourceApps)) {
  test(repo + " follows the shared asset rules", (t) => {
    const { files, probes, target, check, add, remove } = packedApp(t, repo);
    const expected = files.map((file) => target.mount + (file === "index.html" ? "" : file));
    assert.deepEqual([...probes.keys()].sort(), expected.sort());
    for (const file of ["icon.svg", "LICENSE", "src/added.js", "src/parts/added.css", "vendor/added/LICENSE"]) {
      add(file);
      assert(check().has(target.mount + file));
    }
    add("src/help.html");
    add("src/parts/index.html");
    assert(check().has(target.mount + "src/help") && check().has(target.mount + "src/parts/"));
    for (const file of ["report.json", "notes.md", "app.js", "robots.txt", "src/robots.txt", "private.zip", "other.whl",
      "docs/guide.md", "tests/app.js", "src/sample.hwpx", "src/sample.pptx", "src/data.zip", "vendor/tool.exe"]) {
      add(file);
      assert.throws(check, /Unexpected static asset/, file);
      remove(file);
    }
    for (const file of ["CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "src/styles.css", "src/app.js"]) {
      remove(file);
      assert.throws(check, /Missing static asset/, file);
      add(file);
    }
    check();
  });
}

test("HWPX runtime files are complete, unique, and limited to their folders", (t) => {
  const { check, add, remove } = packedApp(t, "yimsemin/_finalhwpx");
  for (const file of sourceApps["yimsemin/_finalhwpx"].filter((name) => !name.startsWith("src/"))) {
    remove(file);
    assert.throws(check, /Expected one static asset/, file);
    add(file);
  }
  add("vendor/wheels/python_hwpx-8.0-py3-none-any.whl");
  assert.throws(check, /found 2/);
  remove("vendor/wheels/python_hwpx-8.0-py3-none-any.whl");
  for (const file of ["runtime/tool.py", "vendor/tool.py", "runtime/other.zip", "src/lxml-6.1.whl", "vendor/lxml-6.1.whl"]) {
    add(file);
    assert.throws(check, /Unexpected static asset/, file);
    remove(file);
  }
  add("src/parts/helper.py");
  check();
});

test("a repository-owned config adds Worker sources, files, and channel settings without widening the target", (t) => {
  const root = mkdtempSync(join(tmpdir(), "own-config-release-"));
  const cwd = process.cwd();
  t.after(() => { process.chdir(cwd); rmSync(root, { recursive: true, force: true }); });
  process.chdir(root);
  const write = (file, content = file) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  const own = {
    repository: "yimsemin/sample", worker: "sample", mount: "/tools/sample/", preview: "https://develop-sample.subproject.workers.dev",
    sources: ["worker/index.js"], wrangler: { main: "worker/index.js" }, assets: { binding: "ASSETS" },
    runtime: [/^worker\//], configFile: "scripts/release.config.mjs", forbidden: [/admin/], required: [/^font\.woff2$/],
    headers: { paths: ["/tools/sample/*"], match: [/Content-Security-Policy:/] }, queries: ["?lang=en"],
    channels: { preview: { wrangler: { main: "worker/index.js", vars: { CHANNEL: "develop" } } } },
  };
  const env = (repo) => ({ GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main", GITHUB_REPOSITORY: repo });
  assert.equal(channelFor(env("yimsemin/sample"), own), "production");
  assert.equal(channelFor(env("fork/sample"), own), null);
  assert.throws(() => targetFor("fork/sample", own));
  const target = targetFor("yimsemin/sample", own, "production");
  assert.equal(configFor(target).vars, undefined);
  assert.equal(configFor(targetFor("yimsemin/sample", own, "preview")).vars.CHANNEL, "develop");
  assert.throws(() => configFor({ ...target, wrangler: { routes: ["example.com/*"] } }), /Unsupported Wrangler setting/);
  assert(runtimeChanged(["worker/index.js"], target) && runtimeChanged(["scripts/release.config.mjs"], target));
  assert(!runtimeChanged(["worker/index.js"]));

  write("worker/index.js");
  write("dist/_headers", "/tools/sample/*\n  Content-Security-Policy: default-src 'self'\n");
  write("dist/tools/sample/index.html", '<script src="/tools/sample/app.js"></script><link href="/tools/sample/app.css">');
  for (const file of ["app.js", "app.css", "font.woff2"]) write("dist/tools/sample/" + file);
  const sha = "d".repeat(40);
  const probes = pack(join(root, "out"), "dist", target, sha);
  assert.deepEqual([...probes.keys()].sort(), ["", "?lang=en", "app.css", "app.js", "font.woff2"].map((p) => target.mount + p).sort());
  const rejects = (file, error, content) => {
    write("out/" + file, content);
    assert.throws(() => verify(join(root, "out"), target, sha), error, file);
    rmSync(join(root, "out", file));
  };
  rejects("worker/secret.js", /Unexpected package file/);
  rejects("assets/other/index.html", /Unexpected package file/);
  rejects("assets/tools/sample/admin.html", /Unexpected static asset/);
});

test("a repository's own settings can start from the shared rules", () => {
  const own = { ...targetFor("yimsemin/_finalpptx"), repository: "yimsemin/sample" };
  for (const key of ["root", "folders", "required"]) delete own[key];
  const listed = targetFor("yimsemin/_finalpptx");
  const target = targetFor("yimsemin/sample", own);
  assert.deepEqual([target.root, target.folders, target.required], [listed.root, listed.folders, listed.required]);
  assert.deepEqual(targetFor("yimsemin/sample", { ...own, folders: ["src"] }).folders, ["src"]);
  assert.throws(() => targetFor("yimsemin/sample", { ...own, preset: "unknown" }), /Unknown preset/);
});

test("PPTX rejects HWPX-only locations and types", (t) => {
  const { check, add, remove } = packedApp(t, "yimsemin/_finalpptx");
  for (const file of ["runtime/pyodide.mjs", "src/ops.py", "vendor/wheels/lxml-6.1.whl"]) {
    add(file);
    assert.throws(check, /Unexpected static asset/, file);
    remove(file);
  }
});

test("a build for another mount path is rejected", (t) => {
  const { check, add } = packedApp(t, "yimsemin/_finalpptx");
  add("index.html", '<link href="/assets/app.css"><script src="/assets/app.js"></script>');
  assert.throws(check, /outside \/pptx\//);
});

test("a check waits for the new response and reports the last one on failure", async (t) => {
  let requests = 0;
  const server = createServer((_, response) => response.end(++requests < 4 ? "old" : "new")).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const isNew = (response, body) => response.ok && body.toString() === "new";
  await assert.rejects(check(url, isNew, { attempts: 2, delay: 1 }), /after 2 attempts; last response: HTTP 200, body sha256 [a-f0-9]{12}$/);
  await check(url, isNew, { attempts: 3, delay: 1 });
  assert.equal(requests, 4);
});

test("batched checks all run, stay within the limit, and report a failure", async () => {
  let running = 0, peak = 0, done = 0;
  const task = async () => {
    peak = Math.max(peak, ++running);
    await new Promise((resolve) => setImmediate(resolve));
    running--;
    done++;
  };
  await inBatches(Array(20).fill(task), 4);
  assert.deepEqual([done, peak], [20, 4]);
  await assert.rejects(inBatches([task, async () => { throw Error("mismatch"); }, task], 2), /mismatch/);
});
