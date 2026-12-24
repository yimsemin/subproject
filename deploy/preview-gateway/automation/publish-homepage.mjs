import { promoteVerified } from "../../../.github/actions/static-worker-release/publish.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { changesHomepage, channelFor, verifyPackage } from "./dispatch.mjs";

const stable = "https://subproject.kr";
const publicPreview = "https://develop.subproject.workers.dev";
const namedPreview = "https://develop-grim-subproject.subproject.workers.dev";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function activeVersion(result) {
  const active = result?.deployments?.[0]?.versions;
  if (active?.length !== 1 || active[0].percentage !== 100 || !uuid.test(active[0].version_id)) {
    throw new Error("Expected one active 100% production version");
  }
  return active[0].version_id;
}
export function uploadedVersion(records) {
  const uploads = records.trim().split(/\r?\n/).map(JSON.parse).filter((r) => r.type === "version-upload");
  if (uploads.length !== 1 || uploads[0].worker_name !== "subproject" || !uuid.test(uploads[0].version_id)) {
    throw new Error("Expected a single uploaded version for the homepage Worker");
  }
  return uploads[0].version_id;
}

export function homepageProbeInputs(readAsset) {
  const paths = [
    "/style.css", "/filter.js", "/favicon.png", "/og-image.png", "/og-image-en.png",
    "/_shared/launcher/v2.css", "/_shared/launcher/v2.js", "/_shared/launcher/embed-v2.js",
    "/subproject/language.js", "/subproject/preferences.js", "/subproject/preferences.css",
  ];
  return new Map([
    ["/", readAsset("index.html")], ["/en/", readAsset("en/index.html")],
    ...paths.map((path) => [path, readAsset(path.slice(1))]),
  ]);
}

// Project links on the published home pages. A release must not point visitors to a missing address.
export function projectLinks(...pages) {
  const links = pages.flatMap((html) => [...String(html).matchAll(/class="icon-link" href="([^"]+)"/g)]);
  return [...new Set(links.map((match) => match[1]).filter((href) => href.startsWith(stable + "/")))];
}

export function publishProduction({ current, upload, probe, latest, promote, log, liveCheck = () => probe(stable) }) {
  return promoteVerified({
    current, upload, latest, activate: promote, log,
    candidateCheck: (version) => probe("https://" + version.slice(0, 8) + "-subproject.subproject.workers.dev"),
    liveCheck,
  });
}

async function main(dir, wrangler) {
  const env = process.env;
  const channel = channelFor(env);
  if (!channel || verifyPackage(dir, env) !== "subproject") throw new Error("Unexpected homepage deployment target");
  if (!/^[0-9a-f]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID ?? "") || !env.CLOUDFLARE_API_TOKEN || !env.GH_TOKEN) {
    throw new Error("Cloudflare or GitHub deployment credentials are missing");
  }
  const branch = channel === "preview" ? "develop" : "main";
  const { CLOUDFLARE_API_TOKEN: _cf, ...githubEnv } = env;
  const { GH_TOKEN: _gh, ...cloudflareEnv } = env;
  const latest = () => {
    const tip = execFileSync("gh", ["api", "repos/yimsemin/subproject/git/ref/heads/" + branch,
      "--jq", ".object.sha"], { env: githubEnv, encoding: "utf8" }).trim();
    if (!/^[0-9a-f]{40}$/.test(tip)) throw new Error("Invalid latest branch commit");
    if (tip === env.GITHUB_SHA) return true;
    if (channel !== "production") return false;
    // A later documentation merge must not suppress a runtime change already queued for release.
    execFileSync("git", ["fetch", "--quiet", "--no-tags", "--depth=1", "origin", tip], { env: githubEnv });
    const files = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", env.GITHUB_SHA, tip, "--"],
      { env: githubEnv, encoding: "utf8" });
    return !changesHomepage(files.split("\0"));
  };
  if (!latest()) { console.log("A newer " + branch + " commit exists; skipping"); return; }
  const api = "https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID +
    "/workers/scripts/subproject/deployments";
  const current = async () => {
    const resp = await fetch(api, { headers: { Authorization: "Bearer " + env.CLOUDFLARE_API_TOKEN },
      redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!resp.ok) throw new Error("Cannot read homepage production deployment: HTTP " + resp.status);
    return activeVersion((await resp.json()).result);
  };
  const run = (args, output) => execFileSync(wrangler, [...args, "--config", "wrangler.preview.json",
    "--no-install-skills"], { cwd: dir, stdio: "inherit", env: { ...cloudflareEnv,
      ...(output ? { WRANGLER_OUTPUT_FILE_PATH: output } : {}) } });
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  const paths = homepageProbeInputs((file) => readFileSync(join(dir, "assets", file)));
  const check = async (url, valid, { attempts = 5, pause = 2000 } = {}) => {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const resp = await fetch(url, { redirect: "error", cache: "no-store",
          headers: { "user-agent": "curl/8.5.0" }, signal: AbortSignal.timeout(10000) });
        if (resp.ok && await valid(resp)) return;
      } catch { /* retry bounded propagation/network failures */ }
      if (attempt < attempts) await delay(pause);
    }
    throw new Error("Deployment check failed: " + url);
  };
  const probe = (origin, { assetsOnly = false } = {}) => Promise.all([...paths]
    .filter(([path]) => !assetsOnly || (path !== "/" && path !== "/en/"))
    .map(([path, bytes]) => check(origin + path, async (r) => hash(Buffer.from(await r.arrayBuffer())) === hash(bytes))));

  if (channel === "preview") {
    const previous = await current();
    run(["preview", "--worker-name", "subproject", "--name", "develop", "--ignore-base-config",
      "--tag", env.GITHUB_SHA]);
    await probe(namedPreview);
    // The public gateway rewrites homepage HTML, but the shared asset bytes must be identical.
    await probe(publicPreview, { assetsOnly: true });
    await check(publicPreview + "/", async (r) => (r.headers.get("x-robots-tag") ?? "").includes("noindex")
      && (await r.text()).includes("개발 미리보기"));
    if (await current() !== previous) throw new Error("Production changed during preview; inspect deployments");
    return;
  }

  // Apps deploy on their own. Stop here, before uploading, until every linked address answers.
  for (const link of projectLinks(paths.get("/"), paths.get("/en/"))) await check(link, () => true);
  const workspace = mkdtempSync(join(tmpdir(), "subproject-wrangler-"));
  try {
    const output = join(workspace, "upload.jsonl");
    const result = await publishProduction({
      current, probe, latest,
      liveCheck: () => check(stable + "/", async (r) =>
        hash(Buffer.from(await r.arrayBuffer())) === hash(paths.get("/")), { attempts: 18, pause: 5000 }),
      upload: () => {
        run(["versions", "upload", "--name", "subproject", "--tag", env.GITHUB_SHA], output);
        return uploadedVersion(readFileSync(output, "utf8"));
      },
      promote: (version) => run(["versions", "deploy", version + "@100%", "--name", "subproject", "--yes"]),
    });
    console.log("Homepage release: " + result);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 4) throw new Error("Supply the reviewed package and Wrangler path");
  await main(resolve(process.argv[2]), resolve(process.argv[3]));
}
