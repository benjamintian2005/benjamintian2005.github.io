// The cellular automaton behind the page.
//
// It's one-dimensional: each row is worked out from the row above it, so the
// page is the history of a single line of cells and scrolling down is going
// forward in time. Cells under text are held off, which is why the pattern
// flows around the words and closes up again underneath them.

const PHONE = 700; // px. Narrower than this gets smaller cells and a seed on the right
const CLEAR_X = 13; // px kept clear on either side of text
const CLEAR_Y = 9; // px kept clear above and below it
const CHANNEL = 7; // columns at the right edge that text can never block

class Cascade {
  constructor(page, sheet) {
    this.page = page;
    this.sheet = sheet;
    this.rule = 30;
    this.flips = []; // [row, column] of every flipped cell
    this.opening = true; // still showing the flip the page opened with
    this.quiet = matchMedia("(prefers-reduced-motion: reduce)");
    this.frame = 0;
    const style = getComputedStyle(document.documentElement);
    this.ink = Cascade.pixel(style.getPropertyValue("--ink"));
    this.yellow = Cascade.pixel(style.getPropertyValue("--flip"));
  }

  // "#rrggbb" as the 32-bit number a canvas stores it as
  static pixel(hex) {
    const n = parseInt(hex.trim().slice(1), 16);
    return ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0;
  }

  // Read where the words sit and mark the cells under them as held.
  // Returns false when nothing moved.
  measure() {
    const width = this.page.clientWidth;
    const height = this.page.clientHeight;
    if (!width) return false;
    const phone = width < PHONE;
    const cell = phone ? 4 : Math.max(6, Math.round(width / 240));
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const held = new Uint8Array(cols * rows);
    const origin = this.page.getBoundingClientRect();
    const range = document.createRange();

    this.page.querySelectorAll("[data-hold]").forEach((el) => {
      let rects = [el.getBoundingClientRect()];
      if (el.dataset.hold !== "box") {
        range.selectNodeContents(el);
        rects = range.getClientRects();
      }
      for (const r of rects) {
        if (!r.width) continue;
        let left = Math.max(0, Math.floor((r.left - origin.left - CLEAR_X) / cell));
        let right = Math.min(cols, Math.ceil((r.right - origin.left + CLEAR_X) / cell));
        const top = Math.max(0, Math.floor((r.top - origin.top - CLEAR_Y) / cell));
        const bottom = Math.min(rows, Math.ceil((r.bottom - origin.top + CLEAR_Y) / cell));
        if (left < 4) left = 0; // no slivers down the left edge
        // a row that's blocked all the way across would end the pattern there,
        // so only the footer is allowed to do it
        if (!("end" in el.dataset)) right = Math.min(right, cols - CHANNEL);
        for (let y = top; y < bottom; y++) held.fill(1, y * cols + left, y * cols + right);
      }
    });

    const old = this.grid;
    if (old && old.cols === cols && old.rows === rows && held.every((v, i) => v === old.held[i])) {
      return false;
    }
    this.grid = { cell, cols, rows, held, phone };
    if (this.opening) {
      this.flips = this.openingFlip();
    } else if (old && old.cols !== cols) {
      this.flips = this.flips.map(([y, x]) => [y, Math.floor((x * cols) / old.cols)]);
    }
    if (this.sheet.width !== cols || this.sheet.height !== rows) {
      this.sheet.width = cols;
      this.sheet.height = rows;
      this.sheet.style.width = cols * cell + "px";
      this.sheet.style.height = rows * cell + "px";
    }
    return true;
  }

  // Run the rule from the top of the page to the bottom.
  grow(flips) {
    const { cols, rows, held, phone } = this.grid;
    const cells = new Uint8Array(cols * rows);
    const flipped = new Map();
    flips.forEach(([y, x]) => flipped.set(y, [...(flipped.get(y) || []), x]));
    cells[Math.floor(cols * (phone ? 0.97 : 0.5))] = 1;
    for (let y = 0; y < rows; y++) {
      const here = y * cols;
      const above = here - cols;
      let alive = 0;
      let smothered = 0;
      for (let x = 0; y > 0 && x < cols; x++) {
        const left = cells[above + (x > 0 ? x - 1 : cols - 1)];
        const right = cells[above + (x < cols - 1 ? x + 1 : 0)];
        if (!((this.rule >> (left * 4 + cells[above + x] * 2 + right)) & 1)) continue;
        if (held[here + x]) smothered = 1;
        else cells[here + x] = alive = 1;
      }
      // On a phone a block can land on every live cell at once, which would
      // leave the rest of the page blank. Start again from one cell beside it.
      if (smothered && !alive && !held[here + cols - 4]) cells[here + cols - 4] = 1;
      for (const x of flipped.get(y) || []) {
        if (x < cols && !held[here + x]) cells[here + x] ^= 1;
      }
    }
    return cells;
  }

  // The flip the page opens with. A change can run into text and die, and where
  // that happens depends on the size of the window, so try the cells along one
  // row. The best one gets most of the way down the page and stays a thread of
  // yellow (about 6% of the cells) instead of a flood.
  openingFlip() {
    const { cols, held, phone } = this.grid;
    const plain = this.grow([]);
    const y = 30;
    // the good ones are near the middle, or on phones to the right of the name
    const [from, to] = phone ? [0.5, 1] : [0.36, 0.72];
    let best = [];
    let top = -Infinity;
    for (let x = Math.floor(cols * from); x < cols * to; x += 2) {
      if (held[y * cols + x]) continue;
      const cells = this.grow([[y, x]]);
      let changed = 0;
      let last = 0;
      for (let i = y * cols; i < cells.length; i++) {
        if (cells[i] === plain[i]) continue;
        changed++;
        last = i;
      }
      const reach = Math.min(0.8, last / cells.length);
      const score = reach - 3 * Math.abs(changed / cells.length - 0.06);
      if (score > top) {
        top = score;
        best = [[y, x]];
      }
    }
    return best;
  }

  // Yellow is every cell that differs from the run where nothing was flipped.
  render() {
    const plain = this.grow([]);
    this.cells = this.flips.length ? this.grow(this.flips) : plain;
    this.pixels = new Uint32Array(plain.length);
    for (let i = 0; i < plain.length; i++) {
      if (this.cells[i] !== plain[i]) this.pixels[i] = this.yellow;
      else if (plain[i]) this.pixels[i] = this.ink;
    }
  }

  draw(from, to) {
    if (to <= from) return;
    const { cols } = this.grid;
    const bytes = new Uint8ClampedArray(this.pixels.buffer, from * cols * 4, (to - from) * cols * 4);
    this.sheet.getContext("2d").putImageData(new ImageData(bytes, cols, to - from), 0, from);
  }

  // Print the rows in order from this one down, picking up speed.
  print(from) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.render();
    if (this.quiet.matches || document.hidden) {
      this.draw(0, this.grid.rows);
      return;
    }
    this.draw(0, from);
    this.printed = from;
    const start = performance.now();
    const next = (now) => {
      const t = Math.max(0, now - start) / 1000;
      const to = Math.min(this.grid.rows, Math.floor(from + 130 * t + 520 * t * t));
      this.draw(this.printed, to);
      this.printed = Math.max(this.printed, to);
      this.frame = this.printed < this.grid.rows ? requestAnimationFrame(next) : 0;
    };
    this.frame = requestAnimationFrame(next);
  }

  // The layout moved (a resize, or the font arriving). Redraw what's already
  // printed, and let a print that's still running carry on.
  refresh() {
    if (!this.measure()) return false;
    this.render();
    this.draw(0, this.frame ? Math.min(this.printed, this.grid.rows) : this.grid.rows);
    return true;
  }

  // The cell under a mouse event as [row, column], or null if it's held.
  at(event) {
    const { cell, cols, rows, held } = this.grid;
    const origin = this.page.getBoundingClientRect();
    const x = Math.floor((event.clientX - origin.left) / cell);
    const y = Math.floor((event.clientY - origin.top) / cell);
    if (x < 0 || y < 1 || x >= cols || y >= rows || held[y * cols + x]) return null;
    return [y, x];
  }

  flip(at) {
    this.opening = false;
    this.flips.push(at);
    this.print(at[0]);
  }

  // Text can stop a change dead, so try a few cells near the top of the window
  // and flip the one that spreads furthest.
  flipSomewhere() {
    const { cell, cols, rows, held } = this.grid;
    const scrolled = -this.page.getBoundingClientRect().top;
    const top = Math.max(20, Math.floor(scrolled / cell) + 10);
    const span = Math.max(20, Math.floor((innerHeight / cell) * 0.4));
    let best = null;
    let most = -1;
    for (let i = 0, tried = 0; i < 400 && tried < 8; i++) {
      const y = Math.min(rows - 1, top + Math.floor(Math.random() * span));
      const x = Math.floor(Math.random() * cols);
      if (held[y * cols + x] || !this.pixels[y * cols + x]) continue;
      tried++;
      const changed = this.grow([...this.flips, [y, x]]);
      const spread = changed.reduce((n, v, k) => n + (v !== this.cells[k] ? 1 : 0), 0);
      if (spread > most) {
        most = spread;
        best = [y, x];
      }
    }
    if (best) this.flip(best);
  }

  undo() {
    if (!this.flips.length) return;
    this.opening = false;
    this.print(this.flips.pop()[0]);
  }
}
