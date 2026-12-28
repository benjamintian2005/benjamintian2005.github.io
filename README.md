# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

One cellular automaton runs down the center of the page from top to bottom, with experience on its left and projects on its right.

## How the pattern works

Each row of cells is worked out from the row above it, starting from a single cell (Rule 30 by default). Cells under a section are held off, so the pattern squeezes between them and spreads back out underneath. Clicking flips one cell. The page runs the pattern again with that flip, and paints every cell that came out different. Each click gets its own random colors and dissolves from one to the next on the way down. The page opens with one cell already flipped, somewhere new on every visit.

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

- `.meta` is the gray text: dates and place for a job, tools for a project
- Each `<div class="pair">` holds two `<section data-hold class="section">`, one for each side of the pattern. `data-hold` is what keeps the pattern off them. On small screens they stack, and the pattern runs down both edges instead
- The width of the strip in the center is `column-gap` near the end of `index.css`

## Running locally

No build step required. Serve the directory with any static file server, e.g.:

```bash
npx serve .
```

## Live site

https://benjamintian2005.github.io/
