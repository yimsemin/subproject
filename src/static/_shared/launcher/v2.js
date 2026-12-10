// An older gateway without the new module should still render a working home link.
const preferences = await import("../preferences/v1.js").catch(() => null);

export function homeTarget(href, storage, uiLanguage) {
  const current = new URL(href);
  const explicit = current.searchParams.getAll("lang");
  const language = preferences?.languagePreference(current, storage)
    ?? (explicit.length === 1 && explicit[0] === "en" ? "en" : "ko");
  // Do not attach tool-specific query parameters or a fragment to the portal link.
  const target = new URL("/", current);
  if (language !== "ko") target.searchParams.set("lang", language);
  return {
    href: target.pathname + target.search,
    label: (uiLanguage ?? language) === "en" ? "subProject home" : "subProject 홈으로",
  };
}

export function mountLauncher(host, getHref) {
  if (!/^[a-z][a-z0-9-]{0,49}$/.test(host.getAttribute("data-subproject-launcher") ?? "")
    || host.hasAttribute("data-sp-launcher-mounted")) return;

  const doc = host.ownerDocument;
  const storage = preferences?.browserStorage(doc.defaultView);
  preferences?.rememberLanguage(getHref(), storage);
  const control = doc.createElement("a");
  control.className = "sp-launcher__control";
  control.setAttribute("referrerpolicy", "no-referrer");

  const fallback = doc.createElement("span");
  fallback.className = "sp-launcher__fallback";
  fallback.setAttribute("aria-hidden", "true");
  fallback.textContent = "P";
  const icon = doc.createElement("img");
  icon.className = "sp-launcher__icon";
  icon.setAttribute("alt", "");
  icon.setAttribute("width", "24");
  icon.setAttribute("height", "24");
  icon.hidden = true;
  icon.addEventListener("load", () => {
    icon.hidden = false;
    fallback.hidden = true;
  });
  icon.addEventListener("error", () => {
    icon.hidden = true;
    fallback.hidden = false;
  });
  icon.setAttribute("src", "/favicon.png");
  control.append(fallback, icon);

  const sync = () => {
    const { href, label } = homeTarget(getHref(), storage, doc.documentElement?.lang || undefined);
    control.setAttribute("href", href);
    control.setAttribute("aria-label", label);
    control.title = label;
  };
  sync();
  // Apps can change the language with replaceState without reloading the page.
  for (const event of ["focus", "pointerdown", "click"]) control.addEventListener(event, sync);

  host.setAttribute("data-sp-launcher-mounted", "");
  host.classList.add("sp-launcher");
  host.append(control);
}

if (typeof document !== "undefined") {
  const host = document.querySelector("[data-subproject-launcher]");
  if (host) mountLauncher(host, () => location.href);
}
