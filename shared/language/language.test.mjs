import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { localizePages } from "./build.mjs";

const url = "https://subproject.kr/sample/";
const page = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <title>견본</title>
    <meta
      name="description"
      content="설명"
    />
    <meta property="og:locale" content="ko_KR" />
    <link rel="stylesheet" href="src/app.css" />
  </head>
  <body>
    <h1 data-i18n="title">견본</h1>
    <button data-i18n="states.save" aria-label="저장하기" data-i18n-label="saveLabel">저장</button>
    <select data-sp-tool-language><option value="ko" lang="ko">한국어</option><option value="en" lang="en">English</option></select>
    <a href="#top">Top</a><a href="./">Here</a><img src="./src/a.png" alt="">
    <script src="src/app.js"></script>
  </body>
</html>
`;
const ko = { title: "견본", states: { save: "저장" }, saveLabel: "저장하기" };
const en = { title: "Sample", states: { save: "Save" }, saveLabel: 'Save "now"' };
const pages = { en: { title: "Sample | Tool", description: "About $& it" } };

function build(t, source = page, options = {}) {
  const dist = mkdtempSync(join(tmpdir(), "language-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  writeFileSync(join(dist, "index.html"), source);
  const run = () => localizePages({ dist, url, messages: { ko, en }, pages, ...options });
  return { dist, run, read: (file) => readFileSync(join(dist, file), "utf8") };
}

test("language pages carry their own text, metadata and working file addresses", (t) => {
  const { run, read } = build(t);
  assert.deepEqual(run(), ["ko", "en"]);
  const html = read("en/index.html");
  for (const part of ['<html lang="en">', "<title>Sample | Tool</title>", 'content="About $&amp; it"', 'content="en_US"',
    '<h1 data-i18n="title">Sample</h1>', ">Save</button>", 'aria-label="Save &quot;now&quot;"',
    'href="../src/app.css"', 'src="../src/a.png"', 'src="../src/app.js"', 'src="../subproject/language.js"',
    'href="#top"', 'href="./"', `rel="canonical" href="${url}en/"`, `hreflang="en" href="${url}en/"`]) {
    assert(html.includes(part), part);
  }
  assert(read("index.html").includes('href="src/app.css"'));
  assert(read("ko/index.html").includes(`rel="canonical" href="${url}"`));
  assert(read("ko/index.html").includes('href="../src/app.css"'));
});

test("shared settings load before the app's own files, and themes are opt-in", (t) => {
  const plain = build(t);
  plain.run();
  const html = plain.read("en/index.html");
  assert(html.includes('src="../subproject/preferences.js"></script>'));
  assert(html.indexOf("subproject/preferences.css") < html.indexOf("src/app.css"));
  assert(existsSync(join(plain.dist, "subproject/preferences.css")));
  const themed = build(t, page, { theme: true, legacyThemeKey: "sample.theme" });
  themed.run();
  assert(themed.read("index.html").includes('src="subproject/preferences.js" data-theme data-legacy-theme-key="sample.theme"></script>'));
});

test("a Korean-only app gets one language without links to other languages", (t) => {
  const { run, read } = build(t, page, { messages: { ko }, pages: {} });
  assert.deepEqual(run(), ["ko"]);
  assert(!read("index.html").includes("hreflang"));
  assert(read("ko/index.html").includes(`rel="canonical" href="${url}"`));
});

test("tags that belong to the Korean page only do not reach other languages", (t) => {
  const source = page.replace("  </head>", '    <meta property="og:locale:alternate" content="en_US" />\n    <link rel="manifest" href="/sample/a.webmanifest" />\n' +
    '    <script type="application/ld+json">{"name":"견본"}</script>\n  </head>');
  const { run, read } = build(t, source, { pages: { en: { ...pages.en, manifest: "en/a.webmanifest" } } });
  run();
  const html = read("en/index.html");
  assert(!html.includes("ld+json") && !html.includes("locale:alternate"));
  assert(html.includes('href="/sample/en/a.webmanifest"'));
  assert(html.includes('<option value="en" selected'));
  assert(read("index.html").includes("ld+json"));
});

test("missing translations stop the build before any page is written", (t) => {
  const cases = [
    [page, { messages: { ko, en: { ...en, saveLabel: undefined } } }, /missing message/],
    [page, { messages: { ko, en: { ...en, extra: "x" } } }, /keys differ/],
    [page.replace('<a href="#top">Top', '<a href="#top">위로'), {}, /untranslated text/],
    [page.replace("<title>", '<title data-i18n="title">'), {}, /title differs/],
    [page.replace(">저장</button>", "><b>저장</b></button>"), {}, /only text/],
  ];
  for (const [source, options, error] of cases) {
    const { dist, run, read } = build(t, source, options);
    assert.throws(run, error);
    assert.equal(read("index.html"), source);
    assert(!existsSync(join(dist, "en/index.html")));
  }
});

const script = readFileSync(new URL("language.js", import.meta.url), "utf8");
function visit(href, { lang = "ko", saved = {}, blocked = false, readOnly = false, legacyKey, links = [], choices = [], languages = "ko en", root = url } = {}) {
  const store = new Map(Object.entries(saved));
  const state = { replaced: null };
  const location = { href, replace(next) { state.replaced = String(next); } };
  const events = {};
  const picker = { value: "ko", matches: () => true };
  const context = {
    URL, location,
    history: { state: 7, replaceState(value, _title, next) { assert.equal(value, 7); location.href = String(next); } },
    document: {
      currentScript: { src: root + "subproject/language.js", dataset: { languages, legacyKey } },
      documentElement: { lang },
      addEventListener: (type, listener) => { events[type] = listener; },
      querySelectorAll: (selector) => selector.startsWith("a[href]")
        ? links.map((link) => ({ getAttribute: () => link.href, setAttribute: (_, value) => { link.href = value; } }))
        : selector.startsWith("a[data-sp-language-link]") ? choices : [picker],
    },
    get localStorage() {
      if (blocked) throw Error("blocked");
      return { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => {
        if (readOnly) throw Error("full");
        store.set(key, value);
      } };
    },
  };
  vm.runInNewContext(script, context);
  events.DOMContentLoaded();
  return { state, location, store, picker, api: context.subProjectLanguage, html: context.document.documentElement,
    pick(value) { picker.value = value; events.change({ target: picker }); } };
}

test("the address decides first, then the shared choice, then an app's old choice", () => {
  assert.equal(visit(url).state.replaced, null);
  assert.equal(visit(url + "?x=1#h", { saved: { "subproject.lang": "en" } }).state.replaced, url + "en/?x=1#h");
  assert.equal(visit(url + "?lang=en&x=1#h").state.replaced, url + "en/?x=1#h");
  assert.equal(visit(url + "en/?lang=ko", { lang: "en" }).state.replaced, url);
  assert.equal(visit(url + "?lang=en&lang=ko").state.replaced, null);
  const korean = visit(url + "ko/", { saved: { "subproject.lang": "en" } });
  assert.equal(korean.state.replaced, null);
  assert.equal(korean.store.get("subproject.lang"), "ko");
  const old = { legacyKey: "sample.locale", saved: { "sample.locale": "en" } };
  assert.equal(visit(url, old).state.replaced, url + "en/");
  assert.equal(visit(url, { ...old, saved: { ...old.saved, "subproject.lang": "ko" } }).state.replaced, null);
  // 언어 화면이 없는 서버가 한국어 화면을 돌려줘도 새로고침을 반복하지 않는다.
  assert.equal(visit(url + "en/", { lang: "ko" }).state.replaced, null);
});

test("choosing a language keeps the page open, even when storage is blocked", () => {
  for (const blocked of [false, true]) {
    const page = visit(url + "en/?x=1#h", { lang: "en", blocked });
    assert.equal(page.picker.value, "en");
    const seen = [];
    page.api.onChange((language) => seen.push(language));
    page.pick("ko");
    assert.equal(page.location.href, url + "?x=1#h");
    assert.equal(page.html.lang, "ko");
    page.pick("en");
    page.pick("fr");
    assert.equal(page.location.href, url + "en/?x=1#h");
    assert.deepEqual(seen, ["ko", "en"]);
    assert.equal(page.state.replaced, null);
    if (!blocked) assert.equal(page.store.get("subproject.lang"), "en");
  }
});

test("links keep their target after the language changes in place", () => {
  const targets = ["NOTICES.md", "../NOTICES.md", "#top", "./", "?x=1", "/pptx/", "https://example.com/a", "mailto:a@example.com", ""];
  const links = targets.map((href) => ({ href }));
  const page = visit(url + "en/", { lang: "en", links });
  page.pick("ko");
  assert.deepEqual(links.map(({ href }) => href), [url + "en/NOTICES.md", url + "NOTICES.md", ...targets.slice(2)]);
  page.pick("en");
  assert.equal(links[1].href, url + "NOTICES.md");
});

// 홈페이지는 언어마다 화면이 따로 있고 링크로 옮긴다.
test("the home page moves to the saved language and saves a choice before leaving", () => {
  const home = "https://subproject.kr/";
  const open = (href, options = {}) => {
    const events = {};
    const link = { dataset: { spLanguageLink: options.lang === "en" ? "ko" : "en" }, addEventListener: (type, action) => { events[type] = action; } };
    return { ...visit(href, { root: home, choices: [link], ...options }), link, events };
  };
  assert.equal(open(home + "?tag=a&tag=b#main", { saved: { "subproject.lang": "en" } }).state.replaced, home + "en/?tag=a&tag=b#main");
  const korean = open(home + "?tag=a#main");
  assert.equal(korean.state.replaced, null);
  assert.equal(korean.link.href, "/en/?tag=a#main");
  const english = open(home + "en/?tag=a#main", { lang: "en", saved: { "subproject.lang": "ko" } });
  assert.equal(english.state.replaced, null);
  assert.equal(english.link.href, "/?tag=a#main");
  for (const type of ["click", "auxclick", "contextmenu"]) {
    english.store.set("subproject.lang", "en");
    english.events[type]();
    assert.equal(english.store.get("subproject.lang"), "ko", type);
  }
  assert.equal(open(home + "en/?lang=ko", { lang: "en" }).state.replaced, home);
  assert.equal(open(home + "?lang=ko&tag=a").location.href, home + "?tag=a");
});

test("a Korean choice that cannot be saved stays in the address", () => {
  const saved = { "subproject.lang": "en" };
  for (const options of [{ saved, readOnly: true }, { blocked: true }]) {
    const page = visit(url + "?lang=ko#h", options);
    assert.equal(page.state.replaced, null);
    assert.equal(page.location.href, url + "?lang=ko#h");
  }
});

test("a Korean-only app does not overwrite the saved English choice", () => {
  const page = visit(url, { saved: { "subproject.lang": "en" }, languages: "ko" });
  assert.equal(page.state.replaced, null);
  assert.equal(page.store.get("subproject.lang"), "en");
});
