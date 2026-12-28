# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

A single page of experience and projects, scattered through one cellular automaton that runs from the top of the page to the bottom.

## How the pattern works

Each row of cells is worked out from the row above it, starting from a single cell (Rule 30 by default). Cells under text are held off, so the pattern flows around the words and closes up again underneath. Clicking flips one cell. The page runs the pattern again with that flip, and paints every cell that came out different. Each click gets its own random colors and dissolves from one to the next on the way down. The page opens with one cell already flipped, somewhere new on every visit.

The colors are `--inks` in `global.css`. Cell size and print speed are near the top of `js/cascade.js`.

## Stack

Plain HTML/CSS/JS — no build step, no framework. Deploys as-is via GitHub Pages.

- `index.html` — page structure and all the content
- `global.css` — reset, colors and type
- `index.css` — layout and components
- `index.js` — connects the page to the automaton
- `js/cascade.js` — the automaton behind the page

## Adding a job or project

Copy an `<article class="block">` in `index.html` and change its text. The pattern works itself out again around whatever is there.

- `data-hold` on an element keeps the pattern clear of its text; `data-hold="box"` keeps it clear of the whole box
- `--w` is the width in px, and `--x` is the position from 0 (left) to 1 (right)
- `--down` is the space above, in px
- `--up`, with the class `lift`, tucks the block up beside the one before it by that many px when the window is wide enough

## Running locally

No build step required. Serve the directory with any static file server, e.g.:

```bash
npx serve .
```

## Live site

https://benjamintian2005.github.io/
