# morarobotics.com

The MORA Robotics website. Plain HTML and CSS, no build step, no dependencies.
Hosted free on GitHub Pages.

## Files

| File | What it is |
|---|---|
| `index.html` | The English homepage. All English text lives here. |
| `ko/index.html` | The Korean homepage. All Korean text lives here. |
| `styles.css` | Every colour, font and layout rule for **both** pages. |
| `machine.js` | The scroll-driven 3D model of the Mk3, shared by both pages. |
| `assets/mark-field.svg` | The logo mark, dark green — for light backgrounds (header, footer). |
| `assets/mark-paper.svg` | The same mark, cream — for dark backgrounds. Not currently placed; kept ready. |
| `models/mk3.glb` | The real Mk3 CAD geometry the 3D section loads — see below. |
| `CNAME` | Tells GitHub Pages to serve the site at `morarobotics.com`. Don't delete it. |
| `robots.txt` / `sitemap.xml` | Help Google and Naver index both languages correctly. |

## Editing

**To change a colour or font:** open `styles.css` and edit the block at the top marked
`DESIGN TOKENS`. Those values feed the whole site, so changing `--pepper` once
recolours every accent on both pages.

**To change wording:** edit the text inside the HTML tags. Text lives between
tags like `<p>...</p>`. Leave the tags alone and change what's between them.

**To preview before publishing:** open `index.html` in your browser by
double-clicking it. Refresh after every save.

> **Both languages must be edited separately.** If you change a number or a claim in
> `index.html`, change it in `ko/index.html` too. The fastest way is to ask Claude Code
> to make the change in both files at once.

## Publishing an update

Three commands, run from this folder:

```bash
git add .
git commit -m "describe what you changed"
git push
```

GitHub rebuilds the site automatically. Changes appear in about one minute.

## The 3D model

`machine.js` loads and animates `models/mk3.glb` — the real Mk3 geometry, built from
69 STL bodies exported directly out of `jireon_mk3 v14` via a live Fusion MCP
connection. It is not a hand-built approximation: every part is the actual CAD
surface, and every material is the real Fusion appearance, baked into the GLB at
build time. Units are millimetres, `Y = 0` is the ground, `+Z` is the front.

**How the pipeline works, if the CAD changes and this needs re-running:**
1. With the design open in Fusion and the MCP connection live, run a script per
   component using `design.exportManager.createSTLExportOptions()` to export every
   body to a local folder (I did this in seven small batches to avoid overloading
   the connection — one script call per top-level component).
2. Zip that folder and upload it here.
3. I rebuild `mk3.glb` from the STLs using `trimesh`, colouring each part with its
   real Fusion appearance RGB (also pulled live from the file), and reload the
   scene. Ask me to do this any time the CAD changes.

**What's still not modelled:** a `Gate` body — the CAD currently has the guide
rails, leadscrews, and towers for a tailgate, but not the panel itself, so that one
part is still a placeholder box, positioned against the real guide rails.

**Coordinate space note**, if you're editing `machine.js` directly: six of the seven
components were exported with their real world position baked in (their occurrence
transforms were identity in the source file). `TrackPod` was exported once from the
shared component, so it's in local space, pivoted at its own axle — which is why
it's reused for all four wheel pods via clone, reposition, and (for the left-hand
pair) an X-axis mirror, confirmed against the CAD's own mirrored transform.

**If a real dimension changes**, the fix is re-exporting from Fusion, not editing
numbers by hand — the geometry now comes from the file itself.

**If a real dimension changes, change it in `machine.js` too** — or just ask me to
re-pull it from the live Fusion document the next time you have it open.

It loads Three.js from a CDN (`cdn.jsdelivr.net`, version pinned to r160). Nothing to
install and no build step. The version is pinned on purpose — don't change it to
"latest" or an update could break the page without you touching anything.

The page degrades cleanly in three stages, so it can't leave a visitor with a blank
screen:

| Situation | What the visitor gets |
|---|---|
| Everything works | Pinned canvas, model animates as they scroll |
| Reduced-motion enabled | A single static exploded view, all captions shown |
| No JavaScript, no WebGL, or the CDN is blocked | The four captions as a plain text list |

Because of that last row, **the captions are real HTML in the page, not strings in the
JavaScript.** Edit them in `index.html` and `ko/index.html`. Keep them meaningful on
their own.

## The drawing

The furrow cross-section in the hero is hand-drawn SVG at true scale:
**2 SVG units = 1 mm.** If a real dimension changes, the drawing must change with it.
The furrow floor spans x=225 to x=775 (275 mm) and the track pods span
x=295 to x=705 (205 mm), leaving 35 mm each side.

## Not published on purpose

The bill of materials, supplier list, unit costs, open engineering risks and CAD
notes are deliberately kept off this site. Keep them off it.
