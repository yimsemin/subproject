import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LANGUAGE_KEY, THEME_KEY, SITE_LANGUAGES, explicitLanguage, languagePreference,
  localizeHref, rememberLanguage, renderedLanguage,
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

test("localized address keeps repeated unrelated queries and fragments", () => {
  const input = base + "?lang=fr&tag=first&tag=second&lang=en#main";
  const english = localizeHref(input, "en");
  assert.deepEqual(english.searchParams.getAll("lang"), ["en"]);
  assert.deepEqual(english.searchParams.getAll("tag"), ["first", "second"]);
  assert.equal(english.hash, "#main");
  assert.equal(localizeHref(input, "ko").href, base + "?tag=first&tag=second#main");
});

function portal({ href, render = "ko", mode = "query", pref, blocked = false }) {
  const storage = saved(pref);
  let replaced = null;
  let historyUpdated = null;
  const location = { href, replace(next) { replaced = next; } };
  const history = { state: {}, replaceState(state, _title, next) {
    assert.equal(state, this.state);
    historyUpdated = next;
    location.href = next;
  } };
  const link = { dataset: { siteLanguage: render === "ko" ? "en" : "ko" } };
  const browser = { location, history, get localStorage() {
    if (blocked) throw Error("storage is unavailable");
    return storage;
  }, document: {
    documentElement: { lang: render },
    querySelector: () => ({ dataset: { languageMode: mode } }),
    querySelectorAll: () => [link],
  } };
  mountPortalLanguage(browser);
  return { storage, replaced, historyUpdated, link };
}

test("stored English follows an unmarked portal URL while explicit Korean resets it", () => {
  const visit = portal({ href: base + "?tag=a&tag=b#main", pref: "en" });
  assert.equal(visit.replaced, base + "?tag=a&tag=b&lang=en#main");
  const english = portal({ href: visit.replaced, render: "en", pref: "en" });
  assert.equal(english.replaced, null);
  assert.equal(english.link.href, "/?tag=a&tag=b&lang=ko#main");
  const ko = portal({ href: new URL(english.link.href, base).href, pref: "en" });
  assert.equal(ko.replaced, null);
  assert.equal(ko.historyUpdated, base + "?tag=a&tag=b#main");
  assert.equal(ko.storage.getItem(LANGUAGE_KEY), "ko");
  assert.equal(ko.link.href, "/?tag=a&tag=b&lang=en#main");
});

test("explicit Korean works without storage and Pages /en/ remains a real entry path", () => {
  const blocked = portal({ href: base + "?lang=ko#main", pref: "en", blocked: true });
  assert.equal(blocked.replaced, null);
  assert.equal(blocked.historyUpdated, null);
  const staticEnglish = portal({ href: base + "en/?tag=a#main", render: "en", mode: "path", pref: "ko" });
  assert.equal(staticEnglish.replaced, null);
  assert.equal(staticEnglish.storage.getItem(LANGUAGE_KEY), "en");
  assert.equal(staticEnglish.link.href, "/?tag=a#main");
});
