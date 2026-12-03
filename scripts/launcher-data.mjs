import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const idPattern = /^[a-z][a-z0-9-]{0,49}$/;
const pathPattern = /^\/(?:tools\/)?[a-z][a-z0-9-]{0,49}\/$/;

export function generateLauncherData(registry, projects) {
  if (!Array.isArray(registry)) throw new Error("launcher: expected a list of tool entries");
  const active = new Map(projects.filter((p) => p.listed && p.status === "available").map((p) => [p.id, p]));
  const IDs = new Set();
  const paths = new Set();
  const tools = registry.map((entry) => {
    if (!entry || typeof entry.id !== "string" || !idPattern.test(entry.id)
      || !active.has(entry.id) || IDs.has(entry.id)) {
      throw new Error(`launcher: expected a unique, listed, available project: ${entry?.id}`);
    }
    if (typeof entry.path !== "string" || !pathPattern.test(entry.path) || entry.path === "/tools/"
      || paths.has(entry.path) || typeof entry.english !== "boolean"
      || !Array.isArray(entry.related) || entry.related.length > 3
      || new Set(entry.related).size !== entry.related.length) {
      throw new Error(`launcher: invalid path, language support or related list: ${entry.id}`);
    }
    IDs.add(entry.id);
    paths.add(entry.path);
    const { name, nameEn } = active.get(entry.id);
    // Include only the fields the browser needs. The project registry is not public data.
    return { id: entry.id, name, ...(nameEn ? { nameEn } : {}), path: entry.path,
      english: entry.english, related: [...entry.related] };
  });
  for (const entry of tools) {
    if (entry.related.some((id) => !IDs.has(id) || id === entry.id)) {
      throw new Error(`launcher: related tools must be explicitly registered and different: ${entry.id}`);
    }
  }
  return { version: 1, tools };
}

export async function buildLauncherData(output, projects) {
  const file = new URL("../src/data/launcher.json", import.meta.url);
  const registry = JSON.parse(await readFile(file, "utf8"));
  const target = join(output, "_shared", "launcher");
  await mkdir(target, { recursive: true });
  await writeFile(join(target, "tools-v1.json"),
    `${JSON.stringify(generateLauncherData(registry, projects), null, 2)}\n`);
}
