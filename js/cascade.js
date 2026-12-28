// The cellular automaton behind the page.
//
// It's one-dimensional: each row is worked out from the row above it, so the
// page is the history of a single line of cells and scrolling down is going
// forward in time. It covers the whole page, behind the boxes of text.

const PHONE = 700; // px. Narrower than this gets smaller cells
const CELL = 9; // px, up to a window 1440px wide. It grows with wider ones
const PHONE_CELL = 6;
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

  // Fit the grid of cells to the page. Returns false when nothing changed.
  measure() {
    const width = this.page.clientWidth;
    const height = this.page.clientHeight;
    if (!width) return false;
    const cell = width < PHONE ? PHONE_CELL : Math.max(CELL, Math.round((width * CELL) / 1440));
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const old = this.grid;
    if (old && old.cell === cell && old.cols === cols && old.rows === rows) return false;
    this.grid = { cell, cols, rows };
    if (this.opening) {
      this.flips = this.openingFlip();
    } else if (old && old.cols !== cols) {
      this.flips = this.flips.map(([y, x, colors]) => [y, Math.floor((x * cols) / old.cols), colors]);
    }
    this.sheet.width = cols;
    this.sheet.height = rows;
    this.sheet.style.width = cols * cell + "px";
    this.sheet.style.height = rows * cell + "px";
    return true;
  }

  // Run the rule from the top of the page to the bottom, starting from one cell
  // in the middle.
  grow(flips) {
    const { cols, rows } = this.grid;
    const cells = new Uint8Array(cols * rows);
    cells[cols >> 1] = 1;
    return this.run(cells, flips, 1, rows);
  }

  // Work out some of the rows, each from the one above it. The page wraps at
  // the sides.
  run(cells, flips, from, to) {
    const { cols } = this.grid;
    const flipped = new Map();
    flips.forEach(([y, x]) => flipped.set(y, [...(flipped.get(y) || []), x]));
    for (let y = from; y < to; y++) {
      const here = y * cols;
      const above = here - cols;
      for (let x = 0; x < cols; x++) {
        const left = cells[above + (x > 0 ? x - 1 : cols - 1)];
        const right = cells[above + (x < cols - 1 ? x + 1 : 0)];
        cells[here + x] = (this.rule >> (left * 4 + cells[above + x] * 2 + right)) & 1;
      }
      for (const x of flipped.get(y) || []) cells[here + x] ^= 1;
    }
    return cells;
  }

  // The flip the page opens with: a cell inside the triangle, near its top.
  openingFlip() {
    const { cell, cols } = this.grid;
    const y = Math.round(OPENING_Y / cell);
    return [[y, (cols >> 1) + Math.round((this.luck * 1.6 - 0.8) * y), this.first]];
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

  // The cell under a mouse event as [row, column], or null if there isn't one.
  at(event) {
    const { cell, cols, rows } = this.grid;
    const origin = this.page.getBoundingClientRect();
    const x = Math.floor((event.clientX - origin.left) / cell);
    const y = Math.floor((event.clientY - origin.top) / cell);
    if (x < 0 || y < 1 || x >= cols || y >= rows) return null;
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

  // Flip a random cell near the top of the window.
  flipSomewhere() {
    const { cell, cols, rows } = this.grid;
    const top = Math.max(1, Math.floor(-this.page.getBoundingClientRect().top / cell) + 5);
    const span = Math.floor((innerHeight / cell) * 0.4);
    const y = Math.min(rows - 1, top + Math.floor(Math.random() * span));
    this.flip([y, Math.floor(Math.random() * cols)]);
  }

  undo() {
    if (!this.flips.length) return;
    this.opening = false;
    this.print(this.flips.pop()[0]);
  }
}
