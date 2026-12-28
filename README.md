# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

One cellular automaton covers the whole page, with experience and projects in small boxes inside it.

## How the pattern works

Each row of cells is worked out from the row above it, starting from a single cell (Rule 30 by default). It fills the page and carries on behind the boxes. Clicking flips one cell. The page runs the pattern again with that flip, and paints every cell that came out different. Each click gets its own random colors and dissolves from one to the next on the way down. The page opens with one cell already flipped, somewhere new on every visit.

The colors are `--inks` in `global.css`. Cell size and print speed are near the top of `js/cascade.js`.

## Stack

Plain HTML/CSS/JS — no build step, no framework. Deploys as-is via GitHub Pages.

- `index.html` — page structure and all the content
- `global.css` — reset, colors and type
- `index.css` — layout and components
- `index.js` — connects the page to the automaton
- `js/cascade.js` — the automaton behind the page

## Adding a job or project

Copy an `<article class="box">` in `index.html` and change its text. Everything readable sits in a `.box`, and a `.grid` puts them two across, or three or four on wide screens with `.three` or `.four`. `--gap` in `index.css` is how much of the pattern shows between them.

## Running locally

No build step required. Serve the directory with any static file server, e.g.:

```bash
npx serve .
```

## Live site

https://benjamintian2005.github.io/
