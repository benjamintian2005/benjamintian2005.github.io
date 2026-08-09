# benjamintian2005.github.io

Personal portfolio site for Benjamin Tian (CS @ NYU), hosted on GitHub Pages.

A single page listing projects with links to source and live demos, plus contact links and a resume link.

## Stack

Plain HTML/CSS/JS — no build step, no framework. Deploys as-is via GitHub Pages.

- `index.html` — page structure and project content
- `global.css` — reset and design tokens (colors, type, spacing)
- `index.css` — layout and components
- `index.js` — progressive-enhancement typing effect on the header tagline (skipped when `prefers-reduced-motion` is set)

## Running locally

No build step required. Serve the directory with any static file server, e.g.:

```bash
npx serve .
```

## Live site

https://benjamintian2005.github.io/
