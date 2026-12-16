import {
  browserStorage, DEFAULT_LANGUAGE, explicitLanguage, languagePreference,
  saveLanguage, SITE_LANGUAGES,
} from "./v1.js";

const homePath = (language) => (language === DEFAULT_LANGUAGE ? "/" : `/${language}/`);

function destination(href, language) {
  const url = new URL(href);
  url.searchParams.delete("lang");
  url.pathname = homePath(language);
  return url;
}

export function mountPortalLanguage(browser) {
  const { document, history, location } = browser;
  const href = location.href;
  const url = new URL(href);
  const rendered = document.documentElement.lang;
  const storage = browserStorage(browser);
  const query = explicitLanguage(href);
  const explicit = query ?? SITE_LANGUAGES.find((language) =>
    language !== DEFAULT_LANGUAGE && url.pathname === homePath(language)) ?? null;
  const saved = explicit !== null && saveLanguage(explicit, storage);
  const language = explicit ?? languagePreference(href, storage);
  const target = destination(href, language);
  if (language !== rendered && target.href !== href) {
    location.replace(target.href);
    return;
  }
  // Drop an old ?lang once it is no longer needed. Never discard other page state.
  // An explicit Korean reset stays in the address when it cannot be saved.
  if (query && (saved || language !== DEFAULT_LANGUAGE)) {
    history.replaceState(history.state, "", target.href);
  }
  for (const link of document.querySelectorAll("[data-site-language]")) {
    const choice = link.dataset.siteLanguage;
    if (!SITE_LANGUAGES.includes(choice)) continue;
    const next = destination(location.href, choice);
    link.href = next.pathname + next.search + next.hash;
    // The unmarked Korean home follows the saved choice, so save it before the link is followed,
    // including when it opens in a new tab.
    for (const type of ["click", "auxclick", "contextmenu"]) {
      link.addEventListener(type, () => saveLanguage(choice, storage));
    }
  }
}

if (typeof window !== "undefined") mountPortalLanguage(window);
