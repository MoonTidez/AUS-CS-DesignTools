# AUS Career Services design tools

Browser-based design tools for the Department of Career Services, American
University of Sharjah. Static site on GitHub Pages, served from the repository
root. Read `README.md` for what each tool does.

Where these instructions or the code disagree with the `aus-cs-design-webutils`
skill, follow this repository. The skill predates `lib/`.

## Environment

- Plain HTML, CSS and JavaScript. No frameworks, build step, package manager or
  dependencies.
- No network calls, accounts, API keys or environment variables. Files the user
  loads are processed in the browser and never uploaded.
- Scripts are classic scripts, not modules. Shared code hangs off `window.CS`.
- Preview over HTTP, because fonts may not load from `file://`:
  `python3 -m http.server 8000`
- There is no automated test suite.

## Layout

| Path | Holds |
|---|---|
| `index.html` | home page |
| `raster.html`, `video.html`, `pie-generator.html`, `contour.html`, `scatter.html` | one tool per file |
| `event-form.html` | standalone event intake form |
| `lib/brand.css` | fonts, `:root` tokens, layout, controls |
| `lib/brand.js` | palettes, controls, export, PNG sizing, tool list and tabs |
| `lib/rotate3d.js` | 3D rotation maths, and the sliders, drag and keys that drive it |
| `lib/icons.js` | the Phosphor icons in use |
| `lib/mp4.js` | MP4 writing and encoding |
| `lib/licences.js` | licence texts for the Licences panel |
| `fonts/`, `licenses/` | font files, and the font and icon licences |

## Design system

- Use `lib/`. Do not copy tokens, palettes or controls into a tool. Code needed
  by more than one tool belongs in `lib/`.
- `video.html` and `event-form.html` still carry their own copies. Do not treat
  them as the pattern for new work, and do not migrate them unless asked.
- Colours, spacing and fonts come from the `:root` block in `lib/brand.css`.
  Palettes come from `CS.CORE` and `CS.AUS` in `lib/brand.js`. When a brand
  colour changes, update both.
- Zero border radius, 1px hairlines, flat fills, one accent colour (Anchor Blue).
- Uncut Sans for UI text. Geist Mono, uppercase, for labels, buttons and readouts.
- Use the shared controls: `.slider` with `CS.initSliders`, `CS.segment`,
  `CS.toggle` and `CS.colourSelect`.
- Use Phosphor Icons (regular weight) for every icon. Do not draw icons, use text
  glyphs or emoji as icons, or mix in another set. If Phosphor has no fitting
  icon, use a text label. Some older controls still use text glyphs; leave them
  unless asked.
- Icons live in `lib/icons.js`; never load them from a CDN. Load it before
  `lib/brand.js`, then use `<span data-icon="name"></span>` with `CS.initIcons()`,
  or `CS.icon('name')` in script. To add one, copy its SVG contents unmodified
  from the `@phosphor-icons/core` package. An icon-only button needs an
  `aria-label`.
- Every control needs keyboard operation and a visible focus ring.

## Export

- SVG: build the SVG string in the tool, then `CS.downloadSVG(svg, filename)`.
  SVG opens at true physical size (mm).
- PNG: size with `CS.pngPlan(widthMM, heightMM, intent, featureMM)`, draw to a
  canvas, then `CS.downloadCanvas(canvas, filename)`.
- Other files: `CS.download(blob, filename)`.
- MP4: use `lib/mp4.js`.

## Adding a tool

1. Add one HTML file at the repository root.
2. Link `lib/brand.css`, then load `lib/licences.js` before `lib/brand.js`.
3. Call `CS.initLicences('<Tool name>')`, `CS.toolNav('<file>.html')` and
   `CS.fileProtocolNotice('<hint>')`.
4. Add an entry to `CS.TOOLS` in `lib/brand.js`.
5. List the tool in `README.md`.

## Working rules

- Bump the changed page's build number (`#buildStamp`).
- After a change to `lib/`, check every page that loads it.
- Check real output: export the file, open it and look at it. Say what could not
  be verified.
- The published site is public. Never commit keys, tokens, passwords or
  personal data.
- Keep the font files unmodified, with their licence texts. The same goes for the
  Phosphor icons.
