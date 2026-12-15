import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const destination = process.argv[2];
if (!destination || !path.isAbsolute(destination)) throw new Error("Specify an absolute, empty package directory");
if ((await readdir(destination)).length) throw new Error("Preview package directory must be empty");

const mode = process.argv[3] ?? "production";
if (!["production", "preview"].includes(mode)) throw new Error("Invalid package mode");
const check = spawnSync("npm", ["run", mode === "preview" ? "build:workers" : "check"], { stdio: "inherit", shell: process.platform === "win32" });
if (check.status !== 0) process.exit(check.status || 1);

const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
const { compatibility_date, assets } = config;
await cp("dist-worker/assets", path.join(destination, "assets"), { recursive: true });
await mkdir(path.join(destination, "src"));
await mkdir(path.join(destination, "dist-worker"));
await cp("src/worker.mjs", path.join(destination, "src/worker.mjs"));
await cp("dist-worker/localized.mjs", path.join(destination, "dist-worker/localized.mjs"));
await writeFile(path.join(destination, "wrangler.preview.json"), JSON.stringify({
  name: "subproject",
  main: "src/worker.mjs",
  compatibility_date,
  workers_dev: false,
  preview_urls: true,
  assets: { ...assets, directory: "assets" },
  previews: {},
}, null, 2) + "\n");
