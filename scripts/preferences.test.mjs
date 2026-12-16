import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LANGUAGE_KEY, THEME_KEY, SITE_LANGUAGES, explicitLanguage, languagePreference,
  rememberLanguage, renderedLanguage,
} from "../src/static/_shared/preferences/v1.js";
import { mountPortalLanguage } from "../src/static/_shared/preferences/portal.js";

const base = "https://subproject.kr/";
const saved = (initial) => {
  const data = new Map([[LANGUAGE_KEY, initial]]);
  return { getItem: data.get.bind(data), setItem: data.set.bind(data) };
};

test("only one registered locale falls through storage or overrides the browser choice", () => {
  const storage = saved("en");
  const known = [...SITE_LANGUAGES, "ja"];
  assert.equal(THEME_KEY, "subproject.theme");
  assert.equal(languagePreference(base, storage), "en");
  assert.equal(languagePreference(base + "?lang=ko", storage), "ko");
  assert.equal(languagePreference(base + "?lang=en&lang=en", storage), "en");
  assert.equal(explicitLanguage(base + "?lang=en&lang=en"), null);
  assert.equal(rememberLanguage(base + "?lang=EN", storage), false);
  assert.equal(languagePreference(base + "?lang=ja", storage), "en");
  assert.equal(rememberLanguage(base + "?lang=ja", storage, known), true);
  assert.equal(languagePreference(base, storage, known), "ja");
  assert.equal(renderedLanguage("ja", ["ko"]), "ko");
  assert.equal(storage.getItem(LANGUAGE_KEY), "ja");
});

test("a tool language folder ranks between an old ?lang link and the saved choice", () => {
  const storage = saved("en");
  const tool = base + "tools/qr/";
  assert.equal(languagePreference(tool, storage), "en");
  assert.equal(languagePreference(tool + "ko/", storage), "ko");
  assert.equal(languagePreference(tool + "en/", saved("ko")), "en");
  assert.equal(languagePreference(tool + "en/?lang=ko", storage), "ko");
  assert.equal(languagePreference(tool + "en/?lang=fr", saved("ko")), "en");
  assert.equal(languagePreference(tool + "en/", null), "en");
  for (const path of ["en/", "qr/en/child/", "tools/qr/en/child/"]) {
    assert.equal(languagePreference(base + path, saved("ko")), "ko", path);
  }
  assert.equal(languagePreference(base + "uthabiti/en/", saved("ko")), "en");
  assert.equal(rememberLanguage(tool, storage), false);
  assert.equal(rememberLanguage(tool + "ko/", storage), true);
  assert.equal(storage.getItem(LANGUAGE_KEY), "ko");
});

function portal({ href, render = "ko", pref, blocked = false }) {
  const storage = saved(pref);
  let replaced = null;
  let historyUpdated = null;
  const location = { href, replace(next) { replaced = next; } };
  const history = { state: {}, replaceState(state, _title, next) {
    assert.equal(state, this.state);
    historyUpdated = next;
    location.href = next;
  } };
  const listeners = new Map();
  const link = {
    dataset: { siteLanguage: render === "ko" ? "en" : "ko" },
    addEventListener: (type, action) => listeners.set(type, action),
  };
  const browser = { location, history, get localStorage() {
    if (blocked) throw Error("storage is unavailable");
    return storage;
  }, document: {
    documentElement: { lang: render },
    querySelectorAll: () => [link],
  } };
  mountPortalLanguage(browser);
  return { storage, replaced, historyUpdated, link, listeners };
}

test("stored English follows the unmarked home, and choosing Korean saves before moving", () => {
  const visit = portal({ href: base + "?tag=a&tag=b#main", pref: "en" });
  assert.equal(visit.replaced, base + "en/?tag=a&tag=b#main");
  const english = portal({ href: visit.replaced, render: "en", pref: "ko" });
  assert.equal(english.replaced, null);
  assert.equal(english.storage.getItem(LANGUAGE_KEY), "en");
  assert.equal(english.link.href, "/?tag=a&tag=b#main");
  for (const type of ["click", "auxclick", "contextmenu"]) {
    english.storage.setItem(LANGUAGE_KEY, "en");
    english.listeners.get(type)();
    assert.equal(english.storage.getItem(LANGUAGE_KEY), "ko", type);
  }
  const korean = portal({ href: base + "?tag=a#main", pref: "ko" });
  assert.equal(korean.replaced, null);
  assert.equal(korean.link.href, "/en/?tag=a#main");
});

test("old ?lang links move to the matching address", () => {
  const english = portal({ href: base + "?lang=en&tag=a#main", pref: "ko" });
  assert.equal(english.replaced, base + "en/?tag=a#main");
  const korean = portal({ href: base + "en/?lang=ko", render: "en", pref: "en" });
  assert.equal(korean.replaced, base);
  const cleaned = portal({ href: base + "?lang=ko&tag=a", pref: "en" });
  assert.equal(cleaned.replaced, null);
  assert.equal(cleaned.historyUpdated, base + "?tag=a");
  assert.equal(portal({ href: base + "en/?lang=en", render: "en" }).historyUpdated, base + "en/");
  const blocked = portal({ href: base + "?lang=ko#main", pref: "en", blocked: true });
  assert.equal(blocked.replaced, null);
  assert.equal(blocked.historyUpdated, null);
});
