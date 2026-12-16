import { readFile } from "node:fs/promises";

import { SITE_LANGUAGES as LANGS } from "../src/static/_shared/preferences/v1.js";

export { LANGS };
export const CATEGORIES = ["work", "custom", "hobby", "utility"];
export const STATUSES = ["available", "building", "archived"];
export const VISIBILITIES = ["public", "private"];

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));

export async function loadContent() {
  const site = await read("../src/data/site.json");
  const projects = await read("../src/data/projects.json");
  const messages = {};
  for (const lang of LANGS) messages[lang] = await read(`../src/i18n/${lang}.json`);
  validate({ site, projects, messages });
  return { site, projects, messages };
}

function messageEntries(value, prefix = "") {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, child]) => messageEntries(child, prefix ? `${prefix}.${key}` : key));
  }
  return [[prefix, value]];
}

function placeholders(message) {
  const text = Array.isArray(message) ? message.join("\n") : String(message);
  return [...new Set(Array.from(text.matchAll(/\{(\w+)\}/g), (match) => match[1]))].sort();
}

export function validate({ site, projects, messages }) {
  const errors = [];
  const fail = (message) => errors.push(message);

  if (!/^https:\/\/[^/]+$/.test(site.origin)) fail("site.origin은 끝 슬래시 없는 https 주소여야 합니다");

  const koMessages = new Map(messageEntries(messages.ko));
  for (const lang of LANGS.filter((lang) => lang !== "ko")) {
    const translated = new Map(messageEntries(messages[lang]));
    for (const key of translated.keys()) {
      if (!koMessages.has(key)) fail(`i18n: ${lang}에만 있는 키 ${key}`);
    }
    for (const [key, koMessage] of koMessages) {
      if (!translated.has(key)) {
        fail(`i18n: ${lang}에 없는 키 ${key}`);
      } else if (placeholders(koMessage).join(",") !== placeholders(translated.get(key)).join(",")) {
        fail(`i18n: ${key}의 치환 변수가 ko와 ${lang}에서 다릅니다`);
      }
    }
  }

  const ids = new Set();
  for (const project of projects) {
    const where = `projects[${project.id}]`;
    if (!/^[a-z0-9-]+$/.test(project.id)) fail(`${where}: id는 영문 소문자·숫자·하이픈`);
    if (ids.has(project.id)) fail(`${where}: id 중복`);
    ids.add(project.id);
    if (!project.name) fail(`${where}: name 없음`);
    if (!CATEGORIES.includes(project.category)) fail(`${where}: category`);
    if (!STATUSES.includes(project.status)) fail(`${where}: status`);
    if (!VISIBILITIES.includes(project.visibility)) fail(`${where}: visibility`);
    if (typeof project.listed !== "boolean") fail(`${where}: listed는 true/false`);
    for (const lang of LANGS) if (!project.summary?.[lang]) fail(`${where}: summary.${lang} 없음`);
    for (const field of ["url", "repo"]) {
      if (project[field] && !/^https:\/\//.test(project[field])) fail(`${where}: ${field}는 https 주소`);
    }
    if (project.linkLanguages !== undefined && (
        !Array.isArray(project.linkLanguages) || project.linkLanguages.length === 0 ||
        new Set(project.linkLanguages).size !== project.linkLanguages.length ||
        project.linkLanguages.some((lang) => lang === "ko" || !LANGS.includes(lang)) ||
        URL.parse(project.url ?? "")?.origin !== site.origin ||
        !/^https:\/\/[^?#]+\/$/.test(project.url))) {
      fail(`${where}: linkLanguages는 같은 출처의 '/'로 끝나는 공개 주소가 지원하는 기본 언어 외 목록입니다`);
    }
    const url = URL.parse(project.url ?? "");
    if (project.linkLangQuery !== undefined && (project.linkLangQuery !== true ||
        project.linkLanguages !== undefined || url?.origin !== site.origin || url.pathname.startsWith("/tools/"))) {
      fail(`${where}: linkLangQuery는 '/en/' 주소가 아직 없는 /tools/ 밖의 같은 출처 프로젝트에만 씁니다`);
    }
    if (project.repo && project.visibility !== "public") fail(`${where}: 비공개 프로젝트에 repo 링크를 둘 수 없습니다`);
  }

  if (errors.length) throw new Error(`콘텐츠 검증 실패\n- ${errors.join("\n- ")}`);
}
