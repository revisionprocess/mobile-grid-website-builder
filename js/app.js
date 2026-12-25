// The editor: state, history, drawing the canvas, touch gestures and sheets.
import { icon, PICKABLE } from './icons.js';
import { place, insert, remove, setHeight, addRowAbove, rows, COLS } from './layout.js';
import { TYPES, THEMES, FONTS, TEMPLATES, newBlock, clean, cleanUrl, uid, usedAssets } from './model.js';
import { blockInner, blockStyle, headerInner, siteStyle, renderSite, inkOn } from './render.js';
import { $, h, iconBtn, toast, sheet, closeSheet, sheetOpen, group, seg, toggle, field, stepper, swatches, rowsEditor } from './ui.js';
import { pick, importFile } from './images.js';
import { makeLink, makeFile, readFile, unpack, COMFORTABLE } from './share.js';
import * as store from './store.js';

let site, sel = null, undo = [], redo = [], lastKey = null, page, grid;
const block = (id = sel) => site.blocks.find((b) => b.id === id);
const ic = (n) => h('span', { className: 'i', html: icon(n) });

/* ---------- state ---------- */
const snap = () => JSON.stringify({ name: site.name, theme: site.theme, header: site.header, blocks: site.blocks });

/** Every edit goes through here. Edits sharing a `key` (typing) undo as one step. */
function change(fn, key = null) {
  const before = snap();
  fn();
  if (snap() === before) return;
  if (!key || key !== lastKey) { undo.push(before); if (undo.length > 100) undo.shift(); }
  lastKey = key;
  redo = [];
  draw();
  save();
}
const edit = (id, patch, key) => change(() => { site.blocks = site.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)); }, key);

function travel(from, to) {
  if (!from.length) return;
  closeSheet();
  to.push(snap());
  Object.assign(site, JSON.parse(from.pop()));
  lastKey = null;
  if (!block()) sel = null;
  draw();
  save();
}

let saveT, warned;
async function flush() {
  clearTimeout(saveT); saveT = null;
  try { await store.put({ ...site, updated: Date.now() }); } catch {
    if (!warned) toast("This browser isn't saving your work. Use Share to keep a copy.");
    warned = true;
  }
}
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 400); }
addEventListener('pagehide', () => saveT && flush());
document.addEventListener('visibilitychange', () => document.hidden && saveT && flush());

async function open(next) {
  if (saveT) await flush();
  site = clean(next);
  const use = usedAssets(site); // photos no longer used are dropped on open, so undo stays safe while editing
  for (const k of Object.keys(site.assets)) if (!(k in use)) delete site.assets[k];
  undo = []; redo = []; lastKey = null; sel = null;
  try { localStorage.setItem('fourby:last', site.id); } catch { /* private mode */ }
  $('#canvas').replaceChildren();
  draw();
  scrollTo(0, 0);
}

/* ---------- drawing ---------- */
const cell = () => grid.clientWidth / COLS;
const setHTML = (el, html) => { if (el._html !== html) { el.innerHTML = html; el._html = html; } };

function draw(blocks = site.blocks) {
  if (!$('#canvas .site')) {
    $('#canvas').innerHTML = '<div class="site" data-editing><div class="phone"><div class="page"><div class="head"></div><div class="grid"></div><div class="tip"></div></div></div></div>';
    page = $('#canvas .page'); grid = $('#canvas .grid');
    grid.addEventListener('pointerdown', down);
    grid.addEventListener('click', () => { const d = tapped; tapped = null; if (d) tap(d); });
    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    $('.head', page).addEventListener('click', (e) => (e.target.closest('.mbtn') ? menuSheet() : logoSheet()));
  }
  const root = $('#canvas .site'), css = siteStyle(site);
  if (root._css !== css) { root.setAttribute('style', css); root._css = css; }
  setHTML($('.head', page), headerInner(site, true) || `<div class="hd">${icon('camera')}</div>`);

  const old = new Map([...grid.querySelectorAll('.b')].map((el) => [el.dataset.id, el]));
  for (const b of blocks) {
    let el = old.get(b.id);
    if (!el) {
      el = h('div', { className: 'b', tabIndex: 0, role: 'button' }, h('div', { className: 'c' }));
      el.dataset.id = b.id;
      el.addEventListener('keydown', keys);
      grid.append(el);
    }
    old.delete(b.id);
    el.setAttribute('aria-label', `${TYPES[b.type].label} block`);
    const st = blockStyle(b);
    if (el._st !== st) { for (const kv of st.split(';')) el.style.setProperty(...kv.split(':')); el._st = st; }
    setHTML(el.firstChild, blockInner(b, site, true));
    el.classList.toggle('sel', b.id === sel);
    const rz = $('.rz', el);
    if (b.id === sel && !rz) el.append(h('div', { className: 'rz' }));
    else if (b.id !== sel) rz?.remove();
  }
  old.forEach((el) => el.remove());
  grid.style.setProperty('--rows', Math.max(rows(blocks) + 3, 5));
  $('.tip', page).textContent = 'Tap an empty square to add something. Hold a block to move it.';
  chrome();
}

function chrome() {
  $('#top').replaceChildren(h('div', {},
    h('button', { type: 'button', className: 'name', onclick: sitesSheet, 'aria-label': `${site.name}. My sites` }, h('span', {}, site.name), ic('chevron-down')),
    h('button', { type: 'button', className: 'ib', 'aria-label': 'Undo', disabled: !undo.length, onclick: () => travel(undo, redo) }, ic('undo-2')),
    h('button', { type: 'button', className: 'ib', 'aria-label': 'Redo', disabled: !redo.length, onclick: () => travel(redo, undo) }, ic('redo-2')),
    h('button', { type: 'button', className: 'share', onclick: shareSheet }, 'Share')));
  const btn = (i, label, onclick, className = '') => h('button', { type: 'button', className, onclick }, ic(i), label);
  $('#dock').replaceChildren(...(sel ? [
    btn('pencil', 'Edit', () => editSheet(), 'main'),
    btn('copy', 'Copy', duplicate),
    btn('arrow-up-to-line', 'Space', () => change(() => { site.blocks = addRowAbove(site.blocks, sel); })),
    btn('trash-2', 'Delete', removeSel, 'red'),
    btn('check', 'Done', () => select(null)),
  ] : [
    btn('plus', 'Add', () => addSheet(), 'main'),
    btn('palette', 'Style', styleSheet),
    btn('menu', 'Menu', menuSheet),
    btn('play', 'Preview', preview),
  ]));
}

function select(id) { if (sel !== id) { sel = id; lastKey = null; } draw(); }
function reveal(id) {
  requestAnimationFrame(() => {
    const el = grid.querySelector(`[data-id="${id}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect(), top = 64;
    const bottom = sheetOpen() ? innerHeight * 0.44 : innerHeight - 100;
    if (r.top < top || r.bottom > bottom) scrollBy({ top: r.top - top - 8, behavior: 'smooth' });
  });
}
function duplicate() {
  const b = block(), copy = { ...structuredClone(b), id: uid(), y: b.y + b.h };
  change(() => { site.blocks = place([...site.blocks, copy], copy.id, {}); sel = copy.id; });
  reveal(copy.id);
}
function removeSel() {
  const id = sel;
  closeSheet();
  change(() => { site.blocks = remove(site.blocks, id); sel = null; });
}

/** Text and lists take as many rows as their words need. */
function autofit(id, key) {
  const b = block(id), el = grid.querySelector(`[data-id="${id}"] .fitme`);
  if (!el || !b) return;
  const t = getComputedStyle(el.parentElement), gap = grid.clientWidth / COLS * b.h - el.closest('.in').offsetHeight;
  const need = Math.max(1, Math.ceil((el.offsetHeight + parseFloat(t.paddingTop) + parseFloat(t.paddingBottom) + gap - 3) / cell()));
  const want = b.auto ? need : Math.max(b.h, need);
  if (want !== b.h) change(() => { site.blocks = setHeight(site.blocks, id, want); }, key);
}
const refit = (key) => site.blocks.filter((b) => 'auto' in b).forEach((b) => {
  const { auto, h: was } = b; // theme changes may only grow blocks, never pull the layout up
  const el = grid.querySelector(`[data-id="${b.id}"] .fitme`);
  if (el && el.offsetHeight > was * cell() - 2) { autofit(b.id, key); block(b.id).auto = auto; }
});

/* ---------- touch ---------- */
let g = null; // the gesture in progress
let tapped = null; // handled on click, so the same tap can't also hit a sheet it opens
function down(e) {
  if (g || e.button) return;
  tapped = null;
  const el = e.target.closest('.b');
  g = {
    id: el?.dataset.id, el, pid: e.pointerId, x: e.clientX, y: e.clientY, sy: scrollY, cx: e.clientX, cy: e.clientY,
    mode: null, resize: !!e.target.closest('.rz'), quick: e.pointerType === 'mouse' || el?.classList.contains('sel'),
  };
  if (el && !g.resize) g.timer = setTimeout(() => lift(), 330);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}
function lift() {
  clearTimeout(g.timer);
  if (sheetOpen()) closeSheet();
  if (sel !== g.id) select(g.id);
  g.mode = g.resize ? 'resize' : 'move';
  g.base = site.blocks;
  g.b = block(g.id);
  g.now = g.base;
  if (g.mode === 'move') {
    g.el.classList.add('lift');
    g.ghost = h('div', { className: 'ghost', style: blockStyle(g.b) });
    grid.prepend(g.ghost);
    navigator.vibrate?.(8);
  }
  requestAnimationFrame(edgeScroll);
}
function move(e) {
  if (!g || e.pointerId !== g.pid) return;
  g.cx = e.clientX; g.cy = e.clientY;
  if (!g.mode) {
    if (Math.hypot(g.cx - g.x, g.cy - g.y) < 7) return;
    g.moved = true;
    if (g.el && (g.resize || g.quick)) lift();
    else return clearTimeout(g.timer);
  }
  track();
}
function track() {
  const dx = g.cx - g.x, dy = g.cy - g.y + scrollY - g.sy, c = cell(), { b } = g;
  if (g.mode === 'move') {
    g.el.style.transform = `translate(${dx}px,${dy}px) scale(1.02)`;
    g.now = place(g.base, g.id, { x: b.x + Math.round(dx / c), y: b.y + Math.round(dy / c) });
    const t = g.now.find((k) => k.id === g.id);
    for (const kv of blockStyle(t).split(';')) g.ghost.style.setProperty(...kv.split(':'));
    draw(g.now.map((k) => (k.id === g.id ? b : k)));
  } else {
    const w = Math.min(COLS - b.x, Math.max(TYPES[b.type].min, b.w + Math.round(dx / c)));
    const ht = Math.max(1, b.h + Math.round(dy / c));
    g.now = place(g.base, g.id, { w, h: ht }, { tidy: false }).map((k) => (k.id === g.id && 'auto' in k && ht !== b.h ? { ...k, auto: false } : k));
    draw(g.now);
  }
}
function edgeScroll() {
  if (!g?.mode) return;
  const dy = g.cy - g.y; // only scroll toward an edge the finger is heading for
  const v = g.cy > innerHeight - 110 && dy > 10 ? 7 : g.cy < 110 && dy < -10 ? -7 : 0;
  if (v) { scrollBy(0, v); track(); }
  requestAnimationFrame(edgeScroll);
}
function up(e) {
  if (!g || e.pointerId !== g.pid) return;
  const d = g;
  clearTimeout(d.timer);
  g = null;
  removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
  if (d.mode) {
    d.el.classList.remove('lift');
    d.el.style.transform = '';
    d.ghost?.remove();
    if (e.type !== 'pointercancel') change(() => { site.blocks = d.now; });
    draw();
    if (d.mode === 'resize') autofit(d.id);
  } else if (e.type === 'pointerup' && !d.moved) tapped = d;
}
function tap(d) {
  if (d.id) {
    if (d.id === sel && !sheetOpen()) editSheet();
    else { closeSheet(); select(d.id); if (needsPhotos(block())) editSheet(); }
    return;
  }
  if (sel || sheetOpen()) { closeSheet(); return select(null); }
  const r = grid.getBoundingClientRect();
  addSheet({ x: Math.min(3, Math.floor((d.x - r.left) / cell())), y: Math.floor((d.y - r.top) / cell()) });
}
// Once a block is in hand the page must not scroll under it.
document.addEventListener('touchmove', (e) => { if (g?.mode && e.cancelable) e.preventDefault(); }, { passive: false });

function keys(e) {
  const id = e.currentTarget.dataset.id, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (sel === id) editSheet(); else select(id); }
  if (sel !== id) return;
  if (e.key === 'Delete' || e.key === 'Backspace') removeSel();
  if (d) { e.preventDefault(); const b = block(); change(() => { site.blocks = place(site.blocks, id, { x: b.x + d[0], y: b.y + d[1] }); }); }
}
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test(e.target.tagName) || $('#editor').hidden) return;
  e.preventDefault();
  if (e.shiftKey) travel(redo, undo); else travel(undo, redo);
});

/* ---------- photos ---------- */
const needsPhotos = (b) => (b.type === 'image' && !b.src) || (b.images && !b.images.length);
async function addPhotos(multiple) {
  const files = await pick(multiple), out = [];
  for (const f of files) {
    try {
      const { url, ratio } = await importFile(f), k = uid();
      site.assets[k] = url;
      out.push({ k, ratio });
    } catch { toast(`Couldn't open ${f.name}. Try a JPG or PNG.`); }
  }
  return out;
}
async function fillPhotos(id) {
  const many = block(id).type !== 'image', got = await addPhotos(many), b = block(id);
  if (!got.length || !b) return;
  if (many) edit(id, { images: [...b.images, ...got.map((p) => p.k)] });
  else change(() => {
    const first = !b.src;
    site.blocks = site.blocks.map((k) => (k.id === id ? { ...k, src: got[0].k } : k));
    if (first && b.w === 4) site.blocks = setHeight(site.blocks, id, Math.min(6, Math.max(1, Math.round(4 * got[0].ratio))));
  });
}

/* ---------- sheets ---------- */
function addSheet(at) {
  const spot = at || (sel ? { x: 0, y: block().y + block().h } : { x: 0, y: rows(site.blocks) });
  const add = (type, extra = {}) => {
    const b = newBlock(type, { ...spot, ...extra });
    change(() => { site.blocks = insert(site.blocks, b, TYPES[type].min); sel = b.id; });
    editSheet(type === 'text');
    if (needsPhotos(b)) fillPhotos(b.id).then(() => sheetOpen() && sel === b.id && editSheet());
  };
  const tile = (label, i, on) => h('button', { type: 'button', onclick: on }, ic(i), label);
  sheet({
    title: 'Add', done: 'Cancel', body: h('div', { className: 'tiles' },
      tile('Title', 'heading-1', () => add('text', { style: 'h1' })),
      tile('Heading', 'heading-2', () => add('text', { style: 'h2' })),
      tile('Text', 'type', () => add('text')),
      ...['image', 'gallery', 'slides', 'button', 'list', 'icon', 'divider'].map((t) => tile(TYPES[t].label, TYPES[t].icon, () => add(t)))),
  });
}

const linkCheck = (v) => (v.trim() && !cleanUrl(v) ? "That doesn't look like a link. Try something like example.com" : '');
const linkField = (value, on, label = 'Link') => field(label, value, on, { type: 'text', inputMode: 'url', autocapitalize: 'none', spellcheck: false, placeholder: 'Website, email or phone', check: linkCheck });

function iconPicker(label, value, on, optional) {
  const box = h('div', { className: 'icons', role: 'group', 'aria-label': label });
  const add = (n, inner) => box.append(h('button', {
    type: 'button', 'aria-label': n ? n.replace(/-/g, ' ') : 'No icon', 'aria-pressed': String(n === value),
    onclick: (e) => { [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); on(n); },
  }, inner));
  if (optional) add('', h('span', { className: 'none-i' }, 'None'));
  PICKABLE.forEach((n) => add(n, ic(n)));
  return group(label, box);
}

function photoStrip(id) {
  const b = block(id);
  const set = (images) => { edit(id, { images }); wrap.replaceWith(photoStrip(id)); };
  const wrap = h('div', { className: 'grp' },
    b.images.length > 0 && h('div', { className: 'pics' }, b.images.map((k, i) => h('div', {},
      h('img', { src: site.assets[k], alt: `Photo ${i + 1}` }),
      iconBtn('x', `Remove photo ${i + 1}`, () => set(b.images.filter((_, j) => j !== i))),
      i > 0 && iconBtn('chevron-left', `Move photo ${i + 1} earlier`, () => { const n = [...b.images]; n.splice(i - 1, 0, n.splice(i, 1)[0]); set(n); }, 'fwd')))),
    h('button', { type: 'button', className: 'line', onclick: () => fillPhotos(id).then(() => wrap.isConnected && wrap.replaceWith(photoStrip(id))) }, ic('plus'), 'Add photos'));
  return wrap;
}

function editSheet(focus) {
  const id = sel, b = block();
  const set = (k, refitText) => (v) => { edit(id, { [k]: v }, `${id}.${k}`); if (refitText) autofit(id, `${id}.${k}`); };
  const looks = [['solid', 'Solid'], ['soft', 'Soft'], ['outline', 'Outline']];
  const parts = {
    text: () => [
      field('Text', b.text, set('text', true), { area: true, placeholder: 'Write something' }),
      seg('Style', [['h1', 'Title'], ['h2', 'Heading'], ['h3', 'Sub'], ['body', 'Body'], ['small', 'Small']], b.style, set('style', true)),
      h('div', { className: 'two' },
        seg('Align', [['left', 'Left', 'align-left'], ['center', 'Center', 'align-center'], ['right', 'Right', 'align-right']], b.align, set('align')),
        seg('Position', [['top', 'Top'], ['middle', 'Mid'], ['bottom', 'Low']], b.valign, set('valign'))),
    ],
    image: () => [
      h('button', { type: 'button', className: b.src ? 'line' : 'big', onclick: () => fillPhotos(id).then(() => sel === id && sheetOpen() && editSheet()) }, ic('image'), b.src ? 'Replace photo' : 'Choose photo'),
      seg('Fit', [['cover', 'Fill the squares'], ['contain', 'Show whole photo']], b.fit, set('fit')),
      seg('Shape', [['theme', 'Match style'], ['square', 'Square'], ['circle', 'Circle']], b.shape, set('shape')),
      toggle('Stretch to screen edge', b.bleed, set('bleed')),
      linkField(b.url, set('url'), 'Link when tapped'),
      field('Description', b.alt, set('alt'), { placeholder: 'For people who use screen readers' }),
    ],
    button: () => [
      field('Label', b.text, set('text')), linkField(b.url, set('url')),
      seg('Look', looks, b.look, set('look')),
      seg('Size', [['slim', 'Slim'], ['fill', 'Fill the squares']], b.size, set('size')),
      iconPicker('Icon', b.icon, set('icon'), true),
    ],
    gallery: () => [photoStrip(id), seg('Photos per row', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], b.cols, set('cols'))],
    slides: () => [photoStrip(id), toggle('Play automatically', b.autoplay, set('autoplay')), toggle('Stretch to screen edge', b.bleed, set('bleed'))],
    list: () => [
      seg('Style', [['bullet', 'Bullets'], ['number', 'Numbers'], ['check', 'Checks'], ['rows', 'Rows']], b.marker, set('marker', true)),
      rowsEditor('Items', structuredClone(b.items), {
        add: 'Add item', make: () => ({ text: '', url: '' }), on: (items) => set('items', true)(structuredClone(items)),
        draw: (it, changed) => [
          h('input', { type: 'text', value: it.text, placeholder: 'Item', 'aria-label': 'Item', oninput: (e) => { it.text = e.target.value; changed(); } }),
          h('input', { type: 'text', value: it.url, placeholder: 'Link (optional)', 'aria-label': 'Link', inputMode: 'url', autocapitalize: 'none', oninput: (e) => { it.url = e.target.value; changed(); } })],
      }),
    ],
    icon: () => [linkField(b.url, set('url')), seg('Look', [['plain', 'Plain'], ['soft', 'Soft'], ['solid', 'Solid']], b.look, set('look')), iconPicker('Icon', b.icon, set('icon'))],
    divider: () => [seg('Look', [['line', 'Line'], ['dots', 'Dots'], ['space', 'Empty space']], b.look, set('look'))],
  };
  const t = site.theme;
  const size = (k, lo, hi) => stepper(k === 'w' ? 'Squares wide' : 'Squares tall', b[k], lo, hi, (v) => {
    change(() => {
      const now = block(id);
      site.blocks = k === 'h' ? setHeight(site.blocks, id, v) : place(site.blocks, id, { w: v, x: Math.min(now.x, COLS - v) });
      if (k === 'h' && 'auto' in now) site.blocks = site.blocks.map((q) => (q.id === id ? { ...q, auto: false } : q));
    });
    autofit(id);
    return block(id)[k];
  });
  const el = sheet({
    title: TYPES[b.type].label, modal: false, onclose: () => { lastKey = null; },
    body: h('div', { className: 'sh-form', style: 'display:contents' }, ...parts[b.type](),
      h('div', {}, size('w', TYPES[b.type].min, 4), size('h', 1, 60)),
      swatches('Background', [['', 'None', ''], ['card', 'Card', `color-mix(in srgb,${t.fg} 8%,${t.bg})`], ['accent', 'Accent', t.accent]], b.bg, set('bg', 'auto' in b)),
      !needsPhotos(b) && !['image', 'gallery', 'slides'].includes(b.type) && swatches('Text colour', [['', 'Automatic', ''], ['accent', 'Accent', t.accent]], b.color, set('color')),
      h('button', { type: 'button', className: 'line red', onclick: removeSel }, ic('trash-2'), 'Delete')),
  });
  if (focus) $('textarea', el)?.focus({ preventScroll: true });
  reveal(id);
}

function logoSheet() {
  select(null);
  const hd = site.header, set = (k, key) => (v) => change(() => { site.header = { ...site.header, [k]: v }; }, key);
  const choose = async () => { const [p] = await addPhotos(false); if (p) { set('src')(p.k); logoSheet(); } };
  const mode = (v) => { set('mode')(v); logoSheet(); };
  sheet({
    title: 'Logo', modal: false, onclose: () => { lastKey = null; }, body: h('div', { style: 'display:contents' },
      seg('Show', [['image', 'Photo'], ['text', 'Name'], ['none', 'Nothing']], hd.mode, mode),
      hd.mode === 'image' && h('button', { type: 'button', className: hd.src ? 'line' : 'big', onclick: choose }, ic('camera'), hd.src ? 'Replace photo' : 'Choose photo'),
      hd.mode === 'image' && seg('Shape', [['circle', 'Circle'], ['rounded', 'Rounded'], ['wide', 'Wide logo']], hd.shape, set('shape')),
      hd.mode === 'text' && field('Name', hd.title, set('title', 'title'), { placeholder: site.name }),
      hd.mode !== 'none' && seg('Position', [['left', 'Left'], ['center', 'Center']], hd.align, set('align'))),
  });
  scrollTo({ top: 0, behavior: 'smooth' });
}

const nameOf = (b) => {
  const s = (b.text || '').trim().split('\n')[0];
  return s ? `“${s.slice(0, 26)}${s.length > 26 ? '…' : ''}”` : `${TYPES[b.type].label} in row ${b.y + 1}`;
};
function menuSheet() {
  select(null);
  const spots = site.blocks.filter((b) => b.type !== 'divider').sort((a, b) => a.y - b.y || a.x - b.x);
  sheet({
    title: 'Menu', modal: false, onclose: () => { lastKey = null; }, body: h('div', { style: 'display:contents' },
      h('div', { className: 'note' }, 'Shown behind the button at the top right. Each item jumps down the page or opens a link.'),
      rowsEditor('', structuredClone(site.header.menu), {
        add: 'Add menu item', make: () => ({ text: '', url: '', to: '' }),
        on: (menu) => change(() => { site.header = { ...site.header, menu: structuredClone(menu) }; }, 'menu'),
        draw: (it, changed) => {
          const url = h('input', { type: 'text', value: it.url, hidden: !!it.to, placeholder: 'Website, email or phone', 'aria-label': 'Link', inputMode: 'url', autocapitalize: 'none', oninput: (e) => { it.url = e.target.value; changed(); } });
          const goes = h('select', { 'aria-label': 'Goes to', onchange: (e) => { it.to = e.target.value; url.hidden = !!it.to; changed(); } },
            h('option', { value: '' }, 'Open a link'), ...spots.map((b) => h('option', { value: b.id }, `Jump to ${nameOf(b)}`)));
          goes.value = spots.some((b) => b.id === it.to) ? it.to : '';
          url.hidden = !!goes.value;
          return [h('input', { type: 'text', value: it.text, placeholder: 'Name', 'aria-label': 'Name', oninput: (e) => { it.text = e.target.value; changed(); } }), goes, url];
        },
      })),
  });
  scrollTo({ top: 0, behavior: 'smooth' });
}

function styleSheet() {
  select(null);
  const t = site.theme;
  const set = (k) => (v) => { change(() => { site.theme = { ...site.theme, [k]: v }; }, `theme.${k}`); if (k === 'font') refit('theme.font'); };
  const photo = async () => { const [p] = await addPhotos(false); if (p) { set('photo')(p.k); styleSheet(); } };
  sheet({
    title: 'Style', modal: false, onclose: () => { lastKey = null; }, body: h('div', { style: 'display:contents' },
      h('div', { className: 'themes' }, THEMES.map((p) => h('button', {
        type: 'button', style: `background:${p.bg2 ? `linear-gradient(${p.bg},${p.bg2})` : p.bg};color:${p.fg};font-family:${FONTS[p.font][1].replace(/"/g, "'")}`,
        onclick: () => { change(() => { site.theme = { ...p, photo: '' }; }); refit(); styleSheet(); },
      }, h('b', {}, 'Aa'), h('i', { style: `background:${p.accent}` }), p.name))),
      seg('Font', Object.entries(FONTS).map(([k, [n]]) => [k, n]), t.font, set('font')),
      swatches('Background', THEMES.slice(0, 5).map((p) => [p.bg, p.name, p.bg]), t.bg, set('bg')),
      swatches('Fade to', [['', 'No fade', '']], t.bg2, set('bg2')),
      swatches('Text', [['#1f1f1e', 'Black', '#1f1f1e'], ['#ffffff', 'White', '#ffffff']], t.fg, set('fg')),
      swatches('Accent', ['#1f1f1e', '#0b63ce', '#2b7a3d', '#c2255c', '#b4532a', '#ffd166'].map((c) => [c, c, c]), t.accent, set('accent')),
      seg('Corners', [['square', 'Square'], ['soft', 'Soft'], ['round', 'Round']], t.corners, set('corners')),
      seg('Space between squares', [['none', 'None'], ['small', 'Small'], ['medium', 'Medium']], t.spacing, set('spacing')),
      group('Background photo', h('button', { type: 'button', className: 'line', onclick: photo }, ic('image'), t.photo ? 'Replace photo' : 'Choose photo'),
        t.photo && h('button', { type: 'button', className: 'line', onclick: () => { set('photo')(''); styleSheet(); } }, 'Remove photo'))),
  });
}

async function sitesSheet() {
  select(null);
  if (saveT) await flush();
  let list = [];
  try { list = (await store.all()).sort((a, b) => b.updated - a.updated); } catch { /* shown as empty */ }
  const row = (s) => h('div', { className: `item${s.id === site.id ? ' now' : ''}` },
    h('button', { type: 'button', onclick: () => { closeSheet(); if (s.id !== site.id) open(s); } }, ic('file-text'), h('span', { style: 'min-width:0' }, h('b', {}, s.name), h('small', {}, new Date(s.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })))),
    iconBtn('copy', `Copy ${s.name}`, async () => { await store.put({ ...s, id: uid(), name: `${s.name} copy`, updated: Date.now() }); sitesSheet(); }),
    iconBtn('trash-2', `Delete ${s.name}`, async () => {
      if (!confirm(`Delete “${s.name}” from this phone? This can't be undone.`)) return;
      await store.del(s.id);
      if (s.id === site.id) { const [n] = list.filter((k) => k.id !== s.id); await open(n || TEMPLATES.card.make()); if (!n) save(); }
      sitesSheet();
    }));
  sheet({
    title: 'My sites', body: h('div', { style: 'display:contents' },
      field('Name of this site', site.name, (v) => change(() => { site.name = v || 'My site'; }, 'name'), { maxLength: 80 }),
      h('div', { className: 'items' }, list.map(row)),
      h('button', { type: 'button', className: 'big', onclick: () => newSheet() }, ic('plus'), 'New site'),
      h('button', { type: 'button', className: 'line', onclick: openFile }, ic('upload'), 'Open a saved site file'),
      h('div', { className: 'note' }, 'Sites are kept in this browser, on this device only.')),
  });
}
async function openFile() {
  const [f] = await pick(false, '.html,text/html');
  if (!f) return;
  try {
    const s = readFile(await f.text());
    if (!s) throw new Error('not ours');
    closeSheet();
    await open({ ...s, id: uid() });
    save();
  } catch { toast("That file wasn't made with Fourby."); }
}
function newSheet(first) {
  sheet({
    title: first ? 'Build a site on your phone' : 'New site', done: first ? 'Skip' : 'Cancel', body: h('div', { style: 'display:contents' },
      first && h('div', { className: 'note', style: 'font-size:15px' }, 'Four squares wide, as tall as you like. Pick a starting point; you can change everything.'),
      h('div', { className: 'items' }, Object.values(TEMPLATES).map((t) => h('div', { className: 'item' },
        h('button', { type: 'button', onclick: async () => { closeSheet(); await open(t.make()); save(); } }, ic(t.icon), h('span', {}, h('b', {}, t.label), h('small', {}, t.note))))))),
  });
}

async function shareSheet() {
  select(null);
  const box = h('div', { className: 'grp' }, h('div', { className: 'linkbox' }, 'Making your link…'));
  const file = h('button', { type: 'button', className: 'line', onclick: saveFile }, ic('download'), 'Save as a web page file');
  sheet({
    title: 'Share', body: h('div', { style: 'display:contents' }, box,
      group('Full quality', file, h('div', { className: 'note' }, 'One file with sharp photos. Send it, host it anywhere, or open it here later to keep editing.'))),
  });
  try {
    const { url, photos } = await makeLink(site);
    const copy = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); } };
    const send = () => navigator.share({ title: site.name, url }).catch((e) => e.name !== 'AbortError' && copy());
    const long = url.length > COMFORTABLE;
    box.replaceChildren(
      h('div', { className: 'linkbox' }, url),
      navigator.share && h('button', { type: 'button', className: 'big', onclick: send }, ic('share'), 'Send link') || '',
      h('button', { type: 'button', className: navigator.share ? 'line' : 'big', onclick: copy }, ic('link'), 'Copy link'),
      h('div', { className: `note${long ? ' bad' : ''}` }, long
        ? `This link is very long (${Math.round(url.length / 1000)}k characters) because of the photos, and some apps will cut it off. Use fewer photos, or send the file below.`
        : `Your whole site is inside the link, so it's a snapshot: share a new link after you make changes.${photos ? ' Photos are made smaller to fit.' : ''}`));
  } catch {
    box.replaceChildren(h('div', { className: 'note bad' }, "Couldn't make a link in this browser. Update it, or save the file below."));
  }
}
async function saveFile() {
  try {
    const f = await makeFile(site);
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) {
      try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = h('a', { href: URL.createObjectURL(f), download: f.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch { toast("Couldn't make the file. Check your connection and try again."); }
}

/* ---------- preview, visiting, start ---------- */
function show(s) {
  $('#view').innerHTML = renderSite(s);
  $('#view').hidden = false;
  $('#editor').hidden = true;
  document.body.style.background = s.theme.bg2 || s.theme.bg;
}
function preview() {
  const y = scrollY;
  select(null);
  show(site);
  scrollTo(0, 0);
  $('#view').append(h('button', { type: 'button', className: 'pill', onclick: () => {
    $('#view').replaceChildren(); $('#view').hidden = true; $('#editor').hidden = false;
    document.body.style.background = '';
    scrollTo(0, y);
  } }, ic('pencil'), 'Back to editing'));
}

async function visit(code) {
  try {
    const s = await unpack(code);
    document.title = s.name;
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = s.theme.bg; });
    show(s);
    $('#view .site').append(h('div', { className: 'made', style: `color:${inkOn(s.theme.bg2 || s.theme.bg)}` }, h('a', { href: location.pathname }, 'Made with Fourby')));
  } catch {
    $('#view').hidden = false;
    $('#view').append(h('div', { className: 'lost' }, h('h1', {}, "This link didn't open"), h('p', {}, 'Part of it may have been cut off when it was sent. Ask for it again, or for the site file.'), h('a', { href: location.pathname }, 'Build your own site')));
  }
}

async function start() {
  addEventListener('hashchange', () => location.reload());
  if (location.hash.startsWith('#s=')) return visit(location.hash.slice(3));
  $('#editor').hidden = false;
  let mine;
  try {
    mine = await store.get(localStorage.getItem('fourby:last') || '') || (await store.all()).sort((a, b) => b.updated - a.updated)[0];
    navigator.storage?.persist?.().catch(() => {});
  } catch { /* storage blocked: still usable, save() warns */ }
  await open(mine || TEMPLATES.card.make());
  if (!mine) newSheet(true);
}
start();
