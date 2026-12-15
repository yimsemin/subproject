document.querySelectorAll("[data-project-list]").forEach(function (section) {
  var bar = section.querySelector(".filters");
  var rows = section.querySelectorAll(".project");
  var groups = section.querySelectorAll("[data-project-group]");
  if (!bar || !rows.length) return;

  var buttons = bar.querySelectorAll("button[data-filter]");

  function apply(filter) {
    rows.forEach(function (row) {
      var match = filter === "all" || (filter === "archived"
        ? row.getAttribute("data-archived") === "true"
        : row.getAttribute("data-category") === filter);
      row.hidden = !match;
    });
    groups.forEach(function (group) {
      group.hidden = !group.querySelector(".project:not([hidden])");
    });
    buttons.forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-filter") === filter));
    });
  }

  buttons.forEach(function (button) {
    button.addEventListener("click", function () {
      apply(button.getAttribute("data-filter"));
    });
  });

  bar.hidden = false;
  apply("all");
});

(() => {
  const picker = document.querySelector("[data-theme-preference]");
  if (!picker) return;
  const logo = document.querySelector("[data-theme-logo]");
  const key = "subproject.theme";
  let storage = null;
  let preference = null;
  try {
    storage = window.localStorage;
    preference = storage.getItem(key);
  } catch { /* The preference can still be changed for this page. */ }

  const apply = (value) => {
    const theme = value === "light" || value === "dark" ? value : "system";
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    if (logo) logo.media = theme === "system" ? "(prefers-color-scheme: dark)" : theme === "dark" ? "all" : "not all";
    picker.value = theme;
  };

  apply(preference);
  picker.addEventListener("change", () => {
    apply(picker.value);
    try { storage?.setItem(key, picker.value); } catch { /* The applied theme remains visible. */ }
  });
  window.addEventListener("storage", (event) => {
    if (storage && event.storageArea === storage && (event.key === key || event.key === null)) apply(event.newValue);
  });
  picker.hidden = false;
})();
