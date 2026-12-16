import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { generateLauncherData } from "./launcher-data.mjs";
import { launcherLocale, launcherTools, mountLauncher } from "../src/static/_shared/launcher/v1.js";

const project = (id, extra = {}) => ({
  id, name: id, status: "available", listed: true, repo: "private-value", ...extra,
});
const tool = (id, extra = {}) => ({ id, path: `/tools/${id}/`, english: true, related: [], ...extra });
const webHref = (query) => `https://subproject.kr/tools/wakeup/${query}`;

test("registry is opt-in and publishes no private fields", async () => {
  const data = generateLauncherData([tool("wake")], [project("wake"), project("ignored")]);
  assert.deepEqual(data, { version: 1, tools: [{ ...tool("wake"), name: "wake" }] });
  const registry = JSON.parse(await readFile("src/data/launcher.json", "utf8"));
  const projects = JSON.parse(await readFile("src/data/projects.json", "utf8"));
  const expected = generateLauncherData(registry, projects);
  for (const dir of ["dist", "dist-worker/assets"]) {
    const generated = JSON.parse(await readFile(`${dir}/_shared/launcher/tools-v1.json`, "utf8"));
    assert.deepEqual(generated, expected);
    const home = await readFile(`${dir}/index.html`, "utf8");
    assert.doesNotMatch(home, /data-subproject-launcher|\/_shared\/launcher/);
  }
});

test("published launcher links only the four tool paths and localizes supported destinations", async () => {
  const data = JSON.parse(await readFile("dist-worker/assets/_shared/launcher/tools-v1.json", "utf8"));
  const tools = [
    ["wakeup", "Wakeup", ["simple-light", "videoready", "tracktxt"]],
    ["simple-light", "Simple Light", ["wakeup", "videoready", "tracktxt"]],
    ["videoready", "VideoReady", ["tracktxt", "simple-light", "wakeup"]],
    ["tracktxt", "TrackTXT", ["videoready", "wakeup", "simple-light"]],
  ];
  assert.deepEqual(data.tools.map(({ id, path }) => [id, path]), tools.map(([id]) => [id, `/tools/${id}/`]));
  for (const [id, name, related] of tools) {
    assert.equal(launcherTools(data, id, "ko").current, name);
    assert.equal(launcherTools(data, id, "en").current, name);
    for (const locale of ["ko", "en"]) {
      const model = launcherTools(data, id, locale);
      assert.deepEqual(model.related.map(({ href }) => href), related.map((target) => (
        `/tools/${target}/${locale === "en" && target !== "tracktxt" ? "?lang=en" : ""}`
      )));
    }
  }
});

test("registry rejects related references and unsafe targets", () => {
  for (const path of ["//evil.test/", "/tools/../", "/a/?password=x", "/tools/%5c/"]) {
    assert.throws(() => generateLauncherData([tool("wake", { path })], [project("wake")]));
  }
  for (const related of [["wake"], ["absent"], ["a", "b", "c", "d"], ["a", "a"]]) {
    assert.throws(() => generateLauncherData([tool("wake", { related })], [project("wake")]));
  }
  assert.throws(() => generateLauncherData([tool("wake")], [project("wake", { listed: false })]));
});

test("only a single supported language crosses between tools", () => {
  assert.equal(launcherLocale(webHref("?lang=en&token=do-not-copy#private")), "en");
  for (const suffix of ["", "?lang=ko", "?lang=en&lang=en", "?lang=EN"]) {
    assert.equal(launcherLocale(webHref(suffix)), "ko");
  }
  assert.equal(launcherTools({ version: 999, tools: [] }, "wakeup", "en"), null);
  const names = ["first", "second", "third", "fourth", "unrelated"];
  const model = launcherTools({ version: 1, tools: [
    { ...tool("wakeup", { related: ["wakeup", "evil", "first", "first", "second", "third", "fourth"] }), name: "Wakeup" },
    { ...tool("evil", { path: "//evil.test/" }), name: "Unsafe" },
    ...names.map((name) => ({ ...tool(name), name, english: name !== "second" })),
  ] }, "wakeup", "en");
  assert.deepEqual(model.related, [
    { name: "first", href: "/tools/first/?lang=en" },
    { name: "second", href: "/tools/second/" },
    { name: "third", href: "/tools/third/?lang=en" },
  ]);
});

function fixture({ native = true } = {}) {
  const doc = { createElement: (name) => new Node(name), createElementNS: (_ns, name) => new Node(name), getElementById: () => null };
  class Node {
    constructor(name) {
      this.ownerDocument = doc;
      this.name = name;
      this.attrs = new Map();
      this.children = [];
      this.listeners = new Map();
      this.classList = { add() {} };
      if (native) this.showPopover = () => {};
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

test("tool opt-in, non-modal popover, failure leaves navigation intact and opens a retry", async () => {
  const host = fixture();
  const badName = '<img src=x onerror="alert(1)">';
  let calls = 0;
  const api = async (url, opts) => {
    calls++;
    assert.equal(url, "/_shared/launcher/tools-v1.json");
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.mode, "same-origin");
    assert.equal(opts.referrerPolicy, "no-referrer");
    if (calls === 1) throw Error("offline");
    return { ok: true, json: async () => ({ version: 1, tools: [
      { ...tool("wakeup", { related: ["safe"] }), name: "Wakeup" },
      { ...tool("safe"), name: badName },
    ] }) };
  };
  let href = webHref("?lang=en&token=do-not-copy#private");
  mountLauncher(host, () => href, api);
  mountLauncher(host, webHref(""), api);
  assert.equal(host.children.length, 2);
  assert.equal(calls, 0, "never fetch until the panel is opened");
  const [button, panel] = host.children;
  assert.equal(panel.getAttribute("popover"), "auto");
  assert.equal(button.getAttribute("popovertarget"), panel.id);
  assert.equal(panel.listeners.has("keydown"), false);
  const [current, home, all, related, status] = panel.children;
  assert.equal(current.name, "p");
  assert.equal(current.textContent, "Current tool: Wakeup");
  assert.equal(home.getAttribute("href"), "/?lang=en");
  assert.equal(all.getAttribute("href"), "/tools/?lang=en");
  const open = () => panel.listeners.get("toggle")({ newState: "open" });
  await open();
  assert.equal(status.hidden, false);
  assert.equal(related.hidden, true);
  await open();
  assert.equal(status.hidden, true);
  assert.equal(related.hidden, false);
  assert.equal(related.children[1].textContent, badName, "untrusted names remain text");
  assert.deepEqual(related.children[1].children, []);
  assert.equal(related.children[1].getAttribute("href"), "/tools/safe/?lang=en");
  href = webHref("?lang=ko&token=do-not-copy");
  await open();
  assert.equal(home.getAttribute("href"), "/");
  assert.equal(all.getAttribute("href"), "/tools/");
  assert.equal(related.children[1].getAttribute("href"), "/tools/safe/");
  assert.equal(calls, 2);
});

test("without popovers the control links directly to the tool index", () => {
  const host = fixture({ native: false });
  mountLauncher(host, webHref("?lang=en#private"), () => assert.fail("must not fetch"));
  const [link] = host.children;
  assert.equal(link.name, "a");
  assert.equal(link.getAttribute("href"), "/tools/?lang=en");
  assert.equal(link.getAttribute("aria-label"), "All tools");
});

test("v2 mounts one accessible favicon link and passes only the portal language", async () => {
  const { mountLauncher, homeTarget } = await import("../src/static/_shared/launcher/v2.js");
  let href = webHref("?lang=en&tool-input=sample#private");
  assert.deepEqual(homeTarget(href), { href: "/en/", label: "subProject home" });
  const host = fixture();
  for (const _ of [1, 2]) mountLauncher(host, () => href);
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
  href = webHref("?lang=ko&tool-input=sample");
  link.listeners.get("click")();
  assert.equal(link.getAttribute("href"), "/");
  assert.equal(link.getAttribute("aria-label"), "subProject 홈으로");
  assert.equal(homeTarget(webHref("?lang=en&lang=ko")).href, "/");

  const css = await readFile("dist-worker/assets/_shared/launcher/v2.css", "utf8");
  assert.match(css, /inline-size: 44px/);
  assert.match(css, /object-fit: contain/);
  assert.doesNotMatch(css, /__panel|__logo|__home/);
});

test("v2 preserves stored English across a Korean-only tool without relabeling its button", async () => {
  const { mountLauncher } = await import("../src/static/_shared/launcher/v2.js");
  const host = fixture();
  host.ownerDocument.documentElement = { lang: "ko" };
  const writes = [];
  host.ownerDocument.defaultView = {
    localStorage: { getItem: () => "en", setItem: (...entry) => writes.push(entry) },
  };
  mountLauncher(host, () => webHref("?tool-path=private#private"));
  const [link] = host.children;
  assert.equal(link.getAttribute("href"), "/en/");
  assert.equal(link.getAttribute("aria-label"), "subProject 홈으로");
  assert.deepEqual(writes, []);
});

test("v2 preserves home navigation if the preferences module is missing", async () => {
  const source = await readFile("src/static/_shared/launcher/v2.js");
  // A data URL cannot resolve the relative import, just like a gateway missing the module.
  const { mountLauncher } = await import("data:text/javascript;base64," + source.toString("base64"));
  const host = fixture();
  mountLauncher(host, () => webHref("?lang=en&tool-private=1"));
  assert.equal(host.children[0].getAttribute("href"), "/en/");
  assert.equal(host.children[0].children[1].getAttribute("src"), "/favicon.png");
});

test("v2 follows tool language folders without a reload, even when storage is blocked", async () => {
  const { mountLauncher } = await import("../src/static/_shared/launcher/v2.js");
  const source = await readFile("src/static/_shared/launcher/v2.js");
  const fallbackOnly = await import("data:text/javascript;base64," + source.toString("base64"));
  for (const mount of [mountLauncher, fallbackOnly.mountLauncher]) {
    const host = fixture();
    host.ownerDocument.defaultView = { get localStorage() { throw Error("blocked"); } };
    let href = webHref("en/");
    mount(host, () => href);
    const [link] = host.children;
    assert.equal(link.getAttribute("href"), "/en/");
    for (const [path, target] of [["ko/", "/"], ["en/", "/en/"], ["", "/"]]) {
      href = webHref(path);
      link.listeners.get("click")();
      assert.equal(link.getAttribute("href"), target, path);
    }
  }
});

test("v2 saves the folder language so the unmarked home stays Korean", async () => {
  const { mountLauncher } = await import("../src/static/_shared/launcher/v2.js");
  const host = fixture();
  let stored = "en";
  host.ownerDocument.defaultView = {
    localStorage: { getItem: () => stored, setItem: (_key, value) => { stored = value; } },
  };
  let href = webHref("en/");
  mountLauncher(host, () => href);
  const [link] = host.children;
  href = webHref("ko/");
  link.listeners.get("pointerdown")();
  assert.equal(link.getAttribute("href"), "/");
  assert.equal(stored, "ko");
});

test("legacy module load callbacks get a mounted anchor before delayed preferences", async () => {
  const source = await readFile("src/static/_shared/launcher/v2.js", "utf8");
  const token = Symbol.for("subproject launcher test: obsolete gateway");
  let release;
  globalThis[token] = new Promise((resolve) => { release = resolve; });
  const delayed = "data:text/javascript;base64," + Buffer.from(
    'await globalThis[Symbol.for("subproject launcher test: obsolete gateway")];'
    + 'export const languagePreference = () => "en"; export const rememberLanguage = () => {};',
  ).toString("base64");
  const fixtureModule = "data:text/javascript;base64," + Buffer.from(
    source.replace('import("../preferences/v1.js")', "import(" + JSON.stringify(delayed) + ")"),
  ).toString("base64");
  try {
    const { mountLauncher } = await Promise.race([
      import(fixtureModule),
      new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error("Launcher waited on a shared asset")), 250);
        timer.unref();
      }),
    ]);
    const host = fixture();
    mountLauncher(host, () => webHref(""));
    assert.equal(host.hasAttribute("data-sp-launcher-mounted"), true);
    assert.equal(host.children[0].getAttribute("href"), "/");
    release();
    await import(delayed);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(host.children[0].getAttribute("href"), "/en/");
  } finally {
    release();
    delete globalThis[token];
  }
});

const { embedHomeButton } = await import("../src/static/_shared/launcher/embed-v2.js");

function embedTest({ path = "/tools/demo/", origin = "https://subproject.kr", standalone = false } = {}) {
  const callbacks = new Map();
  const fullscreen = { matches: false, addEventListener(name, callback) { callbacks.set(name, callback); } };
  const document = { fullscreenElement: null, addEventListener(name, callback) { callbacks.set(name, callback); } };
  const host = fixture();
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
    path: "/tools/demo/?lang=en&private=keep-in-tool#state",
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
  for (const [path, home] of [["/tools/demo/", "/"], ["/tools/demo/ko/", "/"], ["/tools/demo/en/", "/en/"]]) {
    const { host, browser, options } = embedTest({ path });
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
