import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { targetFor, verifyPackage, channelFor, changesHomepage } from "./dispatch.mjs";
const env = {
  GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/develop",
  GITHUB_REPOSITORY: "yimsemin/_finalpptx", GITHUB_SHA: "a".repeat(40),
};
const config = {
  name: "finalpptx", workers_dev: false, preview_urls: true, compatibility_date: "2026-12-05",
  assets: { directory: "assets" }, previews: {},
};
const fixture = (t, overrides = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "preview-policy-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "assets", "index.html"), "<title>Preview</title>");
  fs.writeFileSync(path.join(dir, "source-commit.txt"), env.GITHUB_SHA);
  fs.writeFileSync(path.join(dir, "wrangler.preview.json"), JSON.stringify({ ...config, ...overrides }));
  return dir;
};
test("known exact repository selects only its Worker", () => {
  assert.equal(targetFor(env), "finalpptx");
  assert.equal(targetFor({ ...env, GITHUB_REPOSITORY: "yimsemin/EstiPDF" }), "estipdf");
  assert.throws(() => targetFor({ ...env, GITHUB_REPOSITORY: "fork/_finalpptx" }));
  assert.throws(() => targetFor({ ...env, GITHUB_REPOSITORY: "yimsemin/constructor" }));
});
test("eligible branch and event pairs stay separate", () => {
  assert.equal(channelFor(env), "preview");
  assert.equal(channelFor({ ...env, GITHUB_REF: "refs/heads/main", GITHUB_EVENT_NAME: "push" }), "production");
  assert.equal(channelFor({ ...env, GITHUB_REF: "refs/heads/main" }), "production");
  for (const event of ["push", "pull_request", "pull_request_target", "schedule"]) assert.equal(channelFor({ ...env, GITHUB_EVENT_NAME: event }), null);
  for (const ref of ["refs/tags/develop", "refs/pull/3/merge", "refs/heads/work"]) assert.equal(channelFor({ ...env, GITHUB_REF: ref }), null);
});
test("docs and gateway-only state do not redeploy the homepage", () => {
  assert.equal(changesHomepage(["README.md", "docs/cloudflare-cutover.md", "deploy/preview-gateway/worker.mjs", ".github/workflows/deploy-homepage.yml"]), false);
  assert.equal(changesHomepage(["README.md", "src/data/projects.json"]), true);
  assert.equal(changesHomepage(["scripts/prepare-develop-preview.mjs"]), false);
  assert.equal(changesHomepage(["scripts/build.mjs"]), true);
  for (const path of ["shared/preferences/preferences.js", "shared/preferences/preferences.css", "shared/language/language.js", "shared/files.mjs", "shared/headers/headers.mjs"]) {
    assert.equal(changesHomepage([path]), true, path);
  }
  assert.equal(changesHomepage(["scripts/worker.test.mjs", "shared/preferences/preferences.test.mjs"]), false);
});
test("a static, scoped preview package passes", (t) => {
  assert.equal(verifyPackage(fixture(t), env), "finalpptx");
});
test("mismatched commit and production Worker are rejected", (t) => {
  assert.throws(() => verifyPackage(fixture(t), { ...env, GITHUB_SHA: "b".repeat(40) }));
  assert.throws(() => verifyPackage(fixture(t, { name: "uthabiti" }), env));
  assert.throws(() => verifyPackage(fixture(t, { workers_dev: true }), env));
});
test("routes, production resource bindings, build commands, and overrides fail closed", (t) => {
  for (const override of [
    { routes: ["subproject.kr/pptx/*"] }, { build: { command: "echo no" } },
    { d1_databases: [{ binding: "DB", database_id: "prod" }] },
    { previews: { kv_namespaces: [{ binding: "KV", id: "prod" }] } },
    { env: { production: { workers_dev: true } } },
  ]) assert.throws(() => verifyPackage(fixture(t, override), env));
});
test("missing, linked, private, and out-of-package paths fail closed", (t) => {
  assert.throws(() => verifyPackage(fixture(t, { main: "../worker.mjs" }), env));
  assert.throws(() => verifyPackage(fixture(t, { assets: { directory: "../outside" } }), env));
  const dir = fixture(t);
  if (process.platform === "win32") {
    fs.symlinkSync(path.join(dir, "assets"), path.join(dir, "linked"), "junction");
  } else {
    fs.symlinkSync("index.html", path.join(dir, "assets", "alternate.html"));
  }
  assert.throws(() => verifyPackage(dir, env));
  const other = fixture(t);
  fs.writeFileSync(path.join(other, "assets", ".env"), "not-a-secret");
  assert.throws(() => verifyPackage(other, env));
});
