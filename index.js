// Connects the slider and switches to the automaton in js/cascade.js.
(function () {
  // Where the slider stops. There are 256 rules, but a lot of them come out
  // blank or as plain stripes. The switches at the end of the page reach them all.
  const RULES = [22, 30, 45, 57, 60, 62, 73, 90, 105, 110, 122, 126, 129, 135, 137, 150, 165, 182, 195];

  const page = document.querySelector(".page");
  const cascade = new Cascade(page, page.querySelector(".sheet"));
  const slider = page.querySelector(".slider input");
  const switches = page.querySelector(".switches");

  // Make every control agree with the rule. For one the slider doesn't stop at,
  // it sits at the nearest it has.
  function show(rule) {
    const away = RULES.map((r) => Math.abs(r - rule));
    slider.value = away.indexOf(Math.min(...away));
    slider.setAttribute("aria-valuetext", "Rule " + rule);
    page.querySelectorAll(".rule-number").forEach((el) => (el.textContent = rule));
    [...switches.children].forEach((button, i) => {
      button.setAttribute("aria-pressed", String(Boolean((rule >> (7 - i)) & 1)));
    });
  }

  function change(rule) {
    if (rule === cascade.rule) return;
    cascade.rule = rule;
    show(rule);
    cascade.print(SWEEP);
  }

  slider.max = RULES.length - 1;
  slider.addEventListener("input", () => change(RULES[slider.value]));

  // the eight switches, from 111 down to 000 like the rule's binary number
  for (let n = 7; n >= 0; n--) {
    const above = [n & 4, n & 2, n & 1];
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute(
      "aria-label",
      "Turn on when the three above are " + above.map((v) => (v ? "on" : "off")).join(", ")
    );
    [...above, 0].forEach((v) => {
      const square = document.createElement("i");
      if (v) square.className = "on";
      button.append(square);
    });
    button.addEventListener("click", () => change(cascade.rule ^ (1 << n)));
    switches.append(button);
  }

  show(cascade.rule);
  cascade.measure();
  cascade.print(SPEED);
  const refresh = () => cascade.refresh();
  new ResizeObserver(refresh).observe(page);
  document.fonts.addEventListener("loadingdone", refresh);
})();
