/* Мелкие эффекты темы: печать промпта. Прогресс и квизы — в game.js. */
(function () {
  "use strict";
  function typewrite() {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelectorAll("[data-type]").forEach(function (node) {
      var text = node.getAttribute("data-type") || "";
      if (reduce) { node.textContent = text; return; }
      node.textContent = "";
      var i = 0;
      var timer = setInterval(function () {
        i += 1;
        node.textContent = text.slice(0, i);
        if (i >= text.length) clearInterval(timer);
      }, 42);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", typewrite);
  else typewrite();
})();
