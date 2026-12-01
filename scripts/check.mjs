import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { LANGS, loadContent } from "./content.mjs";

const { site, projects } = await loadContent();
const errors = [];
const fail = (message) => errors.push(message);

const pages = { ko: "dist/index.html", en: "dist/en/index.html" };
const listed = projects.filter((p) => p.listed);
const allowed = new Set([site.origin, site.github, ...projects.flatMap((p) => [p.url, p.repo]).filter(Boolean)]);

for (const [lang, page] of [...LANGS.map((lang) => [lang, pages[lang]]), [null, "dist/404.html"]]) {
  const html = await readFile(page, "utf8");
  if (lang) {
    if (!html.includes(`<html lang="${lang}">`)) fail(`${page}: html lang`);
    if (html.split('class="project"').length - 1 !== listed.length) fail(`${page}: 프로젝트 수가 listed와 다릅니다`);
    for (const project of projects.filter((p) => !p.listed)) {
      for (const text of [project.name, project.summary[lang]]) {
        if (html.includes(text)) fail(`${page}: listed:false 프로젝트 "${project.id}"가 노출됩니다`);
      }
    }
  }

  for (const [, attribute, value] of html.matchAll(/\s(href|src|srcset)="([^"]+)"/g)) {
    const links = attribute === "srcset"
      ? value.split(",").map((candidate) => candidate.trim().split(/\s+/, 1)[0])
      : [value];
    for (const link of links) {
      if (link.startsWith("/") && !link.startsWith("//")) {
        const path = link.split(/[?#]/, 1)[0];
        const file = path.endsWith("/") ? `${path}index.html` : path;
        if (!existsSync(`dist${file}`)) fail(`${page}: 없는 로컬 파일 ${path}`);
      } else if (/^(https?:)?\/\//.test(link)) {
        if (!allowed.has(link) && !allowed.has(link.replace(/\/$/, "")) && !link.startsWith(`${site.origin}/`)) {
          fail(`${page}: 데이터에 없는 외부 링크 ${link}`);
        }
      }
    }
  }
}

const css = await readFile("dist/style.css", "utf8");
for (const match of css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) {
  const px = match[2] === "px" ? Number(match[1]) : Number(match[1]) * 17;
  if (px < 16) fail(`style.css: 12pt(16px)보다 작은 글자 ${match[0]}`);
}

if (errors.length) {
  console.error(`check 실패\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`check ok: ${listed.length} listed / ${projects.length - listed.length} hidden`);
