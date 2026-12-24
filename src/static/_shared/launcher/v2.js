// The page's shared language script has already applied and saved the choice, so the button follows the page.
export function homeTarget(language) {
  return language === "en" ? { href: "/en/", label: "subProject home" } : { href: "/", label: "subProject 홈으로" };
}

export function mountLauncher(host) {
  if (!/^[a-z][a-z0-9-]{0,49}$/.test(host.getAttribute("data-subproject-launcher") ?? "")
    || host.hasAttribute("data-sp-launcher-mounted")) return;

  const doc = host.ownerDocument;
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
    const { href, label } = homeTarget(doc.documentElement.lang);
    control.setAttribute("href", href);
    control.setAttribute("aria-label", label);
    control.title = label;
  };
  sync();
  // Apps can change the language without reloading the page.
  for (const event of ["focus", "pointerdown", "click"]) control.addEventListener(event, sync);

  host.setAttribute("data-sp-launcher-mounted", "");
  host.classList.add("sp-launcher");
  host.append(control);
}

if (typeof document !== "undefined") {
  const host = document.querySelector("[data-subproject-launcher]");
  if (host) mountLauncher(host);
}
