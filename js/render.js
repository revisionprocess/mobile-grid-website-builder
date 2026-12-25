// Site data in, HTML string out. The editor, the public view and the exported
// file all use this, so what you build is exactly what people see.
import { icon } from './icons.js';
import { rows } from './layout.js';
import { FONTS, CORNERS, SPACING, cleanUrl } from './model.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const inkOn = (h) => (lum(h) > 0.36 ? '#17171a' : '#ffffff');

const linkAttrs = (url) => {
  const u = cleanUrl(url);
  return u ? ` href="${esc(u)}"${/^http/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : ''}` : '';
};
/** An <a> when there is somewhere to go, otherwise a plain element. */
const link = (url, cls, inner, extra = '') => {
  const a = linkAttrs(url);
  return a ? `<a class="${cls}"${a}${extra}>${inner}</a>` : `<div class="${cls}"${extra}>${inner}</div>`;
};

const img = (site, k, alt = '', cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="${esc(site.assets[k])}" alt="${esc(alt)}" draggable="false">`;
const empty = (ic, label, edit) => (edit ? `<div class="ph">${icon(ic)}<span>${label}</span></div>` : '');

const TAG = { h1: 'h1', h2: 'h2', h3: 'h3', body: 'p', small: 'p' };

const inner = {
  text: (b, s, edit) => `<div class="t t-${b.style} al-${b.align} va-${b.valign}"><${TAG[b.style]} class="fitme">${esc(b.text) || (edit ? '<span class="hint">Write something</span>' : '')}</${TAG[b.style]}></div>`,
  image: (b, s, edit) => (b.src
    ? link(b.url, `pic fit-${b.fit} sh-${b.shape}`, img(s, b.src, b.alt), b.url && !b.alt ? ' aria-label="Photo link"' : '')
    : empty('image', b.w > 1 ? 'Add photo' : '', edit)),
  button: (b) => `<div class="btnw sz-${b.size}">${link(b.url, `btn lk-${b.look}`, `${b.icon ? icon(b.icon) : ''}${b.text ? `<span>${esc(b.text)}</span>` : ''}`, b.text ? '' : ` aria-label="${esc(b.icon)}"`)}</div>`,
  gallery: (b, s, edit) => (b.images.length
    ? `<div class="gal" style="grid-template-columns:repeat(${b.cols},1fr)">${b.images.map((k, i) => `<button type="button" data-zoom aria-label="Open photo ${i + 1}">${img(s, k)}</button>`).join('')}</div>`
    : empty('layout-grid', 'Add photos', edit)),
  slides: (b, s, edit) => (b.images.length
    ? `<div class="sl" data-slides${b.autoplay ? ' data-auto' : ''}><div class="sl-t">${b.images.map((k, i) => img(s, k, `Slide ${i + 1}`)).join('')}</div>${b.images.length > 1 ? `<div class="dots">${b.images.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}</div>`
    : empty('gallery-horizontal', 'Add slides', edit)),
  list: (b) => {
    const tag = b.marker === 'number' ? 'ol' : 'ul';
    const mark = { check: icon('check'), bullet: '<b class="dot"></b>' };
    return `<div class="t al-left va-top"><${tag} class="li li-${b.marker} fitme">${b.items.map((it, i) => {
      const a = linkAttrs(it.url);
      const m = b.marker === 'number' ? `${i + 1}.` : mark[b.marker] || '';
      return `<li>${m ? `<span class="mk">${m}</span>` : ''}${a ? `<a${a}>${esc(it.text)}</a>` : `<span>${esc(it.text)}</span>`}${a && b.marker === 'rows' ? icon('chevron-right') : ''}</li>`;
    }).join('')}</${tag}></div>`;
  },
  icon: (b) => link(b.url, `ico lk-${b.look}`, icon(b.icon), ` aria-label="${esc(b.icon.replace(/-/g, ' '))}"`),
  divider: (b) => (b.look === 'space' ? '' : `<div class="hr hr-${b.look}">${b.look === 'dots' ? '<i></i><i></i><i></i>' : ''}</div>`),
};

export const blockStyle = (b) => `--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h}`;

export function blockInner(b, site, edit) {
  const t = site.theme;
  const fill = b.bg === 'card' ? 'var(--card)' : b.bg === 'accent' ? t.accent : b.bg;
  const ink = b.color === 'accent' ? t.accent : b.color || (b.bg === 'accent' ? inkOn(t.accent) : b.bg.startsWith('#') ? inkOn(b.bg) : '');
  const css = `${fill ? `background:${fill};` : ''}${ink ? `color:${ink};--fg:${ink};` : ''}`;
  const cls = `in in-${b.type}${fill ? ' filled' : ''}${b.bleed ? ` bleed${b.x === 0 ? ' bl' : ''}${b.x + b.w === 4 ? ' br' : ''}` : ''}`;
  return `<div class="${cls}"${css ? ` style="${css}"` : ''}>${inner[b.type](b, site, edit)}</div>`;
}

export function headerInner(site, edit) {
  const h = site.header;
  let logo = '';
  if (h.mode === 'text') logo = `<div class="logo word"><strong>${esc(h.title || site.name)}</strong></div>`;
  else if (h.mode === 'image') {
    const body = h.src ? img(site, h.src, site.name) : empty('camera', 'Logo or photo', edit);
    if (body) logo = `<div class="logo sh-${h.shape}">${body}</div>`;
  }
  const items = h.menu.filter((m) => m.text);
  const menu = items.length || edit
    ? `<button type="button" class="mbtn" data-menu aria-label="Menu" aria-expanded="false">${icon('menu')}</button>
<nav class="menu" hidden>${items.map((m) => (m.to ? `<a href="#b-${esc(m.to)}" data-jump="${esc(m.to)}">${esc(m.text)}</a>` : `<a${linkAttrs(m.url)}>${esc(m.text)}</a>`)).join('')}</nav>`
    : '';
  return logo || menu ? `<div class="hd hd-${h.align} hd-${logo ? h.mode : 'none'} hd-${h.shape}">${logo}${menu}</div>` : '';
}

export function siteStyle(site) {
  const t = site.theme;
  const back = t.photo && site.assets[t.photo]
    ? `background:${t.bg} url(${site.assets[t.photo]}) center/cover`
    : `background:${t.bg2 ? `linear-gradient(${t.bg},${t.bg2})` : t.bg}`;
  return `--bg:${t.bg};--fg:${t.fg};--accent:${t.accent};--on-accent:${inkOn(t.accent)};--r:${CORNERS[t.corners]};--g:${SPACING[t.spacing]};font-family:${FONTS[t.font][1].replace(/"/g, "'")};${back}`;
}

/** The finished page, as visitors see it. */
export function renderSite(site) {
  return `<div class="site" style="${siteStyle(site)}"><div class="phone"><main class="page"><header class="head">${headerInner(site, false)}</header>
<div class="grid" style="--rows:${rows(site.blocks)}">${site.blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x).map((b) => `<section class="b" id="b-${b.id}" style="${blockStyle(b)}">${blockInner(b, site, false)}</section>`).join('')}</div></main></div></div>`;
}
