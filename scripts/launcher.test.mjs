import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

function fixture() {
  const doc = { createElement: (name) => new Node(name), createElementNS: (_ns, name) => new Node(name), getElementById: () => null };
  class Node {
    constructor(name) {
      this.ownerDocument = doc;
      this.name = name;
      this.attrs = new Map();
      this.children = [];
      this.listeners = new Map();
      this.classList = { add() {} };
    }
    set innerHTML(_value) { throw new Error("The launcher must not write HTML"); }
    setAttribute(name, value) { this.attrs.set(name, value); }
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    hasAttribute(name) { return this.attrs.has(name); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
  }
  const host = new Node("div");
  host.setAttribute("data-subproject-launcher", "wakeup");
  host.setAttribute("data-subproject-tool-name", "Wakeup");
  return host;
}

test("v2 mounts one accessible favicon link and follows the page language", async () => {
  const { mountLauncher } = await import("../src/static/_shared/launcher/v2.js");
  const host = fixture();
  host.ownerDocument.documentElement = { lang: "en" };
  for (const _ of [1, 2]) mountLauncher(host);
  assert.equal(host.children.length, 1);
  const [link] = host.children;
  assert.equal(link.name, "a");
  assert.equal(link.getAttribute("href"), "/en/");
  assert.equal(link.getAttribute("aria-label"), "subProject home");
  assert.equal(link.getAttribute("referrerpolicy"), "no-referrer");
  assert.equal(link.title, "subProject home");
  const [fallback, icon] = link.children;
  assert.equal(icon.name, "img");
  assert.equal(icon.getAttribute("src"), "/favicon.png");
  assert.equal(icon.getAttribute("alt"), "");
  assert.equal(fallback.textContent, "P");
  assert.equal(fallback.getAttribute("aria-hidden"), "true");
  icon.listeners.get("load")();
  assert.equal(icon.hidden, false);
  assert.equal(fallback.hidden, true);
  icon.listeners.get("error")();
  assert.equal(icon.hidden, true);
  assert.equal(fallback.hidden, false);
  // The page can change its language without a reload.
  for (const [lang, href, label] of [["ko", "/", "subProject 홈으로"], ["en", "/en/", "subProject home"], ["ko", "/", "subProject 홈으로"]]) {
    host.ownerDocument.documentElement.lang = lang;
    for (const event of ["focus", "pointerdown", "click"]) link.listeners.get(event)();
    assert.equal(link.getAttribute("href"), href);
    assert.equal(link.getAttribute("aria-label"), label);
  }

  const css = await readFile("dist-worker/assets/_shared/launcher/v2.css", "utf8");
  assert.match(css, /inline-size: 44px/);
  assert.match(css, /object-fit: contain/);
  assert.doesNotMatch(css, /__panel|__logo|__home/);
});

const { embedHomeButton } = await import("../src/static/_shared/launcher/embed-v2.js");

function embedTest({ path = "/tools/demo/", lang = "ko", origin = "https://subproject.kr", standalone = false } = {}) {
  const callbacks = new Map();
  const fullscreen = { matches: false, addEventListener(name, callback) { callbacks.set(name, callback); } };
  const document = { fullscreenElement: null, addEventListener(name, callback) { callbacks.set(name, callback); } };
  const host = fixture();
  host.ownerDocument.documentElement = { lang };
  host.setAttribute("data-subproject-launcher", "demo");
  host.hidden = true;
  Object.defineProperty(host, "firstElementChild", { get() { return this.children[0]; } });
  const events = [];
  const browser = {
    document, location: new URL(path, origin), navigator: {},
    matchMedia: query => query === "(display-mode: fullscreen)" ? fullscreen : { matches: standalone },
  };
  const options = {
    sourceOrigin: "https://subproject.kr",
    style: async () => { events.push("style"); },
    component: async () => {
      events.push("module");
      return await import("../src/static/_shared/launcher/v2.js");
    },
  };
  return { host, options, browser, events, fullscreen, callbacks };
}

test("one-time embed loads the root assets in order and hides the home button in fullscreen", async () => {
  const { host, browser, options, events, fullscreen, callbacks } = embedTest({
    path: "/tools/demo/en/?private=keep-in-tool#state", lang: "en",
  });
  assert.equal(await embedHomeButton(host, browser, options), true);
  assert.deepEqual(events, ["style", "module"]);
  assert.equal(host.firstElementChild.getAttribute("href"), "/en/");
  assert.equal(host.hidden, false);
  fullscreen.matches = true;
  callbacks.get("change")();
  assert.equal(host.hidden, true);
  fullscreen.matches = false;
  callbacks.get("change")();
  assert.equal(host.hidden, false);
  assert.equal(await embedHomeButton(host, browser, options), false);
  assert.equal(host.children.length, 1);
});

test("embed shows the home button on each language address of its own tool", async () => {
  for (const [path, lang, home] of [["/tools/demo/", "ko", "/"], ["/tools/demo/ko/", "ko", "/"], ["/tools/demo/en/", "en", "/en/"]]) {
    const { host, browser, options } = embedTest({ path, lang });
    assert.equal(await embedHomeButton(host, browser, options), true, path);
    assert.equal(host.hidden, false);
    assert.equal(host.firstElementChild.getAttribute("href"), home, path);
  }
});

test("embed does not load on the wrong path, another origin, or installed mode", async () => {
  for (const input of [{ path: "/" }, { path: "/tools/demo/child/" }, { path: "/tools/demo/fr/" }, { path: "/tools/demo/en/child/" },
    { path: "/tools/other/en/" }, { origin: "https://example.invalid" }, { standalone: true }]) {
    const { host, browser, options, events } = embedTest(input);
    assert.equal(await embedHomeButton(host, browser, options), false);
    assert.equal(host.hidden, true);
    assert.deepEqual(events, []);
  }
});

test("embed leaves the host hidden after a missing asset", async () => {
  for (const asset of ["style", "component"]) {
    const { host, browser, options } = embedTest();
    options[asset] = async () => { throw new Error("missing"); };
    assert.equal(await embedHomeButton(host, browser, options), false);
    assert.equal(host.hidden, true);
    assert.equal(host.hasAttribute("data-sp-launcher-mounted"), false);
  }
});

test("Workers output includes the optional versioned embed", async () => {
  const name = "_shared/launcher/embed-v2.js";
  assert.equal(await readFile(`dist-worker/assets/${name}`, "utf8"), await readFile(`src/static/${name}`, "utf8"));
});
