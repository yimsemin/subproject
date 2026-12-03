const copy = {
  ko: { menu: "subProject 메뉴", home: "subProject 홈으로 이동" },
  en: { menu: "subProject menu", home: "Go to subProject home" },
};

export function homeTarget(href) {
  const values = new URL(href).searchParams.getAll("lang");
  const english = values.length === 1 && values[0] === "en";
  return { href: english ? "/?lang=en" : "/", ...copy[english ? "en" : "ko"] };
}

export function mountLauncher(host, getHref) {
  const doc = host.ownerDocument;
  if (!/^[a-z][a-z0-9-]{0,49}$/.test(host.getAttribute("data-subproject-launcher") ?? "")
    || host.hasAttribute("data-sp-launcher-mounted")) return;

  function make(tag, name) {
    const node = doc.createElement(tag);
    node.className = "sp-launcher__" + name;
    return node;
  }

  function addIcon(control) {
    const icon = make("span", "icon");
    icon.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) icon.append(doc.createElement("span"));
    control.append(icon);
  }

  host.setAttribute("data-sp-launcher-mounted", "");
  host.classList.add("sp-launcher");
  const panel = make("nav", "panel");
  if (typeof panel.showPopover !== "function") {
    const link = make("a", "control");
    const sync = () => {
      const target = homeTarget(getHref());
      link.setAttribute("href", target.href);
      link.setAttribute("aria-label", target.home);
    };
    sync();
    link.addEventListener("focus", sync);
    link.addEventListener("click", sync);
    addIcon(link);
    host.append(link);
    return;
  }

  let id = "sp-launcher-v2-menu";
  while (doc.getElementById(id)) id += "-";
  panel.id = id;
  panel.setAttribute("popover", "auto");

  const button = make("button", "control");
  button.type = "button";
  button.setAttribute("popovertarget", id);
  addIcon(button);

  const home = make("a", "home");
  home.setAttribute("referrerpolicy", "no-referrer");
  const logo = make("img", "logo");
  logo.src = "/logo-light.png";
  logo.alt = "subProject";
  home.append(logo);
  panel.append(home);

  const sync = () => {
    const target = homeTarget(getHref());
    button.setAttribute("aria-label", target.menu);
    panel.setAttribute("aria-label", target.menu);
    home.setAttribute("aria-label", target.home);
    home.setAttribute("href", target.href);
  };
  sync();
  button.addEventListener("focus", sync);
  panel.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") sync();
  });
  host.append(button, panel);
}

if (typeof document !== "undefined") {
  const host = document.querySelector("[data-subproject-launcher]");
  if (host) mountLauncher(host, () => location.href);
}
