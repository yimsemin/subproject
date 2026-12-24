import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { checkSharedFiles } from "../shared/files.mjs";
import { responseHeaders } from "../shared/headers/headers.mjs";
import worker from "../src/worker.mjs";

const origin = "https://subproject.kr";
const request = (path, method = "GET") => new Request(`${origin}${path}`, { method });
const env = {
  ASSETS: { fetch: (req) => new Response("assets", { headers: { "Test-Asset-URL": req.url } }) },
};

const englishHome = () => readFile("dist-worker/assets/en/index.html", "utf8");

test("old ?lang=en links move to /en/ and keep other query parameters", async () => {
  for (const method of ["GET", "HEAD"]) {
    const response = worker.fetch(request("/?lang=en&tag=1&tag=2", method), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/en/?tag=1&tag=2");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  for (const path of ["/", "/?lang=ko", "/?lang=en&lang=ko", "/?lang=EN", "/en/", "/robots.txt?lang=en"]) {
    assert.equal(worker.fetch(request(path), env).headers.get("Test-Asset-URL"), `${origin}${path}`);
  }
  assert.equal(worker.fetch(request("/?lang=en", "POST"), env).headers.get("Test-Asset-URL"), `${origin}/?lang=en`);
  assert.match(await englishHome(), /<html lang="en">/);
});

test("only exact mount roots get a temporary slash-preserving redirect", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  for (const path of ["/pptx", "/hwpx", "/blockplan", "/estipdf", "/uthabiti"]) {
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
  const en = links(await englishHome());
  const tools = ["wakeup", "simple-light", "videoready", "qr", "hwp-hwpx", "screen-clip", "scanlook", "tracktxt"];
  const bilingual = [...tools.map((id) => `tools/${id}`), "uthabiti", "pptx", "hwpx"].map((path) => `${origin}/${path}/`);
  for (const link of bilingual) {
    assert.ok(ko.has(link), link);
    assert.ok(en.delete(`${link}en/`), link);
    ko.delete(link);
  }
  assert.deepEqual(en, ko, "all other project links must remain unchanged");
  assert.ok(!(await englishHome()).includes("?lang="), "links use language addresses");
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
    for (const path of ["/", "/en/", "/?lang=en", "/tools/", "/tools/wakeup/", "/robots.txt", "/sitemap.xml", "/tools/sitemap.xml"]) {
      assert.equal(allowed(robots, agent, path), true, `${agent} ${path}`);
    }
    for (const path of ["/pptx/", "/blockplan/", "/estipdf/", "/estipdf/ai-guide.md", "/uthabiti/", "/en/not-a-page/", "/tools", "/style.css", "/?utm_source=x"]) {
      assert.equal(allowed(robots, agent, path), false, `${agent} ${path}`);
    }
  }
  for (const agent of ["Googlebot", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Claude-User", "cohere-ai"]) {
    for (const path of ["/pptx/", "/estipdf/", "/estipdf/ai-guide.md"]) assert.equal(allowed(robots, agent, path), true, `${agent} ${path}`);
  }
});

test("only training crawlers are restricted, and both sitemaps are listed", async () => {
  const expected = [
    "User-agent: *",
    "Allow: /",
    "",
    ...trainingAgents.map((agent) => `User-agent: ${agent}`),
    "Allow: /$",
    "Allow: /en/$",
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

test("the sitemap lists the home page and published apps outside /tools/", async () => {
  const xml = await readFile("dist-worker/assets/sitemap.xml", "utf8");
  const addresses = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].slice(origin.length));
  assert.deepEqual(addresses.sort(), ["/", "/en/", "/estipdf/", "/hwpx/", "/hwpx/en/", "/pptx/", "/pptx/en/", "/uthabiti/", "/uthabiti/en/"]);
  assert(xml.includes(`hreflang="en" href="${origin}/pptx/en/"`));
  assert(!xml.includes(`href="${origin}/estipdf/`), "a page in one language has no alternates");
});

test("the old bare tools index goes home, not the individual mounts", () => {
  for (const method of ["GET", "HEAD"]) {
    const response = worker.fetch(request("/tools?lang=en&tag=a&tag=b", method), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("Location"), "/en/?tag=a&tag=b");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  const app = "/tools/wakeup/";
  assert.equal(worker.fetch(request(app), env).headers.get("Test-Asset-URL"), origin + app);
  assert.equal(worker.fetch(request("/tools", "POST"), env).headers.get("Test-Asset-URL"), origin + "/tools");
});

test("published Korean and English homes offer one accessible appearance picker", async () => {
  const pages = [[
    await readFile("dist-worker/assets/index.html", "utf8"), "화면 테마", "English",
  ], [await englishHome(), "Appearance", "한국어"]];
  for (const [html, label, language] of pages) {
    const header = html.match(/<header class="site-header">([\s\S]*?)<\/header>/)?.[1] ?? "";
    assert.match(header, new RegExp('class="sp-tool-preferences"><select aria-label="' + label + '" data-sp-tool-theme hidden'));
    assert(html.indexOf("/subproject/preferences.js") < html.indexOf("<body>"), "the theme is applied before the page is drawn");
    assert.match(header, new RegExp('>' + language + "</a>"));
    if (language === "한국어") assert.match(header, /<a class="lang" href="\/"/);
    assert.deepEqual([...header.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]), ["system", "light", "dark"]);
    assert.match(header, /srcset="\/logo-dark\.png"/);
    assert.match(header, /src="\/logo-light\.png"/);
  }
});

test("the home logo follows the shared theme and keeps the system choice without it", async () => {
  const source = await readFile("dist-worker/assets/filter.js", "utf8");
  function run(subProjectTheme) {
    const logo = { media: "(prefers-color-scheme: dark)" };
    runInNewContext(source, { subProjectTheme, document: { querySelectorAll: () => [], querySelector: () => logo } });
    return logo;
  }
  let change;
  const logo = run({ current: () => "dark", onChange: (listener) => { change = listener; } });
  assert.equal(logo.media, "all");
  change("light");
  assert.equal(logo.media, "not all");
  assert.equal(run(undefined).media, "(prefers-color-scheme: dark)");
});

test("the home page ships the shared code and shared security headers", async () => {
  checkSharedFiles("dist-worker/assets");
  for (const html of [await readFile("dist-worker/assets/index.html", "utf8"), await englishHome()]) {
    assert(html.indexOf('src="/subproject/language.js" data-languages="ko en"') < html.indexOf("/style.css"));
  }
  // An unknown address must not be rewritten to a language address.
  assert.doesNotMatch(await readFile("dist-worker/assets/404.html", "utf8"), /language\.js/);
  const headers = await readFile("dist-worker/assets/_headers", "utf8");
  for (const [name, value] of Object.entries(responseHeaders())) assert(headers.includes(`\n  ${name}: ${value}\n`), name);
  assert.match(headers, /Cache-Control: public, max-age=0, must-revalidate/);
});
