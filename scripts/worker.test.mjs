import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import worker from "../src/worker.mjs";

const origin = "https://subproject.kr";
const request = (path, method = "GET") => new Request(`${origin}${path}`, { method });
const env = {
  ASSETS: { fetch: (req) => new Response("assets", { headers: { "Test-Asset-URL": req.url } }) },
};

test("only one explicit English language parameter overrides the static root", async () => {
  const response = worker.fetch(request("/?lang=en&utm_source=sample"), env);
  assert.equal(response.headers.get("Content-Language"), "en");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(await response.text(), /<html lang="en">/);
  for (const path of ["/", "/?lang=ko", "/?lang=en&lang=ko", "/?lang=EN", "/robots.txt?lang=en"]) {
    const candidate = worker.fetch(request(path), env);
    assert.equal(candidate.headers.get("Test-Asset-URL"), `${origin}${path}`);
  }
  const head = worker.fetch(request("/?lang=en", "HEAD"), env);
  assert.equal(await head.text(), "");
  assert.equal(head.headers.get("Content-Language"), "en");
});

test("legacy English paths redirect only safe methods and preserve other query parameters", () => {
  for (const path of ["/en", "/en/", "/en/index", "/en/index.html"]) {
    const response = worker.fetch(request(`${path}?lang=ko&tag=1&tag=2`), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/?lang=en&tag=1&tag=2");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(worker.fetch(request("/en/?tag=1", "POST"), env).headers.get("Test-Asset-URL"),
    `${origin}/en/?tag=1`);
  assert.equal(worker.fetch(request("/en/another"), env).headers.get("Test-Asset-URL"),
    `${origin}/en/another`);
});

test("only exact mount roots get a temporary slash-preserving redirect", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  for (const path of ["/pptx", "/blockplan", "/estipdf", "/uthabiti", "/moru"]) {
    assert.ok(config.assets.run_worker_first.includes(path), "Asset routing must invoke the Worker for " + path);
    for (const method of ["GET", "HEAD"]) {
      const response = worker.fetch(request(`${path}?lang=en&x=1&x=2`, method), env);
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("Location"), `${path}/?lang=en&x=1&x=2`);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
    }
    for (const adjacent of [`${path}/`, `${path}-next`, `${path}/app.js`]) {
      assert.equal(worker.fetch(request(adjacent), env).headers.get("Test-Asset-URL"), `${origin}${adjacent}`);
    }
    assert.equal(worker.fetch(request(path, "POST"), env).headers.get("Test-Asset-URL"), `${origin}${path}`);
  }
});

test("portfolio links pass English only to opted-in bilingual tools", async () => {
  function links(html) {
    const rows = html.match(/<li class="project"[\s\S]*?<\/li>\n/g);
    return new Set(rows.flatMap((row) => [...row.matchAll(/href="([^"]+)"/g)].map((match) => match[1])));
  }
  const ko = links(await readFile("dist-worker/assets/index.html", "utf8"));
  const en = links(await worker.fetch(request("/?lang=en"), env).text());
  const bilingual = ["wakeup", "simple-light", "videoready", "qr", "hwp-hwpx", "screen-clip", "scanlook", "tracktxt"].map((id) => `${origin}/tools/${id}/`);
  for (const link of bilingual) {
    assert.ok(ko.has(link), link);
    assert.ok(en.delete(`${link}?lang=en`), link);
    ko.delete(link);
  }
  const uthabiti = `${origin}/uthabiti/`;
  assert.ok(ko.delete(uthabiti), "Uthabiti uses its canonical URL in Korean");
  assert.ok(en.delete(`${uthabiti}?lang=en`), "Uthabiti carries English from the English catalog");
  assert.ok(ko.has(`${origin}/pptx/`), "PPTX is not opted in");
  assert.deepEqual(en, ko, "all other project links must remain unchanged");
});

const trainingAgents = `
__usage_ai-training GPTBot ClaudeBot anthropic-ai Google-Extended Applebot-Extended
meta-externalagent FacebookBot Amazonbot CCBot MistralAI-Training Bytespider TikTokSpider
cohere-training-data-crawler DeepSeekBot QwenBot ERNIEBot ChatGLM-Spider Hunyuan PanguBot
KimiBot MoonshotBot YiBot AI2Bot Ai2Bot-Dolma GoogleOther YandexAdditional YandexAdditionalBot
Diffbot omgili Webzio-Extended Timpibot ImagesiftBot img2dataset LAIONDownloader ICC-Crawler Cotoyogi
`.trim().split(/\s+/);

// RFC 9309: a crawler follows its own group (else "*"); the longest matching rule wins, Allow on ties.
function allowed(robots, agent, path) {
  const groups = robots.split("\n\n").map((block) => block.split("\n"));
  const named = (name) => groups.find((lines) => lines.includes(`User-agent: ${name}`));
  const rules = (named(agent) ?? named("*")).flatMap((line) => {
    const match = line.match(/^(Allow|Disallow): (.+)$/);
    if (!match) return [];
    const [, kind, pattern] = match;
    const prefix = pattern.replace(/\$$/, "");
    const matches = pattern.endsWith("$") ? path === prefix : path.startsWith(prefix);
    return matches ? [{ allow: kind === "Allow", length: pattern.length }] : [];
  });
  rules.sort((a, b) => b.length - a.length || Number(b.allow) - Number(a.allow));
  return rules[0]?.allow ?? true;
}

test("training crawlers may read only the home page and /tools/", async () => {
  const robots = await readFile("dist-worker/assets/robots.txt", "utf8");
  for (const agent of trainingAgents) {
    for (const path of ["/", "/?lang=en", "/tools/", "/tools/wakeup/", "/robots.txt", "/sitemap.xml", "/tools/sitemap.xml"]) {
      assert.equal(allowed(robots, agent, path), true, `${agent} ${path}`);
    }
    for (const path of ["/pptx/", "/blockplan/", "/estipdf/", "/estipdf/ai-guide.md", "/uthabiti/", "/moru/", "/en/", "/tools", "/style.css", "/?utm_source=x"]) {
      assert.equal(allowed(robots, agent, path), false, `${agent} ${path}`);
    }
  }
  for (const agent of ["Googlebot", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Claude-User", "cohere-ai"]) {
    assert.equal(allowed(robots, agent, "/pptx/"), true, agent);
    assert.equal(allowed(robots, agent, "/estipdf/"), false, agent);
  }
});

test("robots restricts only mounted EstiPDF and grants a single exact guide exception", async () => {
  const expected = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /estipdf/",
    "",
    "User-agent: ChatGPT-User",
    "User-agent: Claude-User",
    "User-agent: Perplexity-User",
    "User-agent: Meta-ExternalFetcher",
    "Allow: /",
    "Disallow: /estipdf/",
    "Allow: /estipdf/ai-guide.md$",
    "",
    ...trainingAgents.map((agent) => `User-agent: ${agent}`),
    "Allow: /$",
    "Allow: /?lang=",
    "Allow: /tools/",
    "Allow: /robots.txt",
    "Allow: /sitemap.xml",
    "Disallow: /",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    `Sitemap: ${origin}/tools/sitemap.xml`,
    "",
  ].join("\n");
  for (const file of ["dist/robots.txt", "dist-worker/assets/robots.txt"]) {
    assert.equal(await readFile(file, "utf8"), expected, file);
  }
});

test("the old bare tools index goes home, not the individual mounts", () => {
  for (const method of ["GET", "HEAD"]) {
    const response = worker.fetch(request("/tools?lang=en&tag=a&tag=b", method), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/?lang=en&tag=a&tag=b");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  const app = "/tools/wakeup/";
  assert.equal(worker.fetch(request(app), env).headers.get("Test-Asset-URL"), origin + app);
  assert.equal(worker.fetch(request("/tools", "POST"), env).headers.get("Test-Asset-URL"), origin + "/tools");
});

test("published Korean and English homes offer one accessible appearance picker", async () => {
  const pages = [[
    await readFile("dist-worker/assets/index.html", "utf8"), "화면 테마", "English",
  ], [await worker.fetch(request("/?lang=en"), env).text(), "Appearance", "한국어"]];
  for (const [html, label, language] of pages) {
    const header = html.match(/<header class="site-header">([\s\S]*?)<\/header>/)?.[1] ?? "";
    assert.match(header, new RegExp('aria-label="' + label + '" data-theme-preference hidden'));
    assert.match(header, new RegExp('>' + language + "</a>"));
    if (language === "한국어") assert.match(header, /href="\/\?lang=ko"/);
    assert.deepEqual([...header.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]), ["system", "light", "dark"]);
    assert.match(header, /srcset="\/logo-dark\.png"/);
    assert.match(header, /src="\/logo-light\.png"/);
  }
});

test("appearance shares the documented preference, follows system, and degrades without storage", async () => {
  const source = await readFile("dist-worker/assets/filter.js", "utf8");
  function run(initial, blocked = false) {
    const attributes = {};
    const logo = {};
    let change, onStorage;
    const picker = { hidden: true, addEventListener: (name, action) => { assert.equal(name, "change"); change = action; } };
    const writes = [];
    const storage = {
      getItem: (key) => { assert.equal(key, "subproject.theme"); if (blocked) throw Error("blocked"); return initial; },
      setItem: (...entry) => { if (blocked) throw Error("blocked"); writes.push(entry); },
    };
    runInNewContext(source, {
      document: { documentElement: { dataset: attributes }, querySelectorAll: () => [],
        querySelector: (selector) => selector === "[data-theme-preference]" ? picker : logo },
      window: { localStorage: storage, addEventListener: (name, action) => { assert.equal(name, "storage"); onStorage = action; } },
    });
    return { attributes, logo, picker, writes,
      choose(value) { picker.value = value; change(); },
      storageEvent(key, value, area = storage) { onStorage({ key, newValue: value, storageArea: area }); } };
  }
  const site = run("dark");
  assert.equal(site.picker.hidden, false);
  assert.equal(site.attributes.theme, "dark");
  assert.equal(site.logo.media, "all");
  assert.deepEqual(site.writes, []);
  site.choose("light");
  assert.equal(site.attributes.theme, "light");
  assert.equal(site.logo.media, "not all");
  assert.deepEqual(site.writes, [["subproject.theme", "light"]]);
  site.storageEvent("other.key", "dark");
  site.storageEvent("subproject.theme", "dark", {});
  assert.equal(site.attributes.theme, "light");
  site.storageEvent("subproject.theme", "system");
  assert.equal(site.attributes.theme, undefined);
  assert.equal(site.logo.media, "(prefers-color-scheme: dark)");
  site.storageEvent("subproject.theme", "dark");
  site.storageEvent(null, null);
  assert.equal(site.picker.value, "system");
  const blocked = run(null, true);
  assert.equal(blocked.picker.value, "system");
  blocked.choose("dark");
  assert.equal(blocked.attributes.theme, "dark");
  assert.deepEqual(blocked.writes, []);
});
