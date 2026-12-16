const slugPattern = /^[a-z][a-z0-9-]{0,49}$/;
const assetBase = new URL(".", import.meta.url);

function loadStyles(document) {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("v2.css", assetBase).href;
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener("error", reject, { once: true });
    document.head.append(link);
  });
}

// Keep the host hidden until both shared assets are ready; the tool itself is independent.
export async function embedHomeButton(host, browser, {
  style = loadStyles,
  component = () => import("./v2.js"),
  sourceOrigin = assetBase.origin,
} = {}) {
  if (!host || host.hasAttribute("data-sp-launcher-mounted")) return false;
  const slug = host.getAttribute("data-subproject-launcher") ?? "";
  const { document, location, navigator } = browser;
  const base = `/tools/${slug}/`;
  if (!slugPattern.test(slug) || ![base, `${base}ko/`, `${base}en/`].includes(location.pathname)
    || location.origin !== sourceOrigin || browser.matchMedia("(display-mode: standalone)").matches
    || navigator.standalone) return false;

  host.hidden = true;
  const fullscreen = browser.matchMedia("(display-mode: fullscreen)");
  try {
    await style(document);
    const { mountLauncher } = await component();
    mountLauncher(host, () => location.href);
    if (!host.hasAttribute("data-sp-launcher-mounted") || !host.firstElementChild) return false;

    const sync = () => {
      host.hidden = Boolean(document.fullscreenElement || document.webkitFullscreenElement || fullscreen.matches);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    fullscreen.addEventListener("change", sync);
    sync();
    return true;
  } catch {
    return false;
  }
}

if (typeof window !== "undefined") {
  const host = window.document.querySelector("[data-subproject-launcher]");
  void embedHomeButton(host, window);
}
