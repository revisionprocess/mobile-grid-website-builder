// Two ways out: a link with the whole site packed inside it, or one HTML file.
import { clean, usedAssets } from './model.js';
import { renderSite, esc } from './render.js';
import { shrink } from './images.js';

export const COMFORTABLE = 16000; // characters; longer links get a warning

const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const b64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function pack(site) {
  return b64(await pipe(new TextEncoder().encode(JSON.stringify(site)), new CompressionStream('deflate-raw')));
}
export async function unpack(code) {
  const out = await pipe(unb64(code), new DecompressionStream('deflate-raw'));
  return clean(JSON.parse(new TextDecoder().decode(out)));
}

const trimmed = (site) => {
  const use = usedAssets(site);
  return { ...site, assets: Object.fromEntries(Object.keys(use).filter((k) => site.assets[k]).map((k) => [k, site.assets[k]])) };
};

/** Pack the site into a link, using the sharpest photos that keep it short enough. */
export async function makeLink(site) {
  const base = location.origin + location.pathname + '#s=';
  const lean = trimmed(site), use = usedAssets(site);
  const photos = Object.keys(lean.assets).length;
  let url;
  for (const [px, q] of photos ? [[150, 0.65], [110, 0.55], [80, 0.45], [58, 0.4], [44, 0.35]] : [[0, 0]]) {
    const assets = {};
    for (const [k, v] of Object.entries(lean.assets)) assets[k] = (await shrink(v, px * use[k], q)).url;
    url = base + await pack({ ...lean, assets });
    if (url.length <= COMFORTABLE) break;
  }
  return { url, photos };
}

export async function makeFile(site) {
  const [css, js] = await Promise.all(['css/site.css', 'js/runtime.js'].map(async (p) => {
    const r = await fetch(p);
    if (!r.ok) throw new Error(`could not load ${p}`);
    return r.text();
  }));
  const s = trimmed(site);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(s.name)}</title><meta name="theme-color" content="${s.theme.bg}">
<style>html,body{margin:0;height:100%;background:${s.theme.bg2 || s.theme.bg}}
${css}</style></head><body>
${renderSite(s)}
<script type="application/json" id="fourby-data">${JSON.stringify(s).replace(/</g, '\\u003c')}</script>
<script>${js}</script></body></html>`;
  const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-site';
  return new File([html], `${slug}.html`, { type: 'text/html' });
}

export function readFile(text) {
  const m = text.match(/<script type="application\/json" id="fourby-data">([\s\S]*?)<\/script>/);
  return m ? clean(JSON.parse(m[1])) : null;
}
