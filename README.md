# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

A single column of experience and projects, with one cellular automaton running beside it from the top of the page to the bottom.

## How the pattern works

Each row of cells is worked out from the row above it, starting from a single cell (Rule 30 by default). Cells under a section are held off, so the pattern squeezes past it on the right and spreads back across the page underneath. Clicking flips one cell. The page runs the pattern again with that flip, and paints every cell that came out different. Each click gets its own random colors and dissolves from one to the next on the way down. The page opens with one cell already flipped, somewhere new on every visit.

The colors are `--inks` in `global.css`. Cell size and print speed are near the top of `js/cascade.js`.

## Stack

Plain HTML/CSS/JS — no build step, no framework. Deploys as-is via GitHub Pages.

- `index.html` — page structure and all the content
- `global.css` — reset, colors and type
- `index.css` — layout and components
- `index.js` — connects the page to the automaton
- `js/cascade.js` — the automaton behind the page

## Adding a job or project

Copy an `<article class="entry">` in `index.html` and change its text. The pattern works itself out again around whatever is there.

- `.meta` is the narrow left column: dates and place for a job, tools for a project. On phones it moves in with the rest
- A new section is a `<section data-hold class="section">`. `data-hold` is what keeps the pattern off it
- `--channel` in `index.css` is the strip on the right that sections leave open. The pattern needs it to get down the page

## Running locally

No build step required. Serve the directory with any static file server, e.g.:

```bash
npx serve .
```

## Live site

https://benjamintian2005.github.io/
