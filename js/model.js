// What a site is made of, and the gatekeeper for data that arrives from outside
// (links and files): clean() keeps only known fields with safe values.
import { place, COLS } from './layout.js';
import { hasIcon } from './icons.js';

export const uid = () => Math.random().toString(36).slice(2, 9);

export const FONTS = {
  sans: ['Clean', 'ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'],
  serif: ['Serif', 'ui-serif,"New York",Georgia,"Noto Serif","Times New Roman",serif'],
  round: ['Rounded', 'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN",Nunito,Quicksand,system-ui,sans-serif'],
  mono: ['Mono', 'ui-monospace,"SF Mono",Menlo,"Roboto Mono","Droid Sans Mono",monospace'],
};
export const CORNERS = { square: 0, soft: 12, round: 24 };
export const SPACING = { none: 0, small: 8, medium: 16 };

const T = (name, bg, bg2, fg, accent, font = 'sans', corners = 'soft', spacing = 'small') =>
  ({ name, bg, bg2, fg, accent, font, corners, spacing });
export const THEMES = [
  T('Paper', '#ffffff', '', '#1f1f1e', '#1f1f1e'),
  T('Cream', '#f7f3ea', '', '#33291d', '#b4532a', 'serif'),
  T('Night', '#111113', '', '#f5f5f7', '#5e9eff'),
  T('Blush', '#fde8ee', '', '#4a1628', '#c2255c', 'round', 'round'),
  T('Meadow', '#e6f1e4', '', '#17301c', '#2b7a3d', 'round', 'round'),
  T('Dusk', '#2b1b52', '#a63a6b', '#ffffff', '#ffd166', 'sans', 'round'),
  T('Sky', '#cfe6ff', '#f6fbff', '#0c2743', '#0b63ce', 'sans', 'round'),
  T('2006', '#003399', '#6698cb', '#ffffff', '#ff9933', 'sans', 'square', 'small'),
];

// Block types: label, icon, default size, smallest width, starting content.
export const TYPES = {
  text: { label: 'Text', icon: 'type', w: 4, h: 1, min: 1, make: () => ({ text: '', style: 'body', align: 'left', valign: 'middle', auto: true }) },
  image: { label: 'Photo', icon: 'image', w: 4, h: 3, min: 1, make: () => ({ src: '', alt: '', fit: 'cover', shape: 'theme', bleed: false, url: '' }) },
  button: { label: 'Button', icon: 'mouse-pointer-click', w: 4, h: 1, min: 1, make: () => ({ text: 'Button', url: '', look: 'solid', size: 'slim', icon: '' }) },
  gallery: { label: 'Gallery', icon: 'layout-grid', w: 4, h: 4, min: 1, make: () => ({ images: [], cols: 2 }) },
  slides: { label: 'Slideshow', icon: 'gallery-horizontal', w: 4, h: 3, min: 2, make: () => ({ images: [], autoplay: true, bleed: false }) },
  list: { label: 'List', icon: 'list', w: 4, h: 2, min: 2, make: () => ({ items: [{ text: 'First item', url: '' }, { text: 'Second item', url: '' }], marker: 'bullet', auto: true }) },
  icon: { label: 'Icon', icon: 'smile', w: 1, h: 1, min: 1, make: () => ({ icon: 'instagram', url: '', look: 'soft' }) },
  divider: { label: 'Divider', icon: 'minus', w: 4, h: 1, min: 1, make: () => ({ look: 'line' }) },
};

export const newBlock = (type, at = {}) => {
  const t = TYPES[type];
  return { id: uid(), type, x: 0, y: 0, w: t.w, h: t.h, bg: '', color: '', ...t.make(), ...at };
};

/** Turn what people type ("jo@x.com", "555 123 4567", "x.com") into a safe link. */
export function cleanUrl(v) {
  const s = String(v ?? '').trim().replace(/[\u0000-\u001f]/g, '');
  if (!s) return '';
  if (/^(https?:\/\/|mailto:|tel:|sms:)/i.test(s)) return s;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(s)) return 'mailto:' + s;
  if (/^\+?[\d\s().-]{7,}$/.test(s)) return 'tel:' + s.replace(/[^\d+]/g, '');
  if (/^[a-z][a-z\d+.-]*:(?!\d)/i.test(s)) return ''; // javascript:, data: and friends
  return /^[^\s/]+\.[^\s]+$/.test(s) ? 'https://' + s : '';
}

const HEX = /^#[0-9a-f]{6}$/i;
const DATA = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const one = (v, options, d) => (options.includes(v) ? v : d);
const hex = (v, d = '') => (HEX.test(v) ? v : d);
const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const id = (v) => (/^[\w-]{1,24}$/.test(v) ? v : uid());

function cleanBlock(b, hasAsset) {
  if (!b || !Object.hasOwn(TYPES, b.type)) return null;
  const w = int(b.w, 1, COLS, 4);
  const o = {
    id: id(b.id), type: b.type, w, h: int(b.h, 1, 60, 1), x: int(b.x, 0, COLS - w, 0), y: int(b.y, 0, 2000, 0),
    bg: HEX.test(b.bg) ? b.bg : one(b.bg, ['card', 'accent'], ''),
    color: HEX.test(b.color) ? b.color : one(b.color, ['accent'], ''),
  };
  const url = () => str(b.url, 2000);
  const src = (v) => (hasAsset(v) ? v : '');
  const images = () => arr(b.images, 40).filter(hasAsset);
  switch (b.type) {
    case 'text': return { ...o, text: str(b.text), style: one(b.style, ['h1', 'h2', 'h3', 'body', 'small'], 'body'), align: one(b.align, ['left', 'center', 'right'], 'left'), valign: one(b.valign, ['top', 'middle', 'bottom'], 'middle'), auto: b.auto !== false };
    case 'image': return { ...o, src: src(b.src), alt: str(b.alt, 300), fit: one(b.fit, ['cover', 'contain'], 'cover'), shape: one(b.shape, ['theme', 'square', 'circle'], 'theme'), bleed: !!b.bleed, url: url() };
    case 'button': return { ...o, text: str(b.text, 200), url: url(), look: one(b.look, ['solid', 'soft', 'outline'], 'solid'), size: one(b.size, ['slim', 'fill'], 'slim'), icon: hasIcon(b.icon) ? b.icon : '' };
    case 'gallery': return { ...o, images: images(), cols: int(b.cols, 1, 4, 2) };
    case 'slides': return { ...o, images: images(), autoplay: !!b.autoplay, bleed: !!b.bleed };
    case 'list': return { ...o, items: arr(b.items, 60).map((i) => ({ text: str(i?.text, 500), url: str(i?.url, 2000) })), marker: one(b.marker, ['bullet', 'number', 'check', 'rows'], 'bullet'), auto: b.auto !== false };
    case 'icon': return { ...o, icon: hasIcon(b.icon) ? b.icon : 'star', url: url(), look: one(b.look, ['plain', 'soft', 'solid'], 'soft') };
    default: return { ...o, look: one(b.look, ['line', 'dots', 'space'], 'line') };
  }
}

export function clean(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const assets = {};
  for (const [k, v] of Object.entries(s.assets || {})) {
    if (/^[\w-]{1,24}$/.test(k) && k !== '__proto__' && typeof v === 'string' && DATA.test(v)) assets[k] = v;
  }
  const hasAsset = (k) => typeof k === 'string' && Object.hasOwn(assets, k);
  const t = s.theme || {}, h = s.header || {}, p = THEMES[0];
  const seen = new Set();
  let blocks = arr(s.blocks, 400).map((b) => cleanBlock(b, hasAsset)).filter(Boolean);
  for (const b of blocks) { if (seen.has(b.id)) b.id = uid(); seen.add(b.id); }
  for (const { id: k } of [...blocks]) blocks = place(blocks, k, {}, { tidy: false }); // no overlaps
  return {
    v: 1, id: id(s.id), name: str(s.name, 80) || 'My site', updated: int(s.updated, 0, 1e15, 0),
    theme: {
      name: str(t.name, 20), bg: hex(t.bg, p.bg), bg2: hex(t.bg2), fg: hex(t.fg, p.fg), accent: hex(t.accent, p.accent),
      font: one(t.font, Object.keys(FONTS), 'sans'), corners: one(t.corners, Object.keys(CORNERS), 'soft'),
      spacing: one(t.spacing, Object.keys(SPACING), 'small'), photo: hasAsset(t.photo) ? t.photo : '',
    },
    header: {
      mode: one(h.mode, ['image', 'text', 'none'], 'image'), src: hasAsset(h.src) ? h.src : '', title: str(h.title, 60),
      shape: one(h.shape, ['circle', 'rounded', 'wide'], 'circle'), align: one(h.align, ['left', 'center'], 'left'),
      menu: arr(h.menu, 20).map((m) => ({ text: str(m?.text, 80), url: str(m?.url, 2000), to: /^[\w-]{1,24}$/.test(m?.to) ? m.to : '' })),
    },
    blocks, assets,
  };
}

/** Photos a site actually uses, with the widest size (in squares) each is shown at. */
export function usedAssets(site) {
  const use = {};
  const add = (k, w) => { if (k) use[k] = Math.max(use[k] || 0, w); };
  add(site.theme.photo, 4);
  if (site.header.mode === 'image') add(site.header.src, 2);
  for (const b of site.blocks) {
    if (b.type === 'image') add(b.src, b.w);
    if (b.type === 'slides') b.images.forEach((k) => add(k, b.w));
    if (b.type === 'gallery') b.images.forEach((k) => add(k, Math.max(1.5, b.w / b.cols)));
  }
  return use;
}

const site = (name, theme, header, blocks) => clean({ id: uid(), name, theme: THEMES[theme], header, blocks: blocks.map((b) => ({ ...newBlock(b.type), ...b })), assets: {} });

export const TEMPLATES = {
  card: { label: 'Business card', note: 'Photo, intro, contact buttons', icon: 'briefcase', make: () => site('My card', 0,
    { mode: 'image', shape: 'circle', menu: [{ text: 'About', to: 'about' }, { text: 'Contact', to: 'contact' }] }, [
      { type: 'text', y: 0, w: 4, h: 1, style: 'h1', text: 'Your name', valign: 'bottom' },
      { type: 'text', id: 'about', y: 1, w: 4, h: 1, text: 'Say what you do in a sentence or two. Tap this to change it.', valign: 'top' },
      { type: 'icon', x: 0, y: 2, icon: 'phone' }, { type: 'icon', x: 1, y: 2, icon: 'mail' },
      { type: 'icon', x: 2, y: 2, icon: 'instagram' }, { type: 'icon', x: 3, y: 2, icon: 'map-pin' },
      { type: 'image', y: 3, w: 4, h: 3 },
      { type: 'button', id: 'contact', y: 6, text: 'Get in touch', icon: 'send' },
    ]) },
  portfolio: { label: 'Portfolio', note: 'Slideshow, gallery, links', icon: 'images', make: () => site('Portfolio', 1,
    { mode: 'text', title: 'Studio name', menu: [{ text: 'Work', to: 'work' }, { text: 'Contact', to: 'contact' }] }, [
      { type: 'slides', y: 0, w: 4, h: 4, bleed: true },
      { type: 'text', id: 'work', y: 4, h: 1, style: 'h2', text: 'Selected work', valign: 'bottom' },
      { type: 'gallery', y: 5, w: 4, h: 4 },
      { type: 'text', y: 9, w: 2, h: 2, style: 'h3', text: 'About', valign: 'top', auto: false },
      { type: 'text', y: 9, x: 2, w: 2, h: 2, text: 'A few words about you and your work.', style: 'small', valign: 'top', auto: false },
      { type: 'button', id: 'contact', y: 11, text: 'Email me', look: 'outline', icon: 'mail' },
    ]) },
  profile: { label: 'Profile', note: 'Loud, personal, very 2006', icon: 'heart', make: () => site('My profile', 7,
    { mode: 'image', shape: 'rounded', menu: [{ text: 'Top friends', to: 'friends' }] }, [
      { type: 'text', y: 0, h: 1, style: 'h1', text: 'your name', valign: 'bottom' },
      { type: 'text', y: 1, w: 2, h: 2, bg: 'card', text: '“status goes here”', align: 'center', auto: false },
      { type: 'list', y: 1, x: 2, w: 2, h: 2, bg: 'accent', auto: false, marker: 'bullet', items: [{ text: 'Music' }, { text: 'Movies' }, { text: 'Heroes' }] },
      { type: 'text', id: 'friends', y: 3, h: 1, style: 'h2', text: 'Top friends', valign: 'bottom' },
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ type: 'image', x: i % 4, y: 4 + (i >> 2), w: 1, h: 1 })),
      { type: 'button', y: 6, text: 'Add me', icon: 'user' },
    ]) },
  blank: { label: 'Blank', note: 'Start from empty squares', icon: 'square', make: () => site('My site', 0, { mode: 'image', menu: [] }, []) },
};
