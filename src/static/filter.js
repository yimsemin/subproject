document.querySelectorAll("[data-project-list]").forEach(function (section) {
  var bar = section.querySelector(".filters");
  var rows = section.querySelectorAll(".project");
  if (!bar || !rows.length) return;

  var buttons = bar.querySelectorAll("button[data-filter]");

  function apply(filter) {
    rows.forEach(function (row) {
      var match = filter === "all" || (filter === "archived"
        ? row.getAttribute("data-archived") === "true"
        : row.getAttribute("data-category") === filter);
      row.hidden = !match;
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
