const svgNamespace = "http://www.w3.org/2000/svg";

export function homeTarget(href) {
  const values = new URL(href).searchParams.getAll("lang");
  const english = values.length === 1 && values[0] === "en";
  return {
    href: english ? "/?lang=en" : "/",
    label: english ? "subProject home" : "subProject 홈으로",
  };
}

export function mountLauncher(host, getHref) {
  if (!/^[a-z][a-z0-9-]{0,49}$/.test(host.getAttribute("data-subproject-launcher") ?? "")
    || host.hasAttribute("data-sp-launcher-mounted")) return;

  const doc = host.ownerDocument;
  const control = doc.createElement("a");
  control.className = "sp-launcher__control";
  control.setAttribute("referrerpolicy", "no-referrer");

  const icon = doc.createElementNS(svgNamespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "21");
  icon.setAttribute("height", "21");
  icon.setAttribute("aria-hidden", "true");
  const house = doc.createElementNS(svgNamespace, "path");
  house.setAttribute("d", "M3 10.5 12 3l9 7.5h-2v9a1 1 0 0 1-1 1h-3.5v-6h-5v6H6a1 1 0 0 1-1-1v-9Z");
  icon.append(house);
  control.append(icon);

  const sync = () => {
    const { href, label } = homeTarget(getHref());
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
