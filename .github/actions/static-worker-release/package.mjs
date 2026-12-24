import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Rules shared by one kind of app. An app selects them by name and may override single settings.
const presets = {
  // Apps published without a bundler.
  source: {
    root: /^(?:index\.html|CHANGELOG\.md|THIRD_PARTY_NOTICES\.md|LICENSE|[\w.-]+\.(?:ico|png|svg))$/,
    folders: ["src", "vendor"],
    required: [/^CHANGELOG\.md$/, /^THIRD_PARTY_NOTICES\.md$/],
  },
};

// Settings each repository keeps in its own file and passes through the "config" input.
//   repository                 owner/name allowed to use the settings
//   preset                     name of the shared rules to start from
//   worker, mount, preview     Worker name, public path, develop preview origin
//   root, folders              allowed top-level files and folders (default: any public file type)
//   extra, forbidden           file rules added to or removed from the public file types
//   required, unique           files that must exist, files that must match exactly once
//   headers                    _headers: paths it may target and rules its text must match
//   sources, wrangler, assets  Worker source files and their Wrangler settings
//   runtime                    more source paths that change the deployed app
//   languages                  languages of a multilingual app, Korean first (docs/shared-language.md)
//   queries, pageHeaders       extra page URLs to compare, response headers of the page
//   checks                     { path, status, headers } responses under the mount path
//   channels                   { preview, production } settings that differ by channel
// BlockPlan has no settings file of its own yet.
const apps = new Map([
  ["yimsemin/blockplan", {
    worker: "blockplan", mount: "/blockplan/", preview: "https://develop-nick-blockplan.subproject.workers.dev",
    required: [/^topdesign\.html$/],
  }],
]);

function appFor(repo, own) {
  if (!own) return apps.get(repo?.toLowerCase());
  return own.repository?.toLowerCase() === repo?.toLowerCase() ? own : undefined;
}

export async function loadConfig(file) {
  return file ? { ...(await import(pathToFileURL(resolve(file)).href)).default, configFile: posix.normalize(file) } : undefined;
}

export function targetFor(repo, own, channel) {
  const app = appFor(repo, own);
  assert(app, "Repository does not own a supported Worker");
  assert(app.preset === undefined || Object.hasOwn(presets, app.preset), "Unknown preset: " + app.preset);
  const target = { ...presets[app.preset], ...app, ...app.channels?.[channel] };
  assert.match(target.worker, /^[a-z0-9-]+$/);
  assert.match(target.mount, /^\/(?:[a-z0-9-]+\/)+$/);
  assert.match(target.preview, /^https:\/\/[a-z0-9-]+\.subproject\.workers\.dev$/);
  return { ...target, slug: target.mount.slice(1, -1) };
}

export function channelFor({ GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_REPOSITORY: repo }, own) {
  if (!appFor(repo, own)) return null;
  if (ref === "refs/heads/develop" && event === "workflow_dispatch") return "preview";
  if (ref === "refs/heads/main" && ["push", "workflow_dispatch"].includes(event)) return "production";
  return null;
}

export function runtimeChanged(paths, { runtime = [], configFile } = {}) {
  return paths.some((file) => /^(src|public|samples|vendor)\//.test(file) ||
    /^(?:[^/]+\.(?:html|js|ts|css|png|ico|svg|woff2?)|package(?:-lock)?\.json|\.node-version|\.npmrc)$/.test(file) ||
    /^scripts\/(?:build|site-files)[\w-]*\.[cm]?js$/.test(file) ||
    ["CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md"].includes(file) ||
    file === configFile || runtime.some((rule) => rule.test(file)));
}

export function configFor(target) {
  const own = target.wrangler ?? {};
  for (const key of Object.keys(own)) {
    assert(["main", "compatibility_date", "vars", "ratelimits", "previews"].includes(key), "Unsupported Wrangler setting: " + key);
  }
  return {
    name: target.worker, compatibility_date: "2026-12-03", workers_dev: false, preview_urls: true,
    assets: { html_handling: "auto-trailing-slash", not_found_handling: "none", ...target.assets, directory: "assets" },
    previews: {}, ...own,
  };
}

function list(dir, prefix = "") {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix + entry.name;
    assert(/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(entry.name), "Unsafe package file name: " + rel);
    if (entry.isDirectory()) return list(dir, rel + "/");
    assert(entry.isFile(), "Package must contain only regular files: " + rel);
    return [rel];
  });
}

const publicExtension = /\.(?:css|html|ico|js|json|md|mjs|otf|png|svg|txt|wasm|webp|woff2?)$/i;

const languageRuntime = "subproject/language.js";
const languagePages = (languages = []) => languages.length ? [languageRuntime, ...languages.map((lang) => lang + "/index.html")] : [];

function verifyFiles(files, { root, folders, languages, extra = [], forbidden = [], required = [], unique = [] }) {
  const shared = languagePages(languages);
  const matches = (rules, file) => rules.some((rule) => rule.test(file));
  for (const file of files) {
    const located = shared.includes(file) ||
      (file.includes("/") ? !folders || folders.includes(file.split("/")[0]) : !root || root.test(file));
    const name = posix.basename(file);
    assert(located && name !== "robots.txt" && !matches(forbidden, file) &&
      (name === "LICENSE" || publicExtension.test(name) || matches(extra, file)), "Unexpected static asset: " + file);
  }
  for (const rule of [/^index\.html$/, ...required]) {
    assert(files.some((file) => rule.test(file)), "Missing static asset matching " + rule.source);
  }
  for (const rule of unique) {
    const count = files.filter((file) => rule.test(file)).length;
    assert.equal(count, 1, "Expected one static asset matching " + rule.source + ", found " + count);
  }
}

// Every local file the page loads must be in the package. folder is where the page itself is, such as "en/".
function verifyReferences(files, html, mount, folder = "") {
  const found = [];
  for (const [, value] of html.matchAll(/(?<![\w-])(?:src|href)="([^"]+)"/g)) {
    let file = value.split(/[?#]/)[0];
    if (!/\.[a-z0-9]+$/i.test(file) || /^(?:[a-z][a-z\d+.-]*:|\/\/|\/_shared\/)/i.test(file)) continue;
    if (file.startsWith("/")) {
      if (!file.startsWith(mount)) {
        assert(!/\.(?:js|css)$/.test(file), "Page loads a file outside " + mount + ": " + file);
        continue;
      }
      file = file.slice(mount.length);
    } else file = folder + file;
    assert(files.includes(posix.normalize(file)), "Missing static asset: " + file);
    found.push(file);
  }
  assert(found.some((file) => file.endsWith(".js")) && found.some((file) => file.endsWith(".css")),
    "Page must load its own script and style");
}

// Address rules of docs/shared-language.md: Korean at the mount path and ko/, other languages in their own folder.
function verifyLanguages(files, read, { mount, languages }) {
  assert(languages[0] === "ko" && languages.length > 1 && new Set(languages).size === languages.length &&
    languages.every((lang) => /^[a-z]{2}$/.test(lang)), "languages must start with ko and add other languages");
  for (const file of languagePages(languages)) assert(files.includes(file), "Missing language file: " + file);
  const url = (lang) => "https://subproject.kr" + mount + (lang === "ko" ? "" : lang + "/");
  for (const [folder, lang] of [["", "ko"], ...languages.map((lang) => [lang + "/", lang])]) {
    const html = read(folder + "index.html").toString();
    const where = folder + "index.html: ";
    const links = [...html.matchAll(/<link\s[^>]*>/g)].map(([tag]) => tag);
    const linked = (...parts) => links.some((tag) => parts.every((part) => tag.includes(part)));
    assert(new RegExp('<html\\s[^>]*lang="' + lang + '"').test(html), where + "wrong html lang");
    assert(linked('rel="canonical"', 'href="' + url(lang) + '"'), where + "wrong canonical address");
    for (const other of languages) {
      assert(linked('hreflang="' + other + '"', 'href="' + url(other) + '"'), where + "missing hreflang " + other);
    }
    assert(html.includes(languageRuntime + '" data-languages="' + languages.join(" ") + '"'), where + "missing shared language script");
    if (folder) verifyReferences(files, html, mount, folder);
  }
}

export function verify(dir, target, sha) {
  assert.match(sha ?? "", /^[a-f0-9]{40}$/);
  const { mount, slug, headers, sources = [], queries = [] } = target;
  const prefix = "assets/" + slug + "/";
  const metadata = ["source-commit.txt", "wrangler.release.json", ...sources, ...(headers ? ["assets/_headers"] : [])];
  const all = list(dir);
  for (const file of metadata) assert(all.includes(file), "Missing package file: " + file);
  for (const file of all) assert(file.startsWith(prefix) || metadata.includes(file), "Unexpected package file: " + file);
  assert.equal(readFileSync(join(dir, "source-commit.txt"), "utf8").trim(), sha);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "wrangler.release.json"), "utf8")), configFor(target));
  if (headers) {
    const text = readFileSync(join(dir, "assets/_headers"), "utf8");
    assert.deepEqual(text.split(/\r?\n/).filter((line) => line.startsWith("/")), headers.paths);
    for (const rule of headers.match) assert.match(text, rule);
  }
  const files = all.filter((file) => file.startsWith(prefix)).map((file) => file.slice(prefix.length));
  verifyFiles(files, target);
  const index = readFileSync(join(dir, prefix, "index.html"));
  verifyReferences(files, index.toString(), mount);
  if (target.languages) verifyLanguages(files, (file) => readFileSync(join(dir, prefix, file)), target);
  // Workers serves HTML files without "index.html" or ".html".
  return new Map([
    ...files.map((file) => [mount + file.replace(/(?:(^|\/)index)?\.html$/, "$1"), readFileSync(join(dir, prefix, file))]),
    ...queries.map((query) => [mount + query, index]),
  ]);
}

// dist holds either the app itself or a tree that already contains the mount path and its _headers.
export function pack(dir, dist, target, sha) {
  assert.match(sha ?? "", /^[a-f0-9]{40}$/);
  mkdirSync(dir);
  const assets = join(dir, "assets");
  if (existsSync(join(dist, target.slug, "index.html"))) cpSync(dist, assets, { recursive: true });
  else {
    const apart = target.headers ? ["_headers", "robots.txt"].map((name) => resolve(dist, name)) : [];
    cpSync(dist, join(assets, target.slug), { recursive: true, filter: (file) => !apart.includes(resolve(file)) });
    if (target.headers) {
      const headers = readFileSync(join(dist, "_headers"), "utf8");
      assert.match(headers, /^\/\*\r?$/m);
      writeFileSync(join(assets, "_headers"), target.headers.paths.map((path) =>
        headers.trimEnd().replace(/^\/\*\r?$/m, path)).join("\n\n") + "\n");
    }
  }
  for (const file of target.sources ?? []) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(file, join(dir, file));
  }
  writeFileSync(join(dir, "wrangler.release.json"), JSON.stringify(configFor(target), null, 2) + "\n");
  writeFileSync(join(dir, "source-commit.txt"), sha + "\n");
  return verify(dir, target, sha);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , action, config, dist, out] = process.argv;
  const env = process.env;
  const own = await loadConfig(config);
  if (action === "select") {
    let channel = channelFor(env, own);
    if (channel && env.GITHUB_EVENT_NAME === "push") {
      assert.match(env.BEFORE ?? "", /^(?!0{40}$)[a-f0-9]{40}$/);
      assert.match(env.GITHUB_SHA ?? "", /^[a-f0-9]{40}$/);
      const diff = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", env.BEFORE, env.GITHUB_SHA, "--"], { encoding: "utf8" });
      if (!runtimeChanged(diff.split("\0"), targetFor(env.GITHUB_REPOSITORY, own, channel))) channel = null;
    }
    writeFileSync(env.GITHUB_OUTPUT, "channel=" + (channel ?? "") + "\n", { flag: "a" });
  } else if (action === "package") {
    const target = targetFor(env.GITHUB_REPOSITORY, own, channelFor(env, own));
    assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), env.GITHUB_SHA);
    const probes = pack(out, dist, target, env.GITHUB_SHA);
    console.log("Verified " + target.worker + " package: " + probes.size + " responses to compare");
  } else throw Error("Expected select or package");
}
