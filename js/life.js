// Conway's Game of Life, and the small world that sits above each project.

class Life {
  // wrap: things that leave one side come back on the other
  constructor(width, height, wrap = false) {
    this.width = width;
    this.height = height;
    this.wrap = wrap;
    this.cells = new Uint8Array(width * height);
    this.generation = 0;
  }

  put(pattern, x, y) {
    pattern.split("/").forEach((row, dy) => {
      [...row].forEach((cell, dx) => {
        if (cell !== "*") return;
        const cx = this.wrap ? (x + dx) % this.width : x + dx;
        if (this.has(cx, y + dy)) this.cells[(y + dy) * this.width + cx] = 1;
      });
    });
    return this;
  }

  has(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  alive(x, y) {
    return this.has(x, y) && this.cells[y * this.width + x] === 1;
  }

  step() {
    const { width: w, height: h, cells, wrap } = this;
    const next = new Uint8Array(w * h);
    const edge = wrap ? 0 : 1;
    for (let y = edge; y < h - edge; y++) {
      const up = ((y + h - 1) % h) * w;
      const here = y * w;
      const down = ((y + 1) % h) * w;
      for (let x = edge; x < w - edge; x++) {
        const l = (x + w - 1) % w;
        const r = (x + 1) % w;
        const n =
          cells[up + l] + cells[up + x] + cells[up + r] +
          cells[here + l] + cells[here + r] +
          cells[down + l] + cells[down + x] + cells[down + r];
        next[here + x] = n === 3 || (n === 2 && cells[here + x]) ? 1 : 0;
      }
    }
    this.cells = next;
    this.generation++;
    return this;
  }

  run(steps) {
    for (let i = 0; i < steps; i++) this.step();
    return this;
  }
}

const PATTERNS = {
  eater: "**../*.*./..*./..**",
  glider: ".*./..*/***",
  rPentomino: ".**/**./.*.",
  queenBee:
    ".........*............/.......*.*............/......*.*............./**...*..*...........**/**....*.*...........**/.......*.*............/.........*............",
  diehard: "......*./**....../.*...***",
  acorn: ".*...../...*.../**..***",
  smallFish: ".*..*/*..../*...*/****.",
  mediumFish: "...*../.*...*/*...../*....*/*****.",
  bigFish: "...**../.*....*/*....../*.....*/******.",
  block: "**/**",
  beehive: ".**./*..*/.**.",
  loaf: ".**./*..*/.*.*/..*.",
  boat: "**./*.*/.*.",
  tub: ".*./*.*/.*.",
  pond: ".**./*..*/*..*/.**.",
};

const EATERS = [0, 26, 52];
const half = (n) => n >> 1;

// One entry per data-life name in index.html.
//   start(width, first)  builds the worlds. first is true on page load, when
//                        they are run ahead so there's already something there
//   view(w, h, i)        which cell of world i sits in the top left corner
//   after(worlds)        optional, runs after every step
//   restart              optional, start again after this many generations
//   split                optional, columns given to the first of two worlds
const SCENES = {
  // gliders keep coming, and the eaters absorb every one
  aira: {
    start() {
      const life = new Life(150, 90);
      EATERS.forEach((x, i) => {
        life.put(PATTERNS.eater, 50 + x, 50);
        for (let k = 0; k < 4; k++) {
          life.put(PATTERNS.glider, 43 + x - k * 9 - i * 2, 43 - k * 9 - i * 2);
        }
      });
      return [life.run(3)];
    },
    view: (w, h) => [30, 55 - h],
    after([life]) {
      if (life.generation % 36 !== 3) return;
      EATERS.forEach((x, i) => life.put(PATTERNS.glider, 7 + x - i * 2, 7 - i * 2));
    },
  },

  niche: {
    start: (w, first) => [
      new Life(180, 130).put(PATTERNS.rPentomino, 89, 64).run(first ? 70 : 12),
    ],
    view: (w, h) => [80 - half(w), 65 - half(h)],
    restart: 112,
  },

  gartic: {
    start: () => [new Life(60, 30).put(PATTERNS.queenBee, 10, 10).run(4)],
    view: (w, h) => [10, 13 - half(h)],
  },

  stacks: {
    start: () => [
      new Life(70, 20)
        .put(PATTERNS.block, 5, 5)
        .put(PATTERNS.beehive, 12, 5)
        .put(PATTERNS.loaf, 21, 5)
        .put(PATTERNS.boat, 30, 5)
        .put(PATTERNS.tub, 38, 5)
        .put(PATTERNS.pond, 46, 5),
    ],
    view: (w, h) => [5, 7 - half(h)],
  },

  // seven cells each: diehard dies out, acorn takes off
  title: {
    start: (w, first) => [
      new Life(120, 100).put(PATTERNS.diehard, 56, 48).run(first ? 44 : 10),
      new Life(180, 130).put(PATTERNS.acorn, 87, 64).run(first ? 44 : 10),
    ],
    view: (w, h, i) => (i === 0 ? [49, 55 - half(h)] : [77 - half(w), 66 - half(h)]),
    split: 19,
    restart: 136,
  },

  fish: {
    start(w) {
      const life = new Life(Math.max(w, 40), 14, true);
      const schools = w >= 70 ? 2 : 1;
      for (let i = 0; i < schools; i++) {
        const x = i * half(w);
        life
          .put(PATTERNS.smallFish, 2 + x, 4)
          .put(PATTERNS.mediumFish, 13 + x, 4)
          .put(PATTERNS.bigFish, 25 + x, 4);
      }
      return [life];
    },
    view: (w, h) => [0, 6 - half(h)],
  },
};

class Scene {
  constructor(canvas, ink) {
    this.canvas = canvas;
    this.ink = ink;
    this.scene = SCENES[canvas.dataset.life];
    this.visible = false;
  }

  // cell: size of one cell in px, the same size the page behind is using
  fit(cell) {
    const box = this.canvas.parentNode;
    const w = Math.floor(box.clientWidth / cell);
    const h = Math.floor(box.clientHeight / cell);
    if (!w || !h) return;
    if (!this.worlds || cell !== this.cell || w !== this.canvas.width) {
      this.worlds = this.scene.start(w, true);
    }
    this.cell = cell;
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = w * cell + "px";
    this.canvas.style.height = h * cell + "px";
    this.draw();
  }

  step() {
    if (!this.worlds) return;
    const { restart, after, start } = this.scene;
    this.worlds.forEach((life) => life.step());
    if (after) after(this.worlds);
    if (restart && this.worlds[0].generation > restart) {
      this.worlds = start(this.canvas.width, false);
    }
    this.draw();
  }

  draw() {
    const { width: w, height: h } = this.canvas;
    const context = this.canvas.getContext("2d");
    const image = context.createImageData(w, h);
    const pixels = new Uint32Array(image.data.buffer);
    const split = this.scene.split || w;
    this.worlds.forEach((life, i) => {
      const from = i === 0 ? 0 : split + 2;
      const to = i === 0 ? Math.min(split, w) : w;
      const [left, top] = this.scene.view(to - from, h, i);
      for (let y = 0; y < h; y++) {
        for (let x = from; x < to; x++) {
          if (life.alive(left + x - from, top + y)) pixels[y * w + x] = this.ink;
        }
      }
    });
    context.putImageData(image, 0, 0);
  }
}
