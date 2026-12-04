# Wavecast file structure

- `index.html` — home page (root entry point)
- `pages/` — all other pages
- `css/` — stylesheets
  - `base/` — variables and base values (`var.css`)
  - `pages/` — page-specific styles
  - `style.css` — shared layout/components (imports `base/var.css`)
- `components/` — reusable layout partials (sidebar, header, footer)
- `templates/` — blank page template based on the shared layout

Create new pages by copying `templates/page.html` into `pages/` and adding page-specific content and styles.
