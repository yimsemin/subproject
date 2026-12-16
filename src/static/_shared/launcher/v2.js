// Legacy loaders require the anchor during module evaluation, before their load callback.
let preferences;
const readyPreferences = import("../preferences/v1.js").then((module) => {
  preferences = module;
}, () => { /* An older gateway can serve the working fallback link. */ });

function fallbackLanguage(url, storage) {
  const values = url.searchParams.getAll("lang");
  if (values.length === 1 && (values[0] === "ko" || values[0] === "en")) return values[0];
  const folder = url.pathname.match(/^\/(?:tools\/)?[a-z][a-z0-9-]{0,49}\/(ko|en)\/$/)?.[1];
  if (folder) return folder;
  try { return storage?.getItem("subproject.lang") === "en" ? "en" : "ko"; }
  catch { return "ko"; }
}

export function homeTarget(href, storage, uiLanguage) {
  const current = new URL(href);
  const language = preferences?.languagePreference(current, storage) ?? fallbackLanguage(current, storage);
  // Do not attach tool-specific query parameters or a fragment to the portal link.
  return {
    href: language === "ko" ? "/" : `/${language}/`,
    label: (uiLanguage ?? language) === "en" ? "subProject home" : "subProject 홈으로",
  };
}

export function mountLauncher(host, getHref) {
  if (!/^[a-z][a-z0-9-]{0,49}$/.test(host.getAttribute("data-subproject-launcher") ?? "")
    || host.hasAttribute("data-sp-launcher-mounted")) return;

  const doc = host.ownerDocument;
  let storage;
  try { storage = doc.defaultView?.localStorage; } catch { /* URL only. */ }
  const control = doc.createElement("a");
  control.className = "sp-launcher__control";
  control.setAttribute("referrerpolicy", "no-referrer");

  const fallback = doc.createElement("span");
  fallback.className = "sp-launcher__fallback";
  fallback.setAttribute("aria-hidden", "true");
  fallback.textContent = "P";
  const icon = doc.createElement("img");
  icon.className = "sp-launcher__icon";
  icon.setAttribute("alt", "");
  icon.setAttribute("width", "24");
  icon.setAttribute("height", "24");
  icon.hidden = true;
  icon.addEventListener("load", () => {
    icon.hidden = false;
    fallback.hidden = true;
  });
  icon.addEventListener("error", () => {
    icon.hidden = true;
    fallback.hidden = false;
  });
  icon.setAttribute("src", "/favicon.png");
  control.append(fallback, icon);

  const sync = () => {
    // Save an address choice so the unmarked Korean home does not restore an older one.
    preferences?.rememberLanguage(getHref(), storage);
    const { href, label } = homeTarget(getHref(), storage, doc.documentElement?.lang || undefined);
    control.setAttribute("href", href);
    control.setAttribute("aria-label", label);
    control.title = label;
  };
  sync();
  // Apps can change the language with replaceState without reloading the page.
  for (const event of ["focus", "pointerdown", "click"]) control.addEventListener(event, sync);

  host.setAttribute("data-sp-launcher-mounted", "");
  host.classList.add("sp-launcher");
  host.append(control);

  if (!preferences) void readyPreferences.then(sync);
}

if (typeof document !== "undefined") {
  const host = document.querySelector("[data-subproject-launcher]");
  if (host) mountLauncher(host, () => location.href);
}
