// The cellular automaton behind the page.
//
// It's one-dimensional: each row is worked out from the row above it, so the
// page is the history of a single line of cells and scrolling down is going
// forward in time. Cells under text are held off, which is why the pattern
// flows around the words and closes up again underneath them.

const PHONE = 700; // px. Narrower than this gets smaller cells and a seed on the right
const CELL = 9; // px, up to a window 1440px wide. It grows with wider ones
const PHONE_CELL = 6;
const CLEAR_X = 13; // px kept clear on either side of text
const CLEAR_Y = 9; // px kept clear above and below it
const CHANNEL = 5; // columns at the right edge that text can never block
const SPEED = 300; // px a second at the start of a print. It picks up from there
const STRETCH = 700; // px a click runs down the page for each color it goes through
const SPRAY = 7; // rows of random color at the front of a print
const GHOST = 14; // rows of the preview under the mouse
const OPENING_Y = 180; // px down the page to the flip it opens with

class Cascade {
  constructor(page, sheet) {
    this.page = page;
    this.sheet = sheet;
    this.rule = 30;
    this.flips = []; // [row, column, colors] of every flipped cell
    this.opening = true; // still showing the flip the page opened with
    this.luck = Math.random(); // picks the opening flip, new on every visit
    this.quiet = matchMedia("(prefers-reduced-motion: reduce)");
    this.frame = 0;
    const style = getComputedStyle(document.documentElement);
    this.ink = Cascade.pixel(style.getPropertyValue("--ink"));
    this.inks = style.getPropertyValue("--inks").trim().split(/\s+/).map(Cascade.pixel);
    this.first = this.mix(); // the opening flip's colors
    this.next = this.mix(); // the next click's
  }

  // "#rrggbb" as the 32-bit number a canvas stores it as
  static pixel(hex) {
    const n = parseInt(hex.trim().slice(1), 16);
    return ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0;
  }

  // A number from 0 to 1 that looks random but is always the same for the same
  // cell, so colors stay put when the page is redrawn.
  static noise(x, y, seed) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // The colors one click goes through on its way down. Each is random, but at
  // least a fifth of the way round the color wheel from the one before it, and
  // the first is that far from the start of the last click.
  mix() {
    const count = this.inks.length;
    const inks = [];
    let last = this.last;
    while (inks.length < 12) {
      const pick = Math.floor(Math.random() * count);
      const gap = Math.abs(pick - last);
      if (Math.min(gap, count - gap) < count / 5) continue;
      inks.push(this.inks[pick]);
      if (inks.length === 1) this.last = pick;
      last = pick;
    }
    return { inks, seed: Math.floor(Math.random() * 1e9) };
  }

  // One color dissolves into the next, cell by cell. down is px below the flip.
  color({ inks, seed }, x, y, down) {
    const step = Math.floor(down / STRETCH);
    const mixed = Math.max(0, (down / STRETCH - step - 0.35) / 0.65);
    return inks[(Cascade.noise(x, y, seed) < mixed ? step + 1 : step) % inks.length];
  }

  // Read where the words sit and mark the cells under them as held.
  // Returns false when nothing moved.
  measure() {
    const width = this.page.clientWidth;
    const height = this.page.clientHeight;
    if (!width) return false;
    const phone = width < PHONE;
    const cell = phone ? PHONE_CELL : Math.max(CELL, Math.round((width * CELL) / 1440));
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
      this.flips = this.flips.map(([y, x, colors]) => [y, Math.floor((x * cols) / old.cols), colors]);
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
      if (smothered && !alive && !held[here + cols - 3]) cells[here + cols - 3] = 1;
      for (const x of flipped.get(y) || []) {
        if (x < cols && !held[here + x]) cells[here + x] ^= 1;
      }
    }
    return cells;
  }

  // The flip the page opens with. A change can run into text and die, and where
  // that happens depends on the size of the window, so try the cells along one
  // row. The best ones get most of the way down the page and stay a thread of
  // color (about 6% of the cells) instead of a flood. Luck picks one of those.
  openingFlip() {
    const { cell, cols, held, phone } = this.grid;
    const plain = this.grow([]);
    const y = Math.round(OPENING_Y / cell);
    // the good ones are near the middle, or on phones to the right of the name
    const [from, to] = phone ? [0.5, 1] : [0.36, 0.72];
    const found = [];
    for (let x = Math.floor(cols * from); x < cols * to; x++) {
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
      found.push([score, x]);
    }
    found.sort((a, b) => b[0] - a[0]);
    const good = found.filter(([score]) => score > found[0][0] - 0.06);
    return good.length ? [[y, good[Math.floor(this.luck * good.length)][1], this.first]] : [];
  }

  // Run it again for every flip, one more each time. Whatever a flip changed
  // from the run before it gets that flip's colors, over any already there.
  render() {
    let before = this.grow([]);
    this.pixels = new Uint32Array(before.length);
    const { cell, cols } = this.grid;
    this.flips.forEach(([top, , colors], n) => {
      const after = this.grow(this.flips.slice(0, n + 1));
      for (let i = top * cols; i < after.length; i++) {
        if (after[i] === before[i]) continue;
        const y = Math.floor(i / cols);
        this.pixels[i] = this.color(colors, i % cols, y, (y - top) * cell);
      }
      before = after;
    });
    this.cells = before;
    for (let i = 0; i < before.length; i++) {
      if (before[i] && !this.pixels[i]) this.pixels[i] = this.ink;
    }
  }

  draw(from, to, pixels = this.pixels.subarray(from * this.grid.cols, to * this.grid.cols)) {
    if (to <= from) return;
    const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);
    const image = new ImageData(bytes, this.grid.cols, to - from);
    this.sheet.getContext("2d").putImageData(image, 0, from);
  }

  // The front of a print: every cell about to change shows up in a random color
  // first. old is what the page looked like before.
  spray(from, to, old) {
    const { cols } = this.grid;
    const pixels = this.pixels.slice(from * cols, to * cols);
    for (let i = 0; i < pixels.length; i++) {
      const at = from * cols + i;
      if (!pixels[i] || pixels[i] === old[at]) continue;
      pixels[i] = this.inks[Math.floor(Cascade.noise(i % cols, at, 1) * this.inks.length)];
    }
    this.draw(from, to, pixels);
  }

  // Print the rows in order from this one down, slowly at first so you can
  // watch it work. If the reader scrolls past the printing, it catches up.
  print(from) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const old = this.pixels || [];
    this.render();
    if (this.quiet.matches || document.hidden) {
      this.draw(0, this.grid.rows);
      return;
    }
    this.draw(0, from);
    this.printed = from;
    let start = performance.now();
    let base = from;
    let front = from;
    const next = (now) => {
      const { cell, rows } = this.grid;
      const top = Math.min(rows, Math.floor(-this.page.getBoundingClientRect().top / cell));
      if (top > front) {
        base = top;
        start = now;
      }
      const t = Math.max(0, now - start) / 1000;
      front = Math.max(front, Math.floor(base + (SPEED * t + (SPEED / 3) * t * t) / cell));
      const done = Math.min(rows, Math.max(this.printed, front - SPRAY));
      this.draw(this.printed, done);
      this.spray(done, Math.min(rows, front), old);
      this.printed = done;
      this.frame = done < rows ? requestAnimationFrame(next) : 0;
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

  // The first few rows a flip here would change, fading out, in the color the
  // next click will be. Drawn on its own small canvas that follows the mouse.
  preview([top, middle], canvas) {
    const { cols, rows, held } = this.grid;
    const width = 2 * GHOST + 1;
    const left = middle - GHOST;
    const column = (x) => (left + x + cols) % cols;
    const pixels = new Uint32Array(width * GHOST);
    let row = Array.from({ length: width + 2 }, (_, x) => this.cells[top * cols + column(x - 1)]);
    row[GHOST + 1] ^= 1;
    for (let d = 0; d < GHOST && top + d < rows; d++) {
      const y = top + d;
      for (let x = 0; x < width; x++) {
        if (row[x + 1] === this.cells[y * cols + column(x)]) continue;
        if (Cascade.noise(x, d, this.next.seed) > d / GHOST) pixels[d * width + x] = this.next.inks[0];
      }
      if (y + 1 >= rows) break;
      const below = (y + 1) * cols;
      const flipped = new Set(this.flips.filter((f) => f[0] === y + 1).map((f) => f[1]));
      row = row.map((_, x) => {
        const c = column(x - 1);
        if (x === 0 || x === width + 1) return this.cells[below + c];
        if (held[below + c]) return 0;
        return ((this.rule >> (row[x - 1] * 4 + row[x] * 2 + row[x + 1])) & 1) ^ (flipped.has(c) ? 1 : 0);
      });
    }
    canvas.width = width;
    canvas.height = GHOST;
    const image = new ImageData(new Uint8ClampedArray(pixels.buffer), width, GHOST);
    canvas.getContext("2d").putImageData(image, 0, 0);
    return left;
  }

  flip(at) {
    this.opening = false;
    this.flips.push([...at, this.next]);
    this.next = this.mix();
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
