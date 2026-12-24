import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const script = readFileSync(new URL("preferences.js", import.meta.url), "utf8");

function open({ saved = {}, dark = false, blocked = false, data = { theme: "" } } = {}) {
  const store = new Map(Object.entries(saved));
  const events = {};
  const on = (type, listener) => { (events[type] ??= []).push(listener); };
  const media = { matches: dark, addEventListener: (_, listener) => on("media", listener) };
  const picker = { value: "", matches: () => true };
  const root = { dataset: {} };
  const context = {
    matchMedia: (query) => { assert.equal(query, "(prefers-color-scheme: dark)"); return media; },
    MutationObserver: class { observe() {} },
    addEventListener: on,
    document: {
      currentScript: { dataset: data }, documentElement: root, addEventListener: on,
      querySelectorAll: (selector) => selector.startsWith(".sp-tool-preferences") ? [] : [picker],
    },
    get localStorage() {
      if (blocked) throw Error("blocked");
      return { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    },
  };
  context.window = context;
  vm.runInNewContext(script, context);
  const first = root.dataset.theme;
  const fire = (type, event) => events[type].forEach((listener) => listener(event));
  fire("DOMContentLoaded");
  return {
    first, store, api: context.subProjectTheme,
    state: () => [picker.value, root.dataset.theme],
    pick(value) { picker.value = value; fire("change", { target: picker }); },
    system(value) { media.matches = value; fire("media"); },
    storage(key, value) { if (value === null) store.clear(); else store.set(key, value); fire("storage", { key }); },
  };
}

test("the theme is applied before the page is drawn and follows the system until the user chooses", () => {
  const page = open({ dark: true, saved: { "subproject.theme": "unknown" } });
  assert.equal(page.first, "dark");
  assert.deepEqual(page.state(), ["system", "dark"]);
  const seen = [];
  page.api.onChange((theme) => seen.push(theme));
  page.system(false);
  assert.deepEqual(page.state(), ["system", "light"]);
  assert.equal(page.store.get("subproject.theme"), "unknown", "only a choice is stored");
  page.pick("dark");
  page.system(false);
  assert.deepEqual(page.state(), ["dark", "dark"]);
  assert.equal(page.store.get("subproject.theme"), "dark");
  assert.deepEqual(seen, ["light", "dark"]);
});

test("another tab and an app's old choice are followed", () => {
  const page = open({ saved: { "sample.theme": "dark" }, data: { theme: "", legacyThemeKey: "sample.theme" } });
  assert.deepEqual(page.state(), ["dark", "dark"]);
  page.storage("subproject.theme", "light");
  assert.deepEqual(page.state(), ["light", "light"]);
  page.storage(null, null);
  assert.deepEqual(page.state(), ["system", "light"]);
  assert.equal(open({ saved: { "sample.theme": "dark", "subproject.theme": "light" }, data: { theme: "", legacyThemeKey: "sample.theme" } }).first, "light");
});

test("blocked storage still changes this page, and an app without themes is left alone", () => {
  const page = open({ blocked: true });
  page.pick("dark");
  page.system(false);
  assert.deepEqual(page.state(), ["dark", "dark"]);
  const plain = open({ saved: { "subproject.theme": "dark" }, data: {} });
  assert.equal(plain.api, undefined);
  assert.equal(plain.first, undefined);
});
