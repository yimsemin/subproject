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

// The address choice: an old ?lang link first, then a project's language folder.
function addressLanguage(href, siteLocales) {
  const explicit = explicitLanguage(href, siteLocales);
  if (explicit) return explicit;
  const folder = new URL(href).pathname.match(/^\/(?:tools\/)?[a-z][a-z0-9-]{0,49}\/([^/]+)\/$/)?.[1];
  return siteLocales.includes(folder) ? folder : null;
}

export function languagePreference(href, storage, siteLocales = SITE_LANGUAGES) {
  const address = addressLanguage(href, siteLocales);
  if (address) return address;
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
  return saveLanguage(addressLanguage(href, siteLocales), storage, siteLocales);
}

export function renderedLanguage(preference, supportedLocales, fallback = DEFAULT_LANGUAGE) {
  return supportedLocales.includes(preference) ? preference : fallback;
}
