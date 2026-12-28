// Connects the page to the automaton (js/cascade.js) and the small Game of
// Life worlds above the projects (js/life.js).
(function () {
  const page = document.querySelector(".page");
  const pointer = page.querySelector(".pointer");
  const cascade = new Cascade(page, page.querySelector(".sheet"));
  const scenes = [...page.querySelectorAll("[data-life]")].map(
    (canvas) => new Scene(canvas, cascade.ink)
  );

  function fit() {
    const { cell } = cascade.grid;
    pointer.style.width = pointer.style.height = cell + "px";
    scenes.forEach((scene) => scene.fit(cell));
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
    if (at) cascade.flip(at);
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

  // Game of Life motion
  const motion = page.querySelector(".motion");
  let running;
  function setRunning(on) {
    running = on;
    motion.textContent = on ? "Pause motion" : "Start motion";
  }
  motion.addEventListener("click", () => setRunning(!running));
  cascade.quiet.addEventListener("change", () => setRunning(!cascade.quiet.matches));
  setRunning(!cascade.quiet.matches);

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      scenes.find((scene) => scene.canvas === entry.target).visible = entry.isIntersecting;
    });
  });
  scenes.forEach((scene) => seen.observe(scene.canvas));
  setInterval(() => {
    if (running) scenes.filter((scene) => scene.visible).forEach((scene) => scene.step());
  }, 125);

  cascade.measure();
  fit();
  cascade.print(0);
  new ResizeObserver(refresh).observe(page);
  document.fonts.addEventListener("loadingdone", refresh);
})();
