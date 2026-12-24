import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { CATEGORIES, LANGS, loadContent } from "./content.mjs";
import { icons } from "./icons.mjs";
import { buildLauncherData } from "./launcher-data.mjs";
import { copySharedFiles } from "../shared/files.mjs";
import { headersFile } from "../shared/headers/headers.mjs";

const { site, projects, messages } = await loadContent();

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rich = (value) => esc(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const lines = (value) => value.split(" / ").map((line) => `<span class="line">${rich(line)}</span>`).join(" ");
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => {
  if (!Object.hasOwn(values, key)) throw new Error(`i18n: 치환 변수 "${key}"에 값을 제공해야 합니다`);
  return values[key];
});

const workers = process.argv.includes("--workers");
const base = (lang) => (lang === "ko" ? "/" : `/${lang}/`);
const canonical = (lang) => `${site.origin}${base(lang)}`;
const autonym = (lang) => new Intl.DisplayNames([lang], { type: "language" }).of(lang);

const sharedHead = `  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#0CCCCC">
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="apple-touch-icon" href="/favicon.png">
  <link rel="stylesheet" href="/subproject/preferences.css">
  <link rel="stylesheet" href="/style.css">
  <script src="/subproject/preferences.js" data-theme></script>`;

const isTool = (project) => {
  if (!project.url) return false;
  const url = new URL(project.url);
  return url.origin === site.origin && url.pathname.startsWith("/tools/");
};
const archivedLast = (a, b) => Number(a.status === "archived") - Number(b.status === "archived");
const listed = projects.filter((p) => p.listed);
const toolProjects = listed.filter(isTool).sort(archivedLast);
const otherProjects = listed.filter((p) => !isTool(p)).sort(archivedLast);
const archived = listed.filter((p) => p.status === "archived").length;
const categoryCounts = CATEGORIES
  .map((category) => [category, listed.filter((p) => p.category === category).length])
  .filter(([, count]) => count > 0);

const iconSprite = `  <svg class="icon-sprite" width="0" height="0" aria-hidden="true" focusable="false">
${Object.entries(icons).map(([name, icon]) => `    <symbol id="icon-${name}" viewBox="${icon.viewBox}">${icon.body}</symbol>`).join("\n")}
  </svg>`;
const svgIcon = (name, size, { className = "", label = "" } = {}) =>
  `<svg class="icon icon-${icons[name].kind}${className ? ` ${className}` : ""}" width="${size}" height="${size}" viewBox="${icons[name].viewBox}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'} focusable="false"><use href="#icon-${name}"/></svg>`;
const iconLink = (href, label, icon) =>
  `<li><a class="icon-link" href="${esc(href)}" rel="noopener" aria-label="${esc(label)}" title="${esc(label)}">${svgIcon(icon, 22)}</a></li>`;
const categoryIcons = { work: "briefcase-business", custom: "pencil-ruler", hobby: "gamepad-2", utility: "wrench" };

function projectRow(project, lang, t) {
  const name = lang === "en" && project.nameEn ? project.nameEn : project.name;
  const links = [];
  if (project.url) {
    let href = project.url;
    if (project.linkLanguages?.includes(lang)) href = new URL(`${lang}/`, href).href;
    links.push(iconLink(href, t.open, "web"));
  }
  if (project.repo) links.push(iconLink(project.repo, t.repo, "github"));
  return `        <li class="project" data-category="${project.category}" data-archived="${project.status === "archived"}">
          <div>
            <h3 class="p-name">${svgIcon(categoryIcons[project.category], 22, { className: "cat-icon", label: t.categories[project.category] })}<span>${esc(name)}</span></h3>
${project.status === "archived" ? `            <p class="archive-tag">${esc(t.archivedTag)}</p>\n` : ""}
          </div>
          <p class="p-sum">${esc(project.summary[lang])}</p>
${links.length ? `          <ul class="p-links">${links.join("")}</ul>\n` : ""}
        </li>`;
}

function page(lang) {
  const t = messages[lang];
  const languageLinks = LANGS.filter((choice) => choice !== lang).map((choice) => {
    const label = LANGS.length === 2 ? t.langSwitchText : autonym(choice);
    const accessibleLabel = LANGS.length === 2 ? t.langSwitchLabel : label;
    return `        <a class="lang" href="${base(choice)}" hreflang="${choice}" lang="${choice}" aria-label="${esc(accessibleLabel)}" data-sp-language-link="${choice}">${esc(label)}</a>`;
  }).join("\n");
  const filterLabel = (label, count) => esc(fill(t.filterCount, { label, count }));
  const filters = [
    `<li><button type="button" data-filter="all" aria-pressed="true">${esc(t.filterAll)}</button></li>`,
    ...categoryCounts.map(([category, count]) => `<li><button type="button" data-filter="${category}" aria-pressed="false">${svgIcon(categoryIcons[category], 18)}<span>${filterLabel(t.categories[category], count)}</span></button></li>`),
    ...(archived ? [`<li class="archive-filter"><span class="filter-separator" aria-hidden="true">|</span><button type="button" data-filter="archived" aria-pressed="false">${svgIcon("archive", 18)}<span>${filterLabel(t.archived, archived)}</span></button></li>`] : []),
  ].join("\n        ");
  const email = site.email
    ? `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`
    : `<a href="${esc(site.github)}" rel="noopener">${esc(t.repo)} ↗</a>`;

  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <script src="/subproject/language.js" data-languages="${LANGS.join(" ")}"></script>
${sharedHead}
  <title>${esc(t.metaTitle)}</title>
  <meta name="description" content="${esc(t.metaDescription)}">
  <link rel="canonical" href="${canonical(lang)}">
${LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${canonical(l)}">`).join("\n")}
  <link rel="alternate" hreflang="x-default" href="${canonical("ko")}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${t.ogLocale}">
  <meta property="og:site_name" content="${esc(t.siteName)}">
  <meta property="og:title" content="${esc(t.metaTitle)}">
  <meta property="og:description" content="${esc(t.metaDescription)}">
  <meta property="og:url" content="${canonical(lang)}">
  <meta property="og:image" content="${site.origin}/${t.shareImage}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(t.shareImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <script src="/filter.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">${esc(t.skip)}</a>
${iconSprite}
  <div class="shell">
    <header class="site-header">
      <a class="brand" href="${base(lang)}"><picture><source data-theme-logo media="(prefers-color-scheme: dark)" srcset="/logo-dark.png"><img src="/logo-light.png" width="612" height="344" alt="${esc(t.siteName)}"></picture></a>
      <div class="header-settings">
        <div class="sp-tool-preferences"><select aria-label="${esc(t.theme.label)}" data-sp-tool-theme hidden>
          <option value="system">${esc(t.theme.system)}</option>
          <option value="light">${esc(t.theme.light)}</option>
          <option value="dark">${esc(t.theme.dark)}</option>
        </select></div>
${languageLinks}
      </div>
    </header>

    <main id="main">
      <section class="hero">
        <h1>${esc(t.title)}</h1>
        <p class="intro">${esc(t.intro)}</p>
        <figure class="figure hero-figure">
          <img src="/hero.webp" width="1536" height="1024" alt="${esc(t.heroImage)}">
        </figure>
      </section>

      <section class="projects" data-project-list aria-label="${esc(t.projectsLabel)}">
        <p class="count"><span>${esc(fill(t.summary, { total: listed.length }))}</span>${archived ? ` <small>${esc(fill(t.archiveSummary, { archived }))}</small>` : ""}</p>
        <ul class="filters" aria-label="${esc(t.filterLabel)}" hidden>
        ${filters}
        </ul>
        <div class="group" data-project-group>
          <h2 class="section-title">${svgIcon("layout-grid", 20)}<span>${esc(t.projectsTitle)}</span></h2>
          <ul class="list">
${otherProjects.map((p) => projectRow(p, lang, t)).join("\n")}
          </ul>
        </div>
        <div class="group" data-project-group>
          <h2 class="section-title">${svgIcon("layout-grid", 20)}<span>${esc(t.toolsTitle)}</span></h2>
          <ul class="list">
${toolProjects.map((p) => projectRow(p, lang, t)).join("\n")}
          </ul>
        </div>
      </section>

      <section class="ratcat">
        <figure class="figure">
          <img src="/cat-and-mouse.webp" width="1536" height="1024" alt="${esc(t.catImage)}" loading="lazy">
        </figure>
        <p>${lines(t.ratCat)}</p>
      </section>

      <section class="about" aria-labelledby="about-title">
        <h2 class="section-title" id="about-title">${esc(t.aboutTitle)}</h2>
        <div class="about-card">
          <img class="profile" src="/profile.jpg" width="400" height="400" alt="${esc(t.profileImage)}" loading="lazy">
          <div class="about-text">
            <p class="about-name">${esc(t.aboutName)}</p>
            <p class="about-role">${esc(t.aboutRole)}</p>
            <p>${lines(t.aboutBody)}</p>
            <p class="about-email">${email}</p>
          </div>
        </div>
      </section>

    </main>

    <footer>
      <p>${esc(t.footer)}</p>
    </footer>
  </div>
</body>
</html>
`;
}

function notFound() {
  const blocks = LANGS.map((lang) => {
    const t = messages[lang];
    return `      <section class="notfound" lang="${lang}">
        <h1>${esc(t.notFoundTitle)}</h1>
        <p>${esc(t.notFoundBody)}</p>
        <p><a href="${base(lang)}">${esc(t.notFoundHome)}</a></p>
      </section>`;
  });
  return `<!doctype html>
<html lang="ko">
<head>
${sharedHead}
  <meta name="robots" content="noindex">
  <title>404 · ${esc(messages.ko.siteName)}</title>
</head>
<body>
  <div class="shell">
    <main>
${blocks.join("\n")}
    </main>
  </div>
</body>
</html>
`;
}

// The home page and every published app outside /tools/ (subproject-tools writes /tools/sitemap.xml).
function sitemap() {
  const apps = listed.filter((p) => p.status === "available" && p.url?.startsWith(`${site.origin}/`) && !p.url.startsWith(`${site.origin}/tools/`))
    .map((p) => ["ko", ...(p.linkLanguages ?? [])].map((lang) => [lang, lang === "ko" ? p.url : `${p.url}${lang}/`]));
  const urls = [LANGS.map((lang) => [lang, canonical(lang)]), ...apps].flatMap((pages) => pages.map(([, address]) => `  <url>
    <loc>${address}</loc>
${pages.length === 1 ? "" : pages.map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>\n`).join("")}  </url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
}

const output = workers ? "dist-worker/assets" : "dist";
await rm(workers ? "dist-worker" : "dist", { recursive: true, force: true });
await cp("src/static", output, { recursive: true });
copySharedFiles(output);
await writeFile(`${output}/_headers`, headersFile("/", { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } }));
await buildLauncherData(output, projects);
for (const lang of LANGS) {
  const dir = lang === "ko" ? output : `${output}/${lang}`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/index.html`, page(lang));
}
await writeFile(`${output}/404.html`, notFound());
await writeFile(`${output}/sitemap.xml`, sitemap());
// This repository owns robots.txt for the whole domain (docs/cloudflare-cutover.md#robotstxt).
// Training crawlers and the shared training-preference token get the home page and /tools/ only.
const trainingAgents = `
__usage_ai-training GPTBot ClaudeBot anthropic-ai Google-Extended Applebot-Extended
meta-externalagent FacebookBot Amazonbot CCBot MistralAI-Training Bytespider TikTokSpider
cohere-training-data-crawler DeepSeekBot QwenBot ERNIEBot ChatGLM-Spider Hunyuan PanguBot
KimiBot MoonshotBot YiBot AI2Bot Ai2Bot-Dolma GoogleOther YandexAdditional YandexAdditionalBot
Diffbot omgili Webzio-Extended Timpibot ImagesiftBot img2dataset LAIONDownloader ICC-Crawler Cotoyogi
`.trim().split(/\s+/);
await writeFile(`${output}/robots.txt`, [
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
  `Sitemap: ${site.origin}/sitemap.xml`,
  `Sitemap: ${site.origin}/tools/sitemap.xml`,
  "",
].join("\n"));
console.log(`built: ${listed.length} projects x ${LANGS.length} languages -> ${output}/`);
