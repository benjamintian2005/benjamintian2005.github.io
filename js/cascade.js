// The cellular automaton behind the page.
//
// It's one-dimensional: each row is worked out from the row above it, so the
// page is the history of a single line of cells and scrolling down is going
// forward in time. Cells under a block of text are held off, which is why the
// pattern flows around the sections and starts to close up underneath them.

const PHONE = 700; // px. Narrower than this gets smaller cells
const CELL = 9; // px, up to a window 1440px wide. It grows with wider ones
const PHONE_CELL = 6;
const SPEED = 300; // px a second at the start of a print. It picks up from there
const STRETCH = 700; // px a click runs down the page for each color it goes through
const SPRAY = 7; // rows of random color at the front of a print
const GHOST = 14; // rows of the preview under the mouse
const OPENING_Y = 180; // px down the page to the flip it opens with
const OPENING_ROWS = 10; // rows it can land in
const OPENING_TRIES = 20; // cells to try before settling for the best so far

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

  // Read where the sections sit and mark the cells under them as held.
  // Returns false when nothing moved.
  measure() {
    const width = this.page.clientWidth;
    const height = this.page.clientHeight;
    if (!width) return false;
    const cell = width < PHONE ? PHONE_CELL : Math.max(CELL, Math.round((width * CELL) / 1440));
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const held = new Uint8Array(cols * rows);
    const origin = this.page.getBoundingClientRect();

    this.page.querySelectorAll("[data-hold]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const left = Math.max(0, Math.floor((r.left - origin.left) / cell));
      const right = Math.min(cols, Math.ceil((r.right - origin.left) / cell));
      const top = Math.max(0, Math.floor((r.top - origin.top) / cell));
      const bottom = Math.min(rows, Math.ceil((r.bottom - origin.top) / cell));
      for (let y = top; y < bottom; y++) held.fill(1, y * cols + left, y * cols + right);
    });

    const old = this.grid;
    if (old && old.cols === cols && old.rows === rows && held.every((v, i) => v === old.held[i])) {
      return false;
    }
    this.grid = { cell, cols, rows, held };
    this.neighbors();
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

  // For every cell, the columns of its neighbors on the left and right. The
  // page wraps at the sides, and beside a section the neighbor is the next open
  // cell past it. Against a plain wall the pattern would settle into stripes.
  neighbors() {
    const { cols, rows, held } = this.grid;
    const left = new Int16Array(cols * rows);
    const right = new Int16Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      const here = y * cols;
      for (let x = 0; x < cols; x++) {
        let l = (x + cols - 1) % cols;
        let r = (x + 1) % cols;
        if (!held[here + x]) {
          while (held[here + l]) l = (l + cols - 1) % cols;
          while (held[here + r]) r = (r + 1) % cols;
        }
        left[here + x] = l;
        right[here + x] = r;
      }
    }
    Object.assign(this.grid, { left, right });
  }

  // Run the rule from the top of the page to the bottom, starting from one cell
  // in the middle.
  grow(flips) {
    const { cols, rows } = this.grid;
    const cells = new Uint8Array(cols * rows);
    cells[cols >> 1] = 1;
    return this.run(cells, flips, 1, rows);
  }

  // Work out some of the rows, each from the one above it.
  run(cells, flips, from, to) {
    const { cols, held, left, right } = this.grid;
    const flipped = new Map();
    flips.forEach(([y, x]) => flipped.set(y, [...(flipped.get(y) || []), x]));
    for (let y = from; y < to; y++) {
      const here = y * cols;
      const above = here - cols;
      let alive = 0;
      let open = 0;
      for (let x = 0; x < cols; x++) {
        if (held[here + x]) continue;
        open++;
        const l = cells[above + left[above + x]];
        const r = cells[above + right[above + x]];
        cells[here + x] = (this.rule >> (l * 4 + cells[above + x] * 2 + r)) & 1;
        alive |= cells[here + x];
      }
      // Sections can cover every live cell at once, and in a narrow strip they
      // can all switch off together. Either would leave the rest of the page
      // blank, so start again from the open cell nearest the middle, as long as
      // this is a rule that one cell can survive (001, 010 or 100 turns a cell on).
      if (!alive && open && open < cols && this.rule & 0b10110) {
        let x = cols >> 1;
        for (let step = 1; held[here + x]; step++) x += step % 2 ? step : -step;
        cells[here + x] = 1;
      }
      for (const x of flipped.get(y) || []) {
        if (x < cols && !held[here + x]) cells[here + x] ^= 1;
      }
    }
    return cells;
  }

  // The flip the page opens with. Luck picks an open cell from a few rows near
  // the top, beside a section, because the text can wipe out a change that
  // starts above it. Some changes die out early anyway, and which ones depends
  // on the size of the window, so move along until one gets most of the way down.
  openingFlip() {
    const { cell, cols, rows, held } = this.grid;
    const plain = this.grow([]);
    const open = [];
    for (let y = Math.round(OPENING_Y / cell), found = 0; y < rows && found < OPENING_ROWS; y++) {
      const row = held.subarray(y * cols, (y + 1) * cols);
      if (!row.includes(1)) continue;
      found++;
      row.forEach((v, x) => v || open.push([y, x]));
    }
    const start = Math.floor(this.luck * open.length);
    let best = [];
    let furthest = 0;
    for (let n = 0; n < Math.min(open.length, OPENING_TRIES) && furthest < 0.7; n++) {
      const [y, x] = open[(start + n) % open.length];
      const cells = this.grow([[y, x]]);
      let last = cells.length - 1;
      while (last > 0 && cells[last] === plain[last]) last--;
      if (last / cells.length <= furthest) continue;
      furthest = last / cells.length;
      best = [[y, x, this.first]];
    }
    return best;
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
  preview([top, x], canvas) {
    const { cols, rows } = this.grid;
    const end = Math.min(rows, top + GHOST);
    const after = this.run(this.cells.slice(), [...this.flips, [top, x]], top, end);
    const pixels = new Uint32Array(cols * GHOST);
    for (let i = top * cols; i < end * cols; i++) {
      if (after[i] === this.cells[i]) continue;
      const down = Math.floor(i / cols) - top;
      if (Cascade.noise(i % cols, down, this.next.seed) > down / GHOST) {
        pixels[i - top * cols] = this.next.inks[0];
      }
    }
    canvas.width = cols;
    canvas.height = GHOST;
    const image = new ImageData(new Uint8ClampedArray(pixels.buffer), cols, GHOST);
    canvas.getContext("2d").putImageData(image, 0, 0);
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
