# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

One cellular automaton covers the whole page, with experience and projects in small boxes inside it.

## How the pattern works

Each row of cells is worked out from the row above it, starting from a single cell (Rule 30 by default). It fills the page and carries on behind the boxes.

There are 256 rules. The slider at the top of the page steps through the ones listed in `index.js`, and the eight switches at the end reach all of them. Cell size and print speed are near the top of `js/cascade.js`.

## Stack

Plain HTML/CSS/JS — no build step, no framework. Deploys as-is via GitHub Pages.

- `index.html` — page structure and all the content
- `global.css` — reset, colors and type
- `index.css` — layout and components
- `index.js` — the slider and the switches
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
