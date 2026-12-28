// Connects the page to the automaton in js/cascade.js.
(function () {
  const page = document.querySelector(".page");
  const pointer = page.querySelector(".pointer");
  const ghost = page.querySelector(".ghost");
  const cascade = new Cascade(page, page.querySelector(".sheet"));

  // Under the mouse: a square the size of one cell, and a preview of what
  // flipping that cell would start.
  let under = "";
  function hover(at) {
    if (String(at) === under) return;
    under = String(at);
    pointer.style.visibility = ghost.style.visibility = at ? "visible" : "hidden";
    if (!at) return;
    const { cell } = cascade.grid;
    const left = cascade.preview(at, ghost);
    ghost.style.width = ghost.width * cell + "px";
    ghost.style.transform = `translate(${left * cell}px, ${at[0] * cell}px)`;
    pointer.style.transform = `translate(${at[1] * cell}px, ${at[0] * cell}px)`;
  }

  function fit() {
    pointer.style.width = pointer.style.height = cascade.grid.cell + "px";
  }

  function refresh() {
    if (cascade.refresh()) fit();
  }

  // rule switches, from 111 down to 000 like the rule's binary number
  const switches = page.querySelector(".switches");
  const ruleNumber = page.querySelector(".rule-number");
  for (let n = 7; n >= 0; n--) {
    const above = [n & 4, n & 2, n & 1];
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute(
      "aria-label",
      "Turn on when the three above are " + above.map((v) => (v ? "on" : "off")).join(", ")
    );
    button.setAttribute("aria-pressed", String(Boolean((cascade.rule >> n) & 1)));
    [...above, 0].forEach((v) => {
      const square = document.createElement("i");
      if (v) square.className = "on";
      button.append(square);
    });
    button.addEventListener("click", () => {
      cascade.rule ^= 1 << n;
      button.setAttribute("aria-pressed", String(Boolean((cascade.rule >> n) & 1)));
      ruleNumber.textContent = cascade.rule;
      refresh(); // the number may have got wider
      cascade.print(0);
    });
    switches.append(button);
  }

  // flipping cells
  page.querySelector(".flip").addEventListener("click", () => cascade.flipSomewhere());
  page.querySelector(".undo").addEventListener("click", () => cascade.undo());
  page.addEventListener("click", (event) => {
    if (event.target.closest("a, button") || String(getSelection())) return;
    const at = cascade.at(event);
    if (!at) return;
    cascade.flip(at);
    // clear the way for the real thing until the mouse reaches another cell
    pointer.style.visibility = ghost.style.visibility = "hidden";
  });
  page.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    hover(event.target.closest("a, button") ? null : cascade.at(event));
  });
  page.addEventListener("pointerleave", () => hover(null));

  cascade.measure();
  fit();
  cascade.print(0);
  new ResizeObserver(refresh).observe(page);
  document.fonts.addEventListener("loadingdone", refresh);
})();
