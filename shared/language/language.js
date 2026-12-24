// 언어 주소·저장·화면 문구 교체를 맡는 공용 브라우저 스크립트. 기준: docs/shared-language.md
// 빌드(build.mjs)가 <앱>/subproject/language.js로 복사하고 각 페이지의 <head>에 연결한다.
(() => {
  const KEY = "subproject.lang";
  const DEFAULT = "ko";
  const SITE = ["ko", "en"];
  const script = document.currentScript;
  const root = new URL("../", script.src).pathname;
  const supported = script.dataset.languages.split(" ");
  const attributes = { label: "aria-label", placeholder: "placeholder", content: "content", alt: "alt", title: "title" };

  const read = (key) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const save = (language) => {
    try { localStorage.setItem(KEY, language); return true; } catch { return false; /* 주소가 선택을 유지한다. */ }
  };
  const folderOf = (url) => url.pathname.startsWith(root)
    ? /^([a-z]{2})\/(?:index\.html)?$/.exec(url.pathname.slice(root.length))?.[1] ?? null : null;
  const address = (url, language) => {
    const next = new URL(url);
    next.pathname = root + (language === DEFAULT && folderOf(url) !== language ? "" : language + "/");
    next.searchParams.delete("lang");
    return next;
  };

  const url = new URL(location.href);
  // ?lang=은 예전에 공유한 링크를 언어 주소로 옮길 때만 읽는다.
  const linked = url.searchParams.getAll("lang");
  const explicit = [linked.length === 1 ? linked[0] : null, folderOf(url)].find((value) => SITE.includes(value));
  const saved = Boolean(explicit) && save(explicit);
  // 공용 저장값이 생기기 전에 앱이 따로 기억한 언어는 한 번만 이어받는다.
  const stored = [read(KEY), script.dataset.legacyKey ? read(script.dataset.legacyKey) : null]
    .find((value) => SITE.includes(value));
  const requested = explicit ?? stored ?? DEFAULT;
  if (supported.includes(requested)) {
    const next = address(url, requested);
    if (next.href !== url.href) {
      if (document.documentElement.lang !== requested) location.replace(next);
      // 저장하지 못한 한국어 선택은 주소에 남겨 다음에 열 때도 따른다.
      else if (saved || !linked.length || explicit !== DEFAULT) history.replaceState(history.state, "", next);
    }
  }

  const lookup = (messages, key) => messages[key] ?? key.split(".").reduce((node, part) => node?.[part], messages);
  function translate(messages, scope = document) {
    const text = (key) => {
      const value = lookup(messages, key);
      return typeof value === "string" && value.trim() ? value : null;
    };
    for (const element of scope.querySelectorAll("[data-i18n]")) {
      const value = text(element.getAttribute("data-i18n"));
      if (value !== null) element.textContent = value;
    }
    for (const [suffix, name] of Object.entries(attributes)) {
      for (const element of scope.querySelectorAll(`[data-i18n-${suffix}]`)) {
        const value = text(element.getAttribute(`data-i18n-${suffix}`));
        if (value !== null) element.setAttribute(suffix === "label" && element.localName === "optgroup" ? "label" : name, value);
      }
    }
  }

  // 주소의 폴더가 바뀌면 상대 링크, 아이콘, 매니페스트가 다른 곳을 가리키므로 먼저 지금 주소를 기준으로 고정한다.
  // "#…", "?…", "./"는 현재 화면을 가리키므로 그대로 둔다.
  function pinLinks() {
    for (const link of document.querySelectorAll("a[href], area[href], link[rel$=icon][href], link[rel=manifest][href]")) {
      const href = link.getAttribute("href");
      if (href && !/^(?:[#?/]|\.\/$|[a-z][a-z0-9+.-]*:)/i.test(href)) link.setAttribute("href", new URL(href, location.href).href);
    }
  }

  const listeners = new Set();
  const current = () => document.documentElement.lang;
  function change(language) {
    if (!supported.includes(language) || language === current()) return;
    save(language);
    pinLinks();
    history.replaceState(history.state, "", address(new URL(location.href), language));
    document.documentElement.lang = language;
    for (const picker of document.querySelectorAll("select[data-sp-tool-language]")) picker.value = language;
    for (const listener of listeners) listener(language);
  }
  document.addEventListener("change", (event) => {
    if (event.target.matches?.("select[data-sp-tool-language]")) change(event.target.value);
  }, { capture: true });
  // 언어마다 화면이 따로 있는 홈페이지는 선택 상자 대신 링크로 옮긴다. 쿼리와 해시는 유지한다.
  // 폴더 없는 한국어 주소는 저장한 언어를 따르므로, 새 탭으로 열 때를 포함해 옮기기 전에 저장한다.
  function mountLink(link) {
    const language = link.dataset.spLanguageLink;
    if (!supported.includes(language)) return;
    const next = address(new URL(location.href), language);
    link.href = next.pathname + next.search + next.hash;
    for (const type of ["click", "auxclick", "contextmenu"]) link.addEventListener(type, () => save(language));
  }
  document.addEventListener("DOMContentLoaded", () => {
    for (const picker of document.querySelectorAll("select[data-sp-tool-language]")) picker.value = current();
    for (const link of document.querySelectorAll("a[data-sp-language-link]")) mountLink(link);
  }, { once: true });

  globalThis.subProjectLanguage = Object.freeze({
    current,
    change,
    translate,
    // 언어가 바뀐 뒤 부른다. 화면의 고정 문구는 translate로, 코드가 만든 문구는 앱이 다시 그린다.
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
})();
