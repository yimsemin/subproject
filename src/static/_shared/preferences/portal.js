import {
  browserStorage, DEFAULT_LANGUAGE, explicitLanguage, languagePreference,
  localizeHref, saveLanguage, SITE_LANGUAGES,
} from "./v1.js";

function destination(href, language, mode, explicitDefault = false) {
  if (mode === "query") {
    const url = localizeHref(href, language, explicitDefault ? null : DEFAULT_LANGUAGE);
    url.pathname = "/";
    return url;
  }
  const url = localizeHref(href, DEFAULT_LANGUAGE);
  url.pathname = language === DEFAULT_LANGUAGE ? "/" : "/" + language + "/";
  return url;
}

export function mountPortalLanguage(browser) {
  const { document, history, location } = browser;
  const mode = document.querySelector("[data-language-mode]")?.dataset.languageMode;
  if (mode !== "query" && mode !== "path") return;
  const href = location.href;
  const url = new URL(href);
  const rendered = document.documentElement.lang;
  const storage = browserStorage(browser);
  const explicit = explicitLanguage(href)
    ?? (mode === "path" && url.pathname === "/" + rendered + "/"
      && rendered !== DEFAULT_LANGUAGE ? rendered : null);
  const saved = explicit !== null && saveLanguage(explicit, storage);
  const language = explicit ?? languagePreference(href, storage);
  const target = destination(href, language, mode);
  if (language !== rendered && target.href !== href) {
    location.replace(target.href);
    return;
  }
  // Keep an explicit Korean reset when storage is unavailable. Never discard other page state.
  if (saved && url.searchParams.has("lang") && language === DEFAULT_LANGUAGE && target.href !== href) {
    history.replaceState(history.state, "", target.href);
  }
  for (const link of document.querySelectorAll("[data-site-language]")) {
    const choice = link.dataset.siteLanguage;
    if (!SITE_LANGUAGES.includes(choice)) continue;
    // The query is explicit for ordinary clicks, new tabs and use without client-side handlers.
    const next = destination(location.href, choice, mode, true);
    link.href = next.pathname + next.search + next.hash;
  }
}

if (typeof window !== "undefined") mountPortalLanguage(window);
