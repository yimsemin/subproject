import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { sharedFiles } from "../../../shared/files.mjs";

const targets = Object.freeze({
  "yimsemin/subproject": "subproject",
  "yimsemin/subproject-tools": "subproject-tools",
  "yimsemin/tracktxt": "subproject-tracktxt",
  "yimsemin/_finalpptx": "finalpptx",
  "yimsemin/blockplan": "blockplan",
  "yimsemin/estipdf": "estipdf",
  "yimsemin/uthabiti": "uthabiti",
});

export function channelFor({ GITHUB_EVENT_NAME: event, GITHUB_REF: ref }) {
  if (ref === "refs/heads/develop" && event === "workflow_dispatch") return "preview";
  if (ref === "refs/heads/main" && ["push", "workflow_dispatch"].includes(event)) return "production";
  return null;
}

export function changesHomepage(paths) {
  return paths.some((file) => /^src\//.test(file) || /^scripts\/(?!prepare-develop-preview\.mjs$|.*\.test\.)/.test(file) ||
    [...Object.values(sharedFiles), "shared/files.mjs", "shared/headers/headers.mjs",
      "package.json", "package-lock.json", ".node-version", "wrangler.jsonc"].includes(file));
}

export function targetFor({ GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_REPOSITORY, GITHUB_SHA }) {
  if (!channelFor({ GITHUB_EVENT_NAME, GITHUB_REF })) throw new Error("Event and ref cannot deploy");
  if (!/^[a-f0-9]{40}$/.test(GITHUB_SHA ?? "")) throw new Error("Invalid source commit");
  const repo = GITHUB_REPOSITORY?.toLowerCase();
  if (!Object.hasOwn(targets, repo)) throw new Error("Repository does not own a registered preview");
  return targets[repo];
}

const safeParts = /^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const fileExt = /\.(?:avif|css|gif|html|ico|jpe?g|js|json|mjs|otf|png|svg|ttf|txt|wasm|webmanifest|webp|woff2?|xml)$/i;
const dataControl = /^(?:_headers|_redirects|_routes\.json|LICENSE(?:\.[a-z]+)?|CHANGELOG\.md|THIRD_PARTY_NOTICES\.md)$/i;
function checkObject(object, allowed, message) {
  if (!object || typeof object !== "object" || Array.isArray(object) ||
      Object.keys(object).some((key) => !allowed.includes(key))) throw new Error(message);
}
function contained(root, filename, test, label) {
  if (typeof filename !== "string" || !safeParts.test(filename)) throw new Error("Unsafe " + label + " path");
  const candidate = path.join(root, filename);
  if (!fs.lstatSync(candidate)[test]()) throw new Error("Not a regular " + label);
  return candidate;
}
function scan(root) {
  for (const item of fs.readdirSync(root, { withFileTypes: true })) {
    const basename = item.name;
    if (!safeParts.test(basename) || (item.isFile() && !fileExt.test(basename) && !dataControl.test(basename))) {
      throw new Error("Unrecognized preview artifact entry: " + basename);
    }
    if (item.isDirectory()) scan(path.join(root, basename));
    else if (!item.isFile()) throw new Error("Unexpected non-regular preview artifact entry");
  }
}

export function verifyPackage(dir, env = process.env) {
  const worker = targetFor(env);
  const root = path.resolve(dir);
  scan(root);
  if (fs.readFileSync(path.join(root, "source-commit.txt"), "utf8").trim() !== env.GITHUB_SHA) {
    throw new Error("Artifact does not match the push commit");
  }
  const config = JSON.parse(fs.readFileSync(path.join(root, "wrangler.preview.json"), "utf8"));
  checkObject(config, ["name", "main", "compatibility_date", "compatibility_flags",
    "workers_dev", "preview_urls", "assets", "previews"], "Unexpected configuration scope");
  if (config.name !== worker || config.workers_dev !== false || config.preview_urls !== true ||
      !/^\d{4}-\d{2}-\d{2}$/.test(config.compatibility_date ?? "")) throw new Error("Preview target does not match policy");
  if (config.compatibility_flags?.some((flag) => !["nodejs_compat", "global_fetch_strictly_public"].includes(flag))) {
    throw new Error("Unreviewed compatibility flag");
  }
  checkObject(config.assets, ["directory", "binding", "html_handling", "not_found_handling", "run_worker_first"],
    "Unexpected assets configuration");
  if (config.assets.directory !== "assets") throw new Error("Preview assets must use the packaged assets directory");
  contained(root, config.assets.directory, "isDirectory", "assets directory");
  if (config.main) contained(root, config.main, "isFile", "entry point");
  // Do not allow raw secrets, live KV/DB/service/storage bindings, or arbitrary build hooks.
  // TrackTXT may add an explicit guard here after its preview rate limiter config is finalized.
  checkObject(config.previews, [], "Nonempty preview configuration needs a target-specific reviewed policy");
  return worker;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv[2] === "--select") {
    const env = process.env;
    let channel = channelFor(env);
    if (channel) targetFor(env);
    if (channel && env.GITHUB_EVENT_NAME === "push") {
      if (!/^[a-f0-9]{40}$/.test(env.BEFORE ?? "") || /^0+$/.test(env.BEFORE)) throw new Error("Missing comparable main merge base");
      const files = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", env.BEFORE, env.GITHUB_SHA, "--"], { encoding: "utf8" });
      if (!changesHomepage(files.split("\0"))) channel = null;
    }
    fs.appendFileSync(env.GITHUB_OUTPUT, "channel=" + (channel ?? "") + "\n");
    console.log(channel ? "Selected " + channel : "No deployment selected");
  } else {
    console.log(process.argv[2] ? verifyPackage(process.argv[2]) : targetFor(process.env));
  }
}
