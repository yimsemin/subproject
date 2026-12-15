export const LANGUAGE_KEY = "subproject.lang";
export const THEME_KEY = "subproject.theme";
export const DEFAULT_LANGUAGE = "ko";
export const SITE_LANGUAGES = Object.freeze([DEFAULT_LANGUAGE, "en"]);

export function browserStorage(browser) {
  try { return browser?.localStorage ?? null; } catch { return null; }
}

export function explicitLanguage(href, siteLocales = SITE_LANGUAGES) {
  const values = new URL(href).searchParams.getAll("lang");
  return values.length === 1 && siteLocales.includes(values[0]) ? values[0] : null;
}

export function languagePreference(href, storage, siteLocales = SITE_LANGUAGES) {
  const explicit = explicitLanguage(href, siteLocales);
  if (explicit) return explicit;
  try {
    const saved = storage?.getItem(LANGUAGE_KEY);
    if (siteLocales.includes(saved)) return saved;
  } catch { /* The URL and the default are still available. */ }
  return DEFAULT_LANGUAGE;
}

export function saveLanguage(language, storage, siteLocales = SITE_LANGUAGES) {
  if (!storage || !siteLocales.includes(language)) return false;
  try {
    storage.setItem(LANGUAGE_KEY, language);
    return true;
  } catch { return false; }
}

export function rememberLanguage(href, storage, siteLocales = SITE_LANGUAGES) {
  return saveLanguage(explicitLanguage(href, siteLocales), storage, siteLocales);
}

export function renderedLanguage(preference, supportedLocales, fallback = DEFAULT_LANGUAGE) {
  return supportedLocales.includes(preference) ? preference : fallback;
}

export function localizeHref(href, language, defaultLanguage = DEFAULT_LANGUAGE) {
  const url = new URL(href);
  if (language === defaultLanguage) url.searchParams.delete("lang");
  else url.searchParams.set("lang", language);
  return url;
}
