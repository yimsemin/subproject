const labels = {
  ko: {
    menu: "subProject 도구 메뉴", current: "현재 도구:", home: "홈",
    all: "모든 도구", related: "관련 도구", unavailable: "관련 도구를 불러오지 못했습니다.",
  },
  en: {
    menu: "subProject tools menu", current: "Current tool:", home: "Home",
    all: "All tools", related: "Related tools", unavailable: "Could not load related tools.",
  },
};

const idPattern = /^[a-z][a-z0-9-]{0,49}$/;
const pathPattern = /^\/(?:tools\/)?[a-z][a-z0-9-]{0,49}\/$/;

// Only the locale crosses between tools. Do not copy the current path, query or hash.
export function launcherLocale(href) {
  const values = new URL(href).searchParams.getAll("lang");
  return values.length === 1 && values[0] === "en" ? "en" : "ko";
}

const localized = (path, locale, english = true) =>
  (locale === "en" && english ? `${path}?lang=en` : path);

export function launcherTools(data, currentId, locale) {
  if (data?.version !== 1 || !Array.isArray(data.tools)) return null;
  const entries = new Map();
  for (const item of data.tools) {
    if (!item || typeof item.id !== "string" || !idPattern.test(item.id)
      || typeof item.path !== "string" || !pathPattern.test(item.path)
      || typeof item.name !== "string" || !item.name.trim() || item.name.length > 100) continue;
    entries.set(item.id, item);
  }
  const current = entries.get(currentId);
  const related = [];
  if (Array.isArray(current?.related)) {
    const seen = new Set([currentId]);
    for (const id of current.related) {
      if (seen.has(id) || !entries.has(id)) continue;
      seen.add(id);
      const item = entries.get(id);
      related.push({
        name: locale === "en" && item.nameEn && typeof item.nameEn === "string"
          ? item.nameEn : item.name,
        href: localized(item.path, locale, item.english === true),
      });
      if (related.length === 3) break;
    }
  }
  return {
    current: locale === "en" && current?.nameEn && typeof current.nameEn === "string"
      ? current.nameEn : current?.name,
    related,
  };
}

function element(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toolLink(doc, title, url) {
  const link = element(doc, "a", "sp-launcher__link", title);
  link.setAttribute("href", url);
  return link;
}

function dots(doc, control) {
  const icon = element(doc, "span", "sp-launcher__icon");
  icon.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 9; i++) icon.append(element(doc, "span"));
  control.append(icon);
}

export function mountLauncher(host, href, fetchData) {
  const doc = host.ownerDocument;
  const currentId = host.getAttribute("data-subproject-launcher");
  if (!currentId || !idPattern.test(currentId) || host.hasAttribute("data-sp-launcher-mounted")) return;
  host.setAttribute("data-sp-launcher-mounted", "");
  host.classList.add("sp-launcher");

  const currentLocale = () => launcherLocale(typeof href === "function" ? href() : href);
  let locale = currentLocale();
  let copy = labels[locale];
  const panel = element(doc, "nav", "sp-launcher__panel");
  if (typeof panel.showPopover !== "function") {
    const fallback = toolLink(doc, copy.all, localized("/tools/", locale));
    fallback.classList.add("sp-launcher__control");
    fallback.setAttribute("aria-label", copy.all);
    fallback.textContent = "";
    dots(doc, fallback);
    fallback.addEventListener("click", () => {
      fallback.setAttribute("href", localized("/tools/", currentLocale()));
    });
    host.append(fallback);
    return;
  }

  let panelId = "sp-launcher-v1-menu";
  while (doc.getElementById(panelId)) panelId += "-";
  panel.id = panelId;
  panel.setAttribute("popover", "auto");
  panel.setAttribute("aria-label", copy.menu);
  const button = element(doc, "button", "sp-launcher__control");
  button.type = "button";
  button.setAttribute("aria-label", copy.menu);
  button.setAttribute("title", copy.menu);
  button.setAttribute("popovertarget", panelId);
  dots(doc, button);

  // A heading and standard navigation links are enough; native popover owns Esc and dismissal.
  const current = element(doc, "p", "sp-launcher__current");
  const showCurrent = (name) => { current.textContent = `${copy.current} ${name}`; };
  showCurrent(host.getAttribute("data-subproject-tool-name") || currentId);
  const related = element(doc, "section", "sp-launcher__related");
  related.hidden = true;
  const status = element(doc, "p", "sp-launcher__status");
  status.setAttribute("role", "status");
  status.hidden = true;
  const home = toolLink(doc, copy.home, localized("/", locale));
  const all = toolLink(doc, copy.all, localized("/tools/", locale));
  panel.append(current, home, all, related, status);
  host.append(button, panel);

  let state = "idle";
  let data;
  const render = () => {
    locale = currentLocale();
    copy = labels[locale];
    panel.setAttribute("aria-label", copy.menu);
    button.setAttribute("aria-label", copy.menu);
    button.setAttribute("title", copy.menu);
    home.textContent = copy.home;
    home.setAttribute("href", localized("/", locale));
    all.textContent = copy.all;
    all.setAttribute("href", localized("/tools/", locale));
    const model = launcherTools(data, currentId, locale);
    showCurrent(model?.current || host.getAttribute("data-subproject-tool-name") || currentId);
    related.replaceChildren();
    related.hidden = !model?.related.length;
    if (!related.hidden) {
      related.append(element(doc, "h2", "sp-launcher__related-title", copy.related));
      for (const item of model.related) related.append(toolLink(doc, item.name, item.href));
    }
  };
  panel.addEventListener("toggle", async (event) => {
    if (event.newState !== "open") return;
    render();
    if (state !== "idle") return;
    state = "loading";
    status.hidden = true;
    try {
      const response = await fetchData("/_shared/launcher/tools-v1.json", {
        credentials: "omit",
        mode: "same-origin",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error("Invalid tool list response");
      const candidate = await response.json();
      if (!launcherTools(candidate, currentId, locale)) throw new Error("Invalid tool list");
      data = candidate;
      state = "ready";
      render();
    } catch {
      state = "idle";
      status.textContent = copy.unavailable;
      status.hidden = false;
    }
  });
}

if (typeof document !== "undefined") {
  const host = document.querySelector("[data-subproject-launcher]");
  if (host) mountLauncher(host, () => location.href, fetch);
}
