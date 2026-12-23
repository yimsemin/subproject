import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { channelFor, loadConfig, runtimeChanged, targetFor, verify } from "./package.mjs";

const stable = "https://subproject.kr";
const gateway = "https://develop.subproject.workers.dev";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hash = (value) => createHash("sha256").update(value).digest("hex");

export function versionId(record) {
  if (record?.percentage !== 100 || !uuid.test(record.version_id)) throw Error("Worker does not have a single active version");
  return record.version_id;
}

export async function promoteVerified({ current, upload, candidateCheck, liveCheck, latest, activate, log = console.log }) {
  const prior = await current();
  const candidate = await upload();
  log("Candidate " + candidate + "; recovery version " + prior);
  await candidateCheck(candidate);
  if (!await latest()) return "superseded";
  if (await current() !== prior) throw Error("Production changed externally; not promoting");
  try {
    await activate(candidate);
    if (await current() !== candidate) throw Error("Candidate is not active");
    await liveCheck();
    return "published";
  } catch (cause) {
    if (await current() === candidate) {
      await activate(prior);
      if (await current() !== prior) throw new Error("Recovery was not confirmed", { cause });
      log("Restored " + prior);
    }
    throw cause;
  }
}

export async function check(url, valid, { attempts = 5, delay = 2000 } = {}) {
  let last;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30000) });
      const body = Buffer.from(await response.arrayBuffer());
      if (valid(response, body)) return;
      last = "HTTP " + response.status + ", body sha256 " + hash(body).slice(0, 12);
    } catch (error) { last = error.message; }
    if (attempt < attempts) await wait(delay);
  }
  throw Error("HTTP verification failed for " + url + " after " + attempts + " attempts; last response: " + last);
}

const includes = (response, headers = {}) =>
  Object.entries(headers).every(([name, value]) => (response.headers.get(name) ?? "").includes(value));

// Large packages would time out if every file were requested at once.
export async function inBatches(tasks, size = 8) {
  const queue = [...tasks];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await queue.shift()();
  }));
}

async function main(dir, cli, config) {
  const env = process.env;
  const repository = env.GITHUB_REPOSITORY;
  const own = await loadConfig(config);
  const channel = channelFor(env, own);
  const target = targetFor(repository, own, channel);
  if (!channel || !env.GH_TOKEN || !env.CLOUDFLARE_API_TOKEN ||
      !/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID ?? "")) throw Error("Deployment channel or credentials unavailable");
  const evidence = verify(dir, target, env.GITHUB_SHA);
  const { CLOUDFLARE_API_TOKEN: token, ...githubEnv } = env;
  const { GH_TOKEN: _github, ...cloudflareEnv } = env;
  const branch = channel === "preview" ? "develop" : "main";
  const latest = () => {
    const tip = execFileSync("gh", ["api", "repos/" + repository + "/git/ref/heads/" + branch, "--jq", ".object.sha"],
      { env: githubEnv, encoding: "utf8" }).trim();
    if (!/^[a-f0-9]{40}$/.test(tip)) throw Error("Unexpected branch head");
    if (tip === env.GITHUB_SHA) return true;
    if (channel === "preview") return false;
    execFileSync("git", ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
      "fetch", "--quiet", "--no-tags", "--depth=1", "origin", tip], { env: githubEnv });
    const diff = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", env.GITHUB_SHA, tip, "--"], {
      env: githubEnv, encoding: "utf8",
    });
    return !runtimeChanged(diff.split("\0"), target);
  };
  if (!latest()) { console.log("A newer release or preview superseded this run"); return; }

  const current = async () => {
    const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID +
      "/workers/scripts/" + target.worker + "/deployments", {
      headers: { Authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error("Cannot read active Worker version: HTTP " + response.status);
    const versions = (await response.json()).result?.deployments?.[0]?.versions;
    if (versions?.length !== 1) throw Error("Worker does not have a single active version");
    return versionId(versions[0]);
  };
  const run = (args, output) => execFileSync(cli, [...args, "--config", "wrangler.release.json", "--no-install-skills"], {
    cwd: dir, stdio: "inherit", env: { ...cloudflareEnv, ...(output ? { WRANGLER_OUTPUT_FILE_PATH: output } : {}) },
  });
  const probe = (origin, publicPreview = false) => inBatches([
    ...[...evidence].map(([path, expected]) => () => check(origin + path, (response, body) =>
      response.ok && (path !== target.mount || (
        includes(response, target.pageHeaders) && (!publicPreview || includes(response, { "x-robots-tag": "noindex" }))
      )) && hash(body) === hash(expected))),
    ...[{ path: "not-a-release-resource", status: 404 }, ...(target.checks ?? [])].map(({ path, status, headers }) => () =>
      check(origin + target.mount + path, (response) => response.status === status && includes(response, headers))),
  ]);
  if (channel === "preview") {
    const before = await current();
    run(["preview", "--worker-name", target.worker, "--name", "develop", "--ignore-base-config", "--tag", env.GITHUB_SHA]);
    await probe(target.preview);
    await probe(gateway, true);
    if (await current() !== before) throw Error("Production changed while publishing a preview");
    return;
  }
  const scratch = mkdtempSync(join(tmpdir(), "static-worker-release-"));
  try {
    const output = join(scratch, "upload.jsonl");
    console.log("Worker result: " + await promoteVerified({
      current, latest,
      candidateCheck: (id) => probe("https://" + id.slice(0, 8) + "-" + target.worker + ".subproject.workers.dev"),
      // The candidate already passed every check; wait for the switch to reach the public address.
      liveCheck: () => check(stable + target.mount, (response, body) =>
        response.ok && hash(body) === hash(evidence.get(target.mount)), { attempts: 18, delay: 5000 }),
      upload: () => {
        run(["versions", "upload", "--name", target.worker, "--tag", env.GITHUB_SHA], output);
        const found = readFileSync(output, "utf8").trim().split(/\r?\n/).map(JSON.parse).filter((r) => r.type === "version-upload");
        if (found.length !== 1 || found[0].worker_name !== target.worker || !uuid.test(found[0].version_id)) {
          throw Error("Unexpected uploaded Worker or version");
        }
        return found[0].version_id;
      },
      activate: (id) => run(["versions", "deploy", id + "@100%", "--name", target.worker, "--yes"]),
    }));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , dir, cli, config] = process.argv;
  if (!dir || !cli) throw Error("Expected package directory and Wrangler path");
  await main(resolve(dir), resolve(cli), config);
}
