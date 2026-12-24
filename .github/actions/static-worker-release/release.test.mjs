import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { channelFor, checkShared, configFor, pack, runtimeChanged, targetFor, verify } from "./package.mjs";
import { localizePages } from "../../../shared/language/build.mjs";
import { appPage, englishPage, shareImage } from "../../../shared/search/fixture.mjs";
import { check, inBatches, promoteVerified } from "./publish.mjs";

test("release event, branch, and repository are required", () => {
  const event = (e, branch, repo = "yimsemin/Sample") =>
    channelFor({ GITHUB_EVENT_NAME: e, GITHUB_REF: "refs/heads/" + branch, GITHUB_REPOSITORY: repo }, { repository: "yimsemin/sample" });
  assert.equal(event("push", "main"), "production");
  assert.equal(event("workflow_dispatch", "develop"), "preview");
  assert.equal(event("push", "develop"), null);
  assert.equal(event("pull_request", "main"), null);
  assert.equal(event("push", "main", "other/sample"), null);
  assert(!runtimeChanged(["docs/deployment-addresses.md", "README.md"]));
  assert(runtimeChanged(["public/_headers"]));
  assert(runtimeChanged(["vite.config.ts"]));
  for (const file of ["buildPages.js", "build.js", "build.mjs", "site-files.mjs"]) assert(runtimeChanged(["scripts/" + file]));
  assert(runtimeChanged(["icon.svg"]));
  assert(!runtimeChanged(["scripts/serve.mjs", "scripts/engine.mjs", "scripts/test.js", "tests/build.mjs"]));
});

// Writes a built app that meets the shared standard, with the language pages of an app that has them.
function build(dist, mount, { files = [], page, english = false } = {}) {
  for (const file of files) {
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), file);
  }
  const root = "https://subproject.kr" + mount;
  writeFileSync(join(dist, "index.html"), appPage(root, page));
  writeFileSync(join(dist, "og-image.png"), shareImage());
  if (english) writeFileSync(join(dist, "og-image-en.png"), shareImage());
  localizePages({ dist, url: root, pages: english ? { en: englishPage } : {} });
}
const ownPage = { head: '<link rel="stylesheet" href="src/app.css" />\n', body: '<script src="src/app.js"></script>\n' };

test("the shared response headers are added, and a package for other settings is rejected", (t) => {
  const top = mkdtempSync(join(tmpdir(), "static-release-"));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const dist = join(top, "dist");
  const out = join(top, "out");
  build(dist, "/sample/", { files: ["src/app.js", "src/app.css", "guide.md"], page: ownPage });
  const own = {
    repository: "yimsemin/sample", worker: "sample", mount: "/sample/", preview: "https://develop-sample.subproject.workers.dev",
    languages: ["ko"], required: [/^guide\.md$/], queries: ["?tool=setup"],
    security: { csp: { "connect-src": ["https://docs.google.com"] }, headers: { "Referrer-Policy": "no-referrer" } },
  };
  const target = targetFor(own.repository, own);
  const sha = "a".repeat(40);
  const probes = pack(out, dist, target, sha);
  assert(probes.has("/sample/?tool=setup"));
  const headers = readFileSync(join(out, "assets/_headers"), "utf8");
  assert.match(headers, /^\/sample\/\*\n  Content-Security-Policy: .*connect-src 'self' https:\/\/docs\.google\.com;/);
  assert.equal(target.pageHeaders["Referrer-Policy"], "no-referrer");
  assert.throws(() => verify(out, target, "b".repeat(40)));
  assert.throws(() => verify(out, targetFor(own.repository, { ...own, mount: "/other/" }), sha));
  assert.throws(() => verify(out, targetFor(own.repository, { ...own, security: {} }), sha));
  assert.throws(() => targetFor(own.repository, { ...own, languages: undefined }), /languages is required/);
  writeFileSync(join(out, "wrangler.release.json"), '{"routes":["example.com/*"]}');
  assert.throws(() => verify(out, target, sha));
  for (const file of ["_headers", "robots.txt"]) {
    writeFileSync(join(dist, file), "");
    assert.throws(() => pack(join(top, file), dist, target, sha), /Unexpected static asset|Unsafe package file name/, file);
    rmSync(join(dist, file));
  }
});

test("an outdated shared version stops a preview but only warns on a production release", () => {
  assert.match(checkShared("1.2.0", "1.2.0", "preview"), /latest version/);
  for (const installed of ["1.1.0", undefined]) {
    assert.throws(() => checkShared(installed, "1.2.0", "preview"), /tar\.gz\/v1\.2\.0/);
    assert.match(checkShared(installed, "1.2.0", "production"), /^::warning::/);
  }
});

test("a multilingual app is published only with every shared language page", (t) => {
  const top = mkdtempSync(join(tmpdir(), "static-release-"));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const dist = join(top, "dist");
  const files = ["CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "src/app.js", "src/app.css"];
  const own = {
    repository: "yimsemin/sample", preset: "source", worker: "sample", mount: "/sample/",
    preview: "https://develop-sample.subproject.workers.dev", languages: ["ko", "en"],
  };
  const sha = "a".repeat(40);
  const target = targetFor(own.repository, own);
  build(dist, "/sample/", { files, page: ownPage });
  assert.throws(() => pack(join(top, "early"), dist, target, sha), /Missing language file/);
  build(dist, "/sample/", { page: ownPage, english: true });
  const out = join(top, "out");
  const probes = pack(out, dist, target, sha);
  for (const path of ["/sample/", "/sample/ko/", "/sample/en/", "/sample/subproject/language.js"]) assert(probes.has(path), path);
  assert.throws(() => verify(out, targetFor(own.repository, { ...own, languages: ["ko"] }), sha), /Unexpected static asset/);
  for (const file of ["language.js", "preferences.js", "preferences.css"]) {
    const copy = join(dist, "subproject", file);
    const original = readFileSync(copy);
    writeFileSync(copy, original + " ");
    assert.throws(() => pack(join(top, "changed-" + file), dist, target, sha), /differs from the installed subproject package/);
    writeFileSync(copy, original);
  }
  const english = join(out, "assets/sample/en/index.html");
  const html = readFileSync(english, "utf8");
  for (const [from, to, error] of [
    ['lang="en"', 'lang="ko"', /wrong html lang/],
    ['"canonical" href="https://subproject.kr/sample/en/"', '"canonical" href="https://subproject.kr/sample/"', /wrong canonical/],
    ["../src/app.js", "src/app.js", /Missing static asset/],
    ["og-image-en.png", "og-image-fr.png", /missing og-image-fr\.png/],
  ]) {
    assert(html.includes(from), from);
    writeFileSync(english, html.replace(from, to));
    assert.throws(() => verify(out, target, sha), error);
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

const sourceFiles = ["index.html", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "LICENSE", "favicon.ico", "src/styles.css", "src/app.js",
  "src/ops.py", "vendor/lib.min.js", "vendor/lib.LICENSE.markdown", "vendor/wheels/lib-1.0.whl", "runtime/engine.wasm", "runtime/stdlib.zip"];

const sourceApp = {
  repository: "yimsemin/source", worker: "source", mount: "/source/", preview: "https://develop-source.subproject.workers.dev",
  preset: "source", languages: ["ko"],
  folders: ["src", "vendor", "runtime"],
  extra: [/^src\/(?:[\w-]+\/)*[\w-]+\.py$/, /^vendor\/lib\.LICENSE\.markdown$/, /^runtime\/stdlib\.zip$/, /^vendor\/wheels\/[\w.-]+\.whl$/],
  unique: [/^runtime\/engine\.wasm$/, /^runtime\/stdlib\.zip$/, /^vendor\/wheels\/lib-[^/]+\.whl$/],
};

function packedApp(t) {
  const root = mkdtempSync(join(tmpdir(), "source-app-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = sourceFiles;
  const write = (dir, file, content = file) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };
  build(join(root, "dist"), sourceApp.mount, { files, page: {
    head: '<link rel="stylesheet" href="src/styles.css?v=1">\n',
    body: '<a href="#top"></a><a href="https://example.com/x.js"></a><script src="./src/app.js"></script>\n',
  } });
  const target = targetFor(sourceApp.repository, sourceApp);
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

test("apps without a bundler follow the shared asset rules", (t) => {
  const { files, probes, target, check, add, remove } = packedApp(t);
  const shared = ["ko/", "og-image.png", "subproject/language.js", "subproject/preferences.css", "subproject/preferences.js"];
  const expected = [...files, ...shared].map((file) => target.mount + (file === "index.html" ? "" : file));
  assert.deepEqual([...probes.keys()].sort(), expected.sort());
  for (const file of ["icon.svg", "LICENSE", "src/added.js", "src/parts/added.css", "vendor/added/LICENSE"]) {
    add(file);
    assert(check().has(target.mount + file));
  }
  add("src/help.html");
  add("src/parts/index.html");
  assert(check().has(target.mount + "src/help") && check().has(target.mount + "src/parts/"));
  for (const file of ["report.json", "notes.md", "app.js", "robots.txt", "src/robots.txt", "private.zip", "other.whl",
    "docs/guide.md", "tests/app.js", "src/sample.pptx", "src/data.zip", "vendor/tool.exe"]) {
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
test("runtime files are complete, unique, and limited to their folders", (t) => {
  const { check, add, remove } = packedApp(t);
  for (const file of ["runtime/engine.wasm", "runtime/stdlib.zip", "vendor/wheels/lib-1.0.whl"]) {
    remove(file);
    assert.throws(check, /Expected one static asset/, file);
    add(file);
  }
  add("vendor/wheels/lib-2.0.whl");
  assert.throws(check, /found 2/);
  remove("vendor/wheels/lib-2.0.whl");
  for (const file of ["runtime/tool.py", "vendor/tool.py", "runtime/other.zip", "src/lib-1.0.whl", "vendor/lib-1.0.whl"]) {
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
    languages: ["ko"], queries: ["?lang=en"],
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
  const files = ["app.js", "app.css", "font.woff2"];
  build(join(root, "dist/tools/sample"), own.mount, { files, page: {
    head: '<link rel="stylesheet" href="/tools/sample/app.css">\n', body: '<script src="/tools/sample/app.js"></script>\n',
  } });
  const sha = "d".repeat(40);
  const probes = pack(join(root, "out"), "dist", target, sha);
  assert.deepEqual([...probes.keys()].sort(), ["", "?lang=en", ...files, "ko/", "og-image.png",
    "subproject/language.js", "subproject/preferences.css", "subproject/preferences.js"].map((p) => target.mount + p).sort());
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
  const { folders, ...own } = sourceApp;
  assert.deepEqual(targetFor(own.repository, own).folders, ["src", "vendor"]);
  assert(targetFor(own.repository, own).required.some((rule) => rule.test("CHANGELOG.md")));
  assert.deepEqual(targetFor(own.repository, sourceApp).folders, folders);
  assert.throws(() => targetFor(own.repository, { ...own, preset: "unknown" }), /Unknown preset/);
});

test("a build for another mount path is rejected", (t) => {
  const { check, add } = packedApp(t);
  add("index.html", '<link href="/assets/app.css"><script src="/assets/app.js"></script>');
  assert.throws(check, /outside \/source\//);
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
