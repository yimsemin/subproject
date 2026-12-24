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

// The logo is an image, so it follows the shared theme here instead of in CSS.
(() => {
  const logo = document.querySelector("[data-theme-logo]");
  const theme = globalThis.subProjectTheme;
  if (!logo || !theme) return;
  const show = (scheme) => { logo.media = scheme === "dark" ? "all" : "not all"; };
  show(theme.current());
  theme.onChange(show);
})();
