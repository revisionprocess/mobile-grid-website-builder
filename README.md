# Fourby

Build a simple mobile website on your phone. The page is a grid **4 squares wide and as tall as you like**; everything on it is a block you drag, resize and restyle with your thumb. Part digital business card, part tiny personal site.

**Open it:** https://revisionprocess.github.io/mobile-grid-website-builder/

## Using it

- **Tap** a block to select it, tap again to edit. **Hold** to pick it up, drag the blue dot to resize.
- **Tap an empty square** to add something there.
- Top left is your logo or profile photo (2 squares wide). Top right is a drop-down menu you fill in.
- Blocks: title / heading / body text, photo (1×1 icon up to edge-to-edge), gallery, slideshow, button, list, icon, divider.
- **Style** has 8 looks plus fonts, colours, fades, corners, spacing and a background photo.
- Sites save by themselves in the browser on that device.

## Sharing a site

| Way | What it is | Good to know |
|---|---|---|
| Link | The whole site is packed into the link itself; nothing is uploaded | It's a snapshot, and photos are shrunk to fit. Re-share after changes |
| File | One `.html` file with sharp photos | Host it anywhere, or open it in Fourby to keep editing |

For a short permanent address, put a saved file in this repo as `sites/<name>/index.html`; it appears at `…/mobile-grid-website-builder/sites/<name>/`.

## How it's built

Plain HTML, CSS and JavaScript. No build step, no server, no dependencies.

| File | Job |
|---|---|
| `js/layout.js` | Grid engine: moving, resizing, making room |
| `js/model.js` | Block types, themes, templates, and cleaning of untrusted data |
| `js/render.js` + `css/site.css` | Turns a site into HTML; shared by editor, visitors and saved files |
| `js/runtime.js` | Menu, slideshow and photo viewer on finished sites |
| `js/app.js`, `js/ui.js`, `css/app.css` | The editor |
| `js/share.js`, `js/images.js`, `js/store.js` | Links and files, photo shrinking, saving |

Run it: `python3 -m http.server 8123`, then open http://localhost:8123

Test it: `node --test tests/*.test.mjs` for the core, and `node tests/phone.e2e.cjs` (needs Playwright and the server above) for a full run on an emulated phone.

Pushing to `main` publishes: a workflow runs the core tests and copies `main` to `gh-pages`. Don't edit `gh-pages` by hand.

Icons are from [Lucide](https://lucide.dev) (ISC License).
