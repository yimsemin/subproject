import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const env = process.env;
const repo = "yimsemin/subproject";
const gateway = "https://develop.subproject.workers.dev";
const tools = "https://develop-pwns-subproject-tools.subproject.workers.dev";
const track = "https://develop-hagg-subproject-tracktxt.subproject.workers.dev";
const name = "develop";
const dir = resolve("deploy/preview-gateway");
const config = "wrangler.json";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
assert.equal(env.GITHUB_REPOSITORY, repo);
assert.equal(env.GITHUB_REF, "refs/heads/develop");
assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
assert.match(env.GITHUB_SHA ?? "", /^[a-f0-9]{40}$/);
assert.match(env.CLOUDFLARE_ACCOUNT_ID ?? "", /^[a-f0-9]{32}$/);
assert(env.CLOUDFLARE_API_TOKEN && env.GH_TOKEN, "Preview credentials are unavailable");
assert.deepEqual(JSON.parse(readFileSync(join(dir, config), "utf8")), {
  name, main: "worker.mjs", compatibility_date: "2026-12-05",
  compatibility_flags: ["global_fetch_strictly_public"], workers_dev: true, preview_urls: false,
});

const { CLOUDFLARE_API_TOKEN: token, ...githubEnv } = env;
const { GH_TOKEN: _githubToken, ...cloudflareEnv } = env;
assert(process.argv[2], "Missing Wrangler executable");
const cli = resolve(process.argv[2]);
const temp = mkdtempSync(join(tmpdir(), "subproject-gateway-"));
function latest() {
  return execFileSync("gh", ["api", "repos/" + repo + "/git/ref/heads/develop", "--jq", ".object.sha"],
    { env: githubEnv, encoding: "utf8" }).trim() === env.GITHUB_SHA;
}
async function active() {
  const r = await fetch("https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID +
    "/workers/scripts/" + name + "/deployments",
    { headers: { authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(12_000) });
  assert(r.ok, "Cannot read development gateway deployment: HTTP " + r.status);
  const records = (await r.json()).result?.deployments ?? [];
  const versions = records.sort((a,b) => b.created_on.localeCompare(a.created_on))[0]?.versions;
  assert(versions?.length === 1 && versions[0].percentage === 100 && uuid.test(versions[0].version_id),
    "The gateway does not have one unambiguous active version");
  return versions[0].version_id;
}
function wrangler(args, more = {}) {
  execFileSync(cli, args, { cwd: dir, env: { ...cloudflareEnv, ...more }, stdio: "inherit" });
}
function activate(id) {
  assert.match(id, uuid);
  wrangler(["versions", "deploy", id + "@100%", "--name", name, "--config", config, "--yes"]);
}
const get = (origin, path, method = "GET") =>
  fetch(origin + path, { method, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(9000) });
async function verify() {
  const unknown = "/tools/unpublished-preview-example/";
  const route = await get(gateway, "/tools/");
  assert.equal(route.status, 302);
  assert.equal(route.headers.get("location"), "/");
  const pages = [
    ["/en/", 200], ["/hwpx/", 200], ["/tools/wakeup/", 200], ["/tools/tracktxt/", 200], [unknown, 404],
    ["/tools/qr/", (await get(tools, "/tools/qr/", "HEAD")).status],
  ];
  for (const [path, status] of pages) {
    assert([200, 404].includes(status));
    const r = await get(gateway, path, "HEAD");
    assert.equal(r.status, status, path);
    assert.match(r.headers.get("x-robots-tag") ?? "", /noindex/);
  }
  const [forwarded, source] = await Promise.all([get(gateway, "/tools/tracktxt/"), get(track, "/tools/tracktxt/")]);
  assert.equal(forwarded.status, 200);
  assert.equal(await forwarded.text(), await source.text(), "TrackTXT must still use its own preview");
  assert.equal((await get(gateway, unknown, "POST")).status, 405);
}
try {
  assert(latest(), "Develop changed; run the workflow from its latest commit");
  const prior = await active();
  const output = join(temp, "upload.jsonl");
  wrangler(["versions", "upload", "--name", name, "--config", config, "--tag", env.GITHUB_SHA, "--no-install-skills"],
    { WRANGLER_OUTPUT_FILE_PATH: output });
  const entries = readFileSync(output, "utf8").trim().split(/\r?\n/).map(JSON.parse).filter(x => x.type === "version-upload");
  assert(entries.length === 1 && entries[0].worker_name === name && uuid.test(entries[0].version_id));
  const candidate = entries[0].version_id;
  assert(latest() && await active() === prior, "The source commit or active preview changed during preparation");
  try {
    activate(candidate);
    let lastError;
    for (let i = 0; i < 5; i++) {
      try { await verify(); lastError = null; break; } catch (error) { lastError = error; if (i < 4) await wait(1500); }
    }
    if (lastError) throw lastError;
    assert.equal(await active(), candidate);
    console.log("Verified shared preview gateway version:", candidate);
  } catch (error) {
    if (await active() === candidate && candidate !== prior) {
      activate(prior);
      assert.equal(await active(), prior, "Preview gateway rollback verification failed");
    }
    throw error;
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
