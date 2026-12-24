// 나란히 받아 둔 앱·도구 저장소가 공통 기준을 쓰는지 한 번에 확인한다: npm run check:apps
// 각 저장소를 먼저 설치하고 빌드해 둔다. 기준: docs/app-standard.md#여러-저장소를-한-번에-확인하기
import assert from "node:assert/strict";
import { existsSync, globSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { loadConfig, pack, targetFor } from "../.github/actions/static-worker-release/package.mjs";
import { checkSharedFiles, sharedFiles } from "../shared/files.mjs";
import { loadContent } from "./content.mjs";

const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const parent = resolve(process.argv[2] ?? "..");
const own = json("package.json");
const source = `https://codeload.github.com/yimsemin/subproject/tar.gz/v${own.version}`;
const skip = ["**/node_modules/**", "**/.cache/**"];
const covered = new Set();
let failed = false;

async function check(dir) {
  const errors = [];
  const step = async (name, action) => {
    try { await action(); } catch (error) { errors.push(`${name}: ${error.message.split("\n")[0]}`); }
  };
  const lock = json(join(dir, "package-lock.json"));
  await step("공용 코드 버전", () => {
    const entry = lock.packages["node_modules/subproject"];
    assert.equal(json(join(dir, "package.json")).devDependencies.subproject, source, "package.json is not the latest version");
    assert.deepEqual([entry.version, entry.resolved], [own.version, source], "package-lock.json is not the latest version");
    assert(entry.integrity, "package-lock.json has no integrity value");
    assert.equal(json(join(dir, "node_modules/subproject/package.json")).version, own.version, "installed package is not the latest version");
  });
  await step("설치한 공용 코드", () => {
    for (const file of globSync("shared/**/*.{js,mjs,css}", { exclude: ["**/*.test.mjs"] })) {
      assert(readFileSync(file).equals(readFileSync(join(dir, "node_modules/subproject", file))), `${file} differs from this repository`);
    }
  });
  const builds = globSync("**/subproject/language.js", { cwd: dir, exclude: skip }).map((file) => dirname(dirname(file)));
  await step("빌드의 공용 파일", () => {
    assert(builds.length, "no build found");
    for (const build of builds) checkSharedFiles(join(dir, build));
  });
  await step("직접 둔 파일", () => {
    const outside = { cwd: dir, exclude: [...skip, "**/dist*/**"] };
    const found = globSync("**/{_headers,robots.txt,sitemap.xml}", outside);
    assert.deepEqual(found, [], `remove ${found.join(", ")}`);
    const copies = globSync(`**/{${Object.keys(sharedFiles).map((file) => file.split("/")[1]).join(",")}}`, outside)
      .filter((file) => Object.values(sharedFiles).some((name) => readFileSync(join(dir, file)).equals(readFileSync(name))));
    assert.deepEqual(copies, [], `remove ${copies.join(", ")}`);
  });
  await step("작업 지침", () => {
    assert(["app-standard.md", "tool-standard.md"].some((file) => readFileSync(join(dir, "AGENTS.md"), "utf8").includes(file)),
      "AGENTS.md does not link the shared standard");
  });
  await step("배포", async () => {
    const workflows = globSync(".github/workflows/*.yml", { cwd: dir }).map((file) => readFileSync(join(dir, file), "utf8")).join("\n");
    assert(workflows.includes("static-worker-release@main"), "workflow does not use static-worker-release@main");
    const file = join(dir, "scripts/release.config.mjs");
    if (!existsSync(file)) {
      for (const slug of readdirSync(join(dir, "dist/tools"))) covered.add(`/tools/${slug}/`);
      return;
    }
    const config = await loadConfig(file);
    const target = targetFor(config.repository, config, "production");
    covered.add(target.mount);
    const dist = /^\s+dist: .*?([\w./-]+)(?:' \}\})?$/m.exec(workflows)?.[1] ?? "dist";
    const temp = mkdtempSync(join(tmpdir(), "check-apps-"));
    const cwd = process.cwd();
    try {
      process.chdir(dir);
      pack(join(temp, "package"), dist, target, "0".repeat(40), resolve("node_modules/subproject"));
    } finally {
      process.chdir(cwd);
      rmSync(temp, { recursive: true, force: true });
    }
  });
  return errors;
}

const dirs = readdirSync(parent, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  .map((entry) => join(parent, entry.name))
  .filter((dir) => existsSync(join(dir, "package.json")) && json(join(dir, "package.json")).devDependencies?.subproject);
assert(dirs.length, `공용 코드를 설치한 저장소가 없습니다: ${parent}`);
for (const dir of dirs) {
  const errors = await check(dir);
  failed ||= errors.length > 0;
  console.log(`${errors.length ? "✗" : "✓"} ${dir.slice(parent.length + 1)}${errors.map((error) => `\n  - ${error}`).join("")}`);
}
// 새 앱을 목록에만 올리고 공통 기준을 빠뜨리는 일을 막는다.
const { site, projects } = await loadContent();
const missing = projects.filter(({ url }) => url?.startsWith(`${site.origin}/`) && url !== `${site.origin}/`)
  .map(({ url }) => url.slice(site.origin.length)).filter((path) => !covered.has(path));
if (missing.length) console.log(`✗ 확인하지 못한 공개 주소: ${missing.join(", ")}`);
if (failed || missing.length) process.exit(1);
