import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const targets = new Map([
  ["yimsemin/_finalhwpx", ["finalhwpx", "hwpx", "develop-keir-finalhwpx"]],
  ["yimsemin/_finalpptx", ["finalpptx", "pptx", "develop-finalpptx"]],
  ["yimsemin/blockplan", ["blockplan", "blockplan", "develop-nick-blockplan"]],
  ["yimsemin/estipdf", ["estipdf", "estipdf", "develop-wade-estipdf"]],
]);

export function targetFor(repo) {
  const target = targets.get(repo?.toLowerCase());
  assert(target, "Repository does not own a supported static Worker");
  const [worker, slug, preview] = target;
  return { worker, slug, mount: "/" + slug + "/", preview: "https://" + preview + ".subproject.workers.dev" };
}

export function channelFor({ GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_REPOSITORY: repo }) {
  if (!targets.has(repo?.toLowerCase())) return null;
  if (ref === "refs/heads/develop" && event === "workflow_dispatch") return "preview";
  if (ref === "refs/heads/main" && ["push", "workflow_dispatch"].includes(event)) return "production";
  return null;
}

export function runtimeChanged(paths) {
  return paths.some((file) => /^(src|public|samples|vendor)\//.test(file) ||
    /^(?:[^/]+\.(?:html|js|ts|css|png|ico|woff2?)|package(?:-lock)?\.json|\.node-version|\.npmrc)$/.test(file) ||
    /^scripts\/(?:buildPages\.js|serve\.mjs|engine\.mjs)$/.test(file) ||
    ["CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md"].includes(file));
}

export function configFor(target) {
  return {
    name: target.worker, compatibility_date: "2026-12-03", workers_dev: false, preview_urls: true,
    assets: { directory: "assets", html_handling: "auto-trailing-slash", not_found_handling: "none" },
    previews: {},
  };
}

const publicExtension = /\.(?:css|html|ico|js|json|md|mjs|otf|png|svg|txt|wasm|webp|woff2?)$/i;
export function verify(dir, target, sha) {
  assert.match(sha ?? "", /^[a-f0-9]{40}$/);
  assert.equal(readFileSync(join(dir, "source-commit.txt"), "utf8").trim(), sha);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "wrangler.release.json"), "utf8")), configFor(target));
  assert.deepEqual(readdirSync(dir).sort(), ["assets", "source-commit.txt", "wrangler.release.json"]);
  for (const name of ["source-commit.txt", "wrangler.release.json"]) {
    assert(lstatSync(join(dir, name)).isFile(), "Metadata must be a regular file");
  }
  const assets = join(dir, "assets");
  assert(lstatSync(assets).isDirectory());
  assert.deepEqual(readdirSync(assets).sort(), target.slug === "estipdf" ? ["_headers", target.slug] : [target.slug]);
  const app = join(assets, target.slug);
  assert(lstatSync(app).isDirectory());
  const pptxVendor = new Set([
    "vendor/jszip.LICENSE.markdown", "vendor/dv-decoder/build.sh", "vendor/dv-decoder/COPYING.LGPLv2.1",
    "vendor/dv-decoder/COPYRIGHT.musl", "vendor/dv-decoder/dvdecoder.c", "vendor/dv-decoder/LICENSE.emscripten",
    "vendor/mediabunny/LICENSE.aac-encoder",
  ]);
  const hwpxAssets = new Set([
    "index.html", "THIRD_PARTY_NOTICES.md", "src/app.css", "src/series.css", "src/app.js",
    "src/worker.js", "src/ops.py", "src/wheels.js", "runtime/pyodide.mjs", "runtime/pyodide.asm.mjs",
    "runtime/pyodide.asm.wasm", "runtime/python_stdlib.zip", "runtime/pyodide-lock.json",
    "wheel:lxml", "wheel:pillow", "wheel:python_hwpx",
  ]);
  const hwpxProbes = [];
  function scan(path, prefix = "") {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      assert(/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(entry.name), "Unsafe static asset name: " + entry.name);
      const rel = prefix + entry.name;
      if (entry.isDirectory()) scan(join(path, entry.name), rel + "/");
      else if (target.slug === "hwpx") {
        const wheel = /^vendor\/wheels\/(?:(lxml|pillow)-[\d.]+-cp\d+-cp\d+-pyemscripten_[\d_]+_wasm32|(python_hwpx)-[\d.]+-py3-none-any)\.whl$/.exec(rel);
        const key = wheel ? "wheel:" + (wheel[1] || wheel[2]) : rel;
        assert(entry.isFile() && hwpxAssets.delete(key), "Unexpected HWPX asset: " + rel);
        if (rel !== "index.html") hwpxProbes.push(rel);
      } else assert(entry.isFile() && (entry.name === "LICENSE" || publicExtension.test(entry.name) ||
        (target.slug === "pptx" && pptxVendor.has(rel))) &&
        entry.name !== "robots.txt", "Unexpected static asset: " + rel);
    }
  }
  scan(app);
  const index = readFileSync(join(app, "index.html"));
  const probe = new Map([[target.mount, index]]);
  if (target.slug === "hwpx") {
    assert.equal(hwpxAssets.size, 0, "Incomplete HWPX package");
    for (const rel of hwpxProbes) probe.set(target.mount + rel, readFileSync(join(app, rel)));
  } else if (target.slug === "pptx") {
    probe.set(target.mount + "src/styles.css", readFileSync(join(app, "src/styles.css")));
    probe.set(target.mount + "src/app.js", readFileSync(join(app, "src/app.js")));
  } else {
    const refs = [...index.toString().matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
    assert(refs.some((name) => name.endsWith(".js")) && refs.some((name) => name.endsWith(".css")));
    for (const name of refs) {
      assert(name.startsWith(target.mount) && /^assets\/[\w.-]+$/.test(name.slice(target.mount.length)));
      probe.set(name, readFileSync(join(app, name.slice(target.mount.length))));
    }
  }
  if (target.slug === "blockplan") {
    probe.set(target.mount + "topdesign", readFileSync(join(app, "topdesign.html")));
    const wasm = readdirSync(join(app, "assets")).find((name) => name.endsWith(".wasm"));
    if (wasm) probe.set(target.mount + "assets/" + wasm, readFileSync(join(app, "assets", wasm)));
  }
  if (target.slug === "estipdf") {
    const file = join(assets, "_headers");
    assert(lstatSync(file).isFile());
    const headers = readFileSync(file, "utf8");
    assert.deepEqual(headers.split(/\r?\n/).filter((line) => line.startsWith("/")), ["/estipdf", "/estipdf/*"]);
    assert.match(headers, /Content-Security-Policy:.*https:\/\/docs\.google\.com/);
    assert.match(headers, /Referrer-Policy: no-referrer/);
    assert.match(headers, /X-Robots-Tag: noindex/);
    probe.set(target.mount + "?tool=setup", index);
    probe.set(target.mount + "ai-guide.md", readFileSync(join(app, "ai-guide.md")));
  }
  return probe;
}

export function pack(dir, dist, target, sha) {
  assert.match(sha ?? "", /^[a-f0-9]{40}$/);
  mkdirSync(dir);
  const assets = join(dir, "assets");
  const app = join(assets, target.slug);
  mkdirSync(assets);
  cpSync(dist, app, { recursive: true, filter: (file) =>
    !(target.slug === "estipdf" && ["_headers", "robots.txt"].some((name) => resolve(file) === resolve(dist, name))) });
  if (target.slug === "estipdf") {
    const headers = readFileSync(join(dist, "_headers"), "utf8");
    assert.match(headers, /^\/\*\r?$/m);
    writeFileSync(join(assets, "_headers"), ["/estipdf", "/estipdf/*"].map((path) =>
      headers.trimEnd().replace(/^\/\*\r?$/m, path)).join("\n\n") + "\n");
  }
  writeFileSync(join(dir, "wrangler.release.json"), JSON.stringify(configFor(target), null, 2) + "\n");
  writeFileSync(join(dir, "source-commit.txt"), sha + "\n");
  return verify(dir, target, sha);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , action, dist, out] = process.argv;
  const env = process.env;
  const target = targetFor(env.GITHUB_REPOSITORY);
  if (action === "select") {
    let channel = channelFor(env);
    if (channel && env.GITHUB_EVENT_NAME === "push") {
      assert.match(env.BEFORE ?? "", /^(?!0{40}$)[a-f0-9]{40}$/);
      assert.match(env.GITHUB_SHA ?? "", /^[a-f0-9]{40}$/);
      const diff = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", env.BEFORE, env.GITHUB_SHA, "--"], { encoding: "utf8" });
      if (!runtimeChanged(diff.split("\0"))) channel = null;
    }
    writeFileSync(env.GITHUB_OUTPUT, "channel=" + (channel ?? "") + "\n", { flag: "a" });
  } else if (action === "package") {
    assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), env.GITHUB_SHA);
    const probes = pack(out, dist, target, env.GITHUB_SHA);
    console.log("Verified " + target.worker + " package: " + [...probes.keys()].join(", "));
  } else throw Error("Expected select or package");
}
