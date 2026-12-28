// Connects the page to the automaton in js/cascade.js.
(function () {
  const page = document.querySelector(".page");
  const pointer = page.querySelector(".pointer");
  const cascade = new Cascade(page, page.querySelector(".sheet"));

  // the square under the mouse is one cell, in the color the next click will be
  function fit() {
    pointer.style.width = pointer.style.height = cascade.grid.cell + "px";
    pointer.style.background = cascade.colors[cascade.next];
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
  page.querySelector(".flip").addEventListener("click", () => {
    cascade.flipSomewhere();
    fit();
  });
  page.querySelector(".undo").addEventListener("click", () => cascade.undo());
  page.addEventListener("click", (event) => {
    if (event.target.closest("a, button") || String(getSelection())) return;
    const at = cascade.at(event);
    if (!at) return;
    cascade.flip(at);
    fit();
  });
  page.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const at = event.target.closest("a, button") ? null : cascade.at(event);
    pointer.style.visibility = at ? "visible" : "hidden";
    if (!at) return;
    const { cell } = cascade.grid;
    pointer.style.transform = `translate(${at[1] * cell}px, ${at[0] * cell}px)`;
  });
  page.addEventListener("pointerleave", () => {
    pointer.style.visibility = "hidden";
  });

  cascade.measure();
  fit();
  cascade.print(0);
  new ResizeObserver(refresh).observe(page);
  document.fonts.addEventListener("loadingdone", refresh);
})();
