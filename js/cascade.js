// The cellular automaton behind the page.
//
// It's one-dimensional: each row is worked out from the row above it, so the
// page is the history of a single line of cells and scrolling down is going
// forward in time. It covers the whole page, behind the boxes of text.

const PHONE = 700; // px. Narrower than this gets smaller cells
const CELL = 9; // px, up to a window 1440px wide. It grows with wider ones
const PHONE_CELL = 6;
const SPEED = 300; // px a second at the start of the first print. It picks up from there
const SWEEP = 4000; // px a second when the rule changes

class Cascade {
  constructor(page, sheet) {
    this.page = page;
    this.sheet = sheet;
    this.rule = 30;
    this.quiet = matchMedia("(prefers-reduced-motion: reduce)");
    this.frame = 0;
    // --ink, "#rrggbb", as the 32-bit number a canvas stores it as
    const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink");
    const n = parseInt(ink.trim().slice(1), 16);
    this.ink = ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0;
  }

  // Fit the grid of cells to the page. Returns false when nothing changed.
  measure() {
    const width = this.page.clientWidth;
    const height = this.page.clientHeight;
    if (!width) return false;
    const cell = width < PHONE ? PHONE_CELL : Math.max(CELL, Math.round((width * CELL) / 1440));
    // An odd number across puts the first cell in the exact middle. Several rules
    // die out when that number is a power of two or just under one, so skip those.
    let cols = Math.ceil(width / cell) | 1;
    for (const power of [64, 128]) if (cols < power && cols > power - 4) cols = power + 1;
    const rows = Math.ceil(height / cell);
    const old = this.grid;
    if (old && old.cell === cell && old.cols === cols && old.rows === rows) return false;
    this.grid = { cell, cols, rows };
    this.sheet.width = cols;
    this.sheet.height = rows;
    this.sheet.style.left = (width - cols * cell) / 2 + "px";
    this.sheet.style.width = cols * cell + "px";
    this.sheet.style.height = rows * cell + "px";
    return true;
  }

  // Run the rule from the top of the page to the bottom, starting from one cell
  // in the middle. The page wraps at the sides.
  grow() {
    const { cols, rows } = this.grid;
    const cells = new Uint8Array(cols * rows);
    cells[cols >> 1] = 1;
    for (let y = 1; y < rows; y++) {
      const here = y * cols;
      const above = here - cols;
      for (let x = 0; x < cols; x++) {
        const left = cells[above + (x > 0 ? x - 1 : cols - 1)];
        const right = cells[above + (x < cols - 1 ? x + 1 : 0)];
        cells[here + x] = (this.rule >> (left * 4 + cells[above + x] * 2 + right)) & 1;
      }
    }
    // Some rules turn an empty page black (000 and 111 both turn a cell on). Show
    // their first row the other way round, or it's a white line across the top.
    if ((this.rule & 0b10000001) === 0b10000001) {
      for (let x = 0; x < cols; x++) cells[x] ^= 1;
    }
    this.pixels = Uint32Array.from(cells, (on) => (on ? this.ink : 0));
  }

  draw(from, to) {
    if (to <= from) return;
    const { cols } = this.grid;
    const pixels = this.pixels.subarray(from * cols, to * cols);
    const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength);
    this.sheet.getContext("2d").putImageData(new ImageData(bytes, cols, to - from), 0, from);
  }

  // Print the page from the top down, over whatever was there. It starts slowly
  // so you can watch it work, and catches up if the reader scrolls past it.
  print(speed) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.grow();
    if (this.quiet.matches || document.hidden) {
      this.draw(0, this.grid.rows);
      return;
    }
    this.printed = 0;
    let start = performance.now();
    let base = 0;
    const next = (now) => {
      const { cell, rows } = this.grid;
      const top = Math.min(rows, Math.floor(-this.page.getBoundingClientRect().top / cell));
      if (top > this.printed) {
        base = top;
        start = now;
      }
      const t = Math.max(0, now - start) / 1000;
      const front = Math.floor(base + (speed * t + (speed / 3) * t * t) / cell);
      const done = Math.min(rows, Math.max(this.printed, front));
      this.draw(this.printed, done);
      this.printed = done;
      this.frame = done < rows ? requestAnimationFrame(next) : 0;
    };
    this.frame = requestAnimationFrame(next);
  }

  // The layout moved (a resize, or the font arriving). Redraw what's already
  // printed, and let a print that's still running carry on.
  refresh() {
    if (!this.measure()) return;
    this.grow();
    this.draw(0, this.frame ? Math.min(this.printed, this.grid.rows) : this.grid.rows);
  }
}
