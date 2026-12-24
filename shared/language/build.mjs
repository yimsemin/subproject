// 빌드한 한국어 index.html에서 ko/, en/ 화면을 만든다. 기준: docs/shared-language.md
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const socialLocales = { ko: "ko_KR", en: "en_US" };
const attributes = { label: "aria-label", placeholder: "placeholder", content: "content", alt: "alt", title: "title" };
const tags = /<[a-z][a-z0-9]*\s(?:[^>"']|"[^"]*"|'[^']*')*>/g;
const runtime = "subproject/language.js";

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const attribute = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const setAttribute = (tag, name, value) => tag.replace(new RegExp(`(\\s${name}=)"[^"]*"`), (_, start) => `${start}"${escape(value)}"`);

function keysOf(messages, prefix = "") {
  return Object.entries(messages).flatMap(([key, value]) =>
    value && typeof value === "object" ? keysOf(value, `${prefix}${key}.`) : [prefix + key]).sort();
}

export function translate(html, messages, where) {
  const text = (key) => {
    const value = messages[key] ?? key.split(".").reduce((node, part) => node?.[part], messages);
    assert(typeof value === "string" && value.trim(), `${where}: missing message "${key}"`);
    return value;
  };
  let marked = 0;
  let replaced = 0;
  const next = html.replace(tags, (tag) => {
    if (attribute(tag, "data-i18n")) marked += 1;
    let result = tag;
    for (const [suffix, name] of Object.entries(attributes)) {
      const key = attribute(tag, `data-i18n-${suffix}`);
      if (!key) continue;
      const target = suffix === "label" && tag.startsWith("<optgroup") ? "label" : name;
      assert(attribute(tag, target) !== undefined, `${where}: data-i18n-${suffix}="${key}" needs a ${target} attribute`);
      result = setAttribute(result, target, text(key));
    }
    return result;
  }).replace(/(<([a-z][a-z0-9]*)\s(?:[^>"']|"[^"]*"|'[^']*')*>)([^<]*)(?=<\/\2\s*>)/g, (all, open) => {
    const key = attribute(open, "data-i18n");
    if (!key) return all;
    replaced += 1;
    return open + escape(text(key));
  });
  assert.equal(replaced, marked, `${where}: an element with data-i18n must contain only text`);
  return next;
}

// 언어 화면은 한 단계 깊다. "./"와 "#…", "?…"는 현재 화면을 가리키므로 그대로 둔다.
const deepen = (html) => html.replace(tags, (tag) =>
  tag.replace(/(\s(?:src|href|poster)=")(?!\/|#|\?|\.\/"|"|[a-z][a-z0-9+.-]*:)(?:\.\/)?/gi, (_, start) => `${start}../`));

function assertTranslated(html, where) {
  const visible = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<([a-z][a-z0-9]*)\s(?:[^>]*\s)?lang="ko"[^>]*>[^<]*<\/\1>/g, "");
  const left = visible.split("\n").find((line) => /[가-힣]/.test(line));
  assert(!left, `${where}: untranslated text: ${left?.trim()}`);
}

/**
 * dist     빌드 결과 폴더. index.html은 한국어 화면이다.
 * url      공개 주소. 예: https://subproject.kr/pptx/
 * messages { ko, en } 화면 문구. data-i18n 표식을 쓰지 않는 앱은 생략한다.
 * pages    { en: { title, description, socialDescription?, image?, imageAlt? } } 검색·공유 문구
 * legacyKey 앱이 전에 언어를 저장하던 localStorage 키
 */
export function localizePages({ dist, url, messages = {}, pages = {}, legacyKey }) {
  assert(/^https:\/\/[^?#]+\/$/.test(url), "url must be a public address that ends with /");
  const languages = ["ko", ...Object.keys(pages)];
  const addressOf = (language) => language === "ko" ? url : `${url}${language}/`;
  const file = join(dist, "index.html");
  const source = readFileSync(file, "utf8");
  assert(/<html\s[^>]*lang="ko"/.test(source), "index.html must be the Korean page");
  assert(!source.includes(runtime), "index.html already has language pages; build it again first");
  assert(!/<base\s/i.test(source), "index.html must not use <base>");

  const alternates = [...languages.map((language) => [language, addressOf(language)]), ["x-default", url]]
    .map(([language, href]) => `    <link rel="alternate" hreflang="${language}" href="${href}" />\n`).join("");
  const legacy = legacyKey ? ` data-legacy-key="${escape(legacyKey)}"` : "";
  let korean = source
    // 다른 스크립트보다 먼저 언어 주소를 정한다.
    .replace(/<head(?:\s[^>]*)?>/, (head) =>
      `${head}\n    <script src="${runtime}" data-languages="${languages.join(" ")}"${legacy}></script>`)
    .replace("</head>", () => `${alternates}  </head>`);
  if (!/<link\s[^>]*rel="canonical"/.test(korean)) {
    korean = korean.replace("</head>", () => `  <link rel="canonical" href="${url}" />\n  </head>`);
  }
  // charset 선언은 문서 앞 1024바이트 안에 있어야 한다.
  assert(Buffer.from(korean).subarray(0, 1024).includes("charset="), "index.html must declare its charset first");
  if (messages.ko) translate(korean, messages.ko, "ko");

  mkdirSync(join(dist, "subproject"), { recursive: true });
  cpSync(fileURLToPath(new URL("language.js", import.meta.url)), join(dist, runtime));
  const write = (language, html) => {
    mkdirSync(join(dist, language), { recursive: true });
    writeFileSync(join(dist, language, "index.html"), deepen(html));
  };
  const translated = Object.entries(pages).map(([language, page]) => {
    assert(socialLocales[language], `Unsupported language: ${language}`);
    for (const key of ["title", "description"]) assert(page[key]?.trim(), `pages.${language}: missing "${key}"`);
    if (messages.ko || messages[language]) {
      assert.deepEqual(keysOf(messages[language] ?? {}), keysOf(messages.ko ?? {}), `${language}: message keys differ from ko`);
    }
    const social = page.socialDescription ?? page.description;
    const image = page.image && new URL(page.image, url).href;
    const meta = {
      description: page.description, "og:title": page.title, "og:description": social,
      "twitter:title": page.title, "twitter:description": social,
      "og:url": addressOf(language), "og:locale": socialLocales[language],
      ...(image ? { "og:image": image, "twitter:image": image } : {}),
      ...(page.imageAlt ? { "og:image:alt": page.imageAlt, "twitter:image:alt": page.imageAlt } : {}),
    };
    const html = translate(korean, messages[language] ?? {}, language)
      .replace(/(<html\s[^>]*lang=")ko"/, (_, start) => `${start}${language}"`)
      .replace(/(<title[^>]*>)[^<]*(<\/title>)/, (_, open, close) => open + escape(page.title) + close)
      .replace(/<meta\s(?:[^>"']|"[^"]*"|'[^']*')*>/g, (tag) => {
        const name = attribute(tag, "name") ?? attribute(tag, "property");
        return name && Object.hasOwn(meta, name) ? setAttribute(tag, "content", meta[name]) : tag;
      })
      .replace(/<link\s[^>]*rel="canonical"[^>]*>/, (tag) => setAttribute(tag, "href", addressOf(language)));
    assertTranslated(html, language);
    return [language, html];
  });
  writeFileSync(file, korean);
  write("ko", korean);
  for (const [language, html] of translated) write(language, html);
  return languages;
}
