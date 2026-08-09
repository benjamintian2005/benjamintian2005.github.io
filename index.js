(function () {
  var el = document.getElementById("tagline");
  if (!el) return;

  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  if (prefersReducedMotion) return;

  var text = el.getAttribute("data-full-text") || el.textContent;
  el.textContent = "";

  var cursor = document.createElement("span");
  cursor.className = "cursor";
  cursor.textContent = " ";

  var i = 0;
  function typeNext() {
    if (i <= text.length) {
      el.textContent = text.slice(0, i);
      el.appendChild(cursor);
      i++;
      setTimeout(typeNext, 18);
    }
  }
  typeNext();
})();
