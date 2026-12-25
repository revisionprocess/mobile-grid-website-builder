import test from 'node:test';
import assert from 'node:assert/strict';
import { place, insert, remove, setHeight, hit, COLS } from '../js/layout.js';
import { clean, cleanUrl, TEMPLATES } from '../js/model.js';
import { renderSite } from '../js/render.js';

const B = (id, x, y, w, h) => ({ id, x, y, w, h });
const at = (bs, id) => { const b = bs.find((k) => k.id === id); return [b.x, b.y, b.w, b.h]; };
const valid = (bs) => {
  for (const a of bs) { assert.ok(a.x >= 0 && a.x + a.w <= COLS && a.y >= 0); for (const b of bs) assert.ok(!hit(a, b), `${a.id} overlaps ${b.id}`); }
};
const stack = [B('a', 0, 0, 4, 2), B('b', 0, 2, 4, 1), B('c', 0, 3, 4, 1)];

test('dragging down swaps with the block below', () => {
  const r = place(stack, 'a', { y: 1 });
  assert.deepEqual([at(r, 'b')[1], at(r, 'a')[1], at(r, 'c')[1]], [0, 1, 3]);
});
test('dragging up pushes the rest down and leaves no gap', () => {
  const r = place(stack, 'c', { y: 0 });
  assert.deepEqual([at(r, 'c')[1], at(r, 'a')[1], at(r, 'b')[1]], [0, 1, 3]);
});
test('a deliberate gap is kept', () => assert.equal(at(place([B('a', 0, 0, 4, 1)], 'a', { y: 3 }), 'a')[1], 3));
test('blocks beside each other are left alone', () => {
  const r = place([B('a', 0, 0, 2, 1), B('b', 2, 0, 2, 1)], 'a', { h: 3 });
  assert.deepEqual(at(r, 'b'), [2, 0, 2, 1]);
});
test('insert narrows to fit, remove closes the row, height shrinks back', () => {
  const r = insert([B('a', 2, 0, 2, 1)], B('n', 0, 0, 4, 1));
  assert.deepEqual(at(r, 'n'), [0, 0, 2, 1]);
  assert.equal(at(remove(stack, 'a'), 'b')[1], 0);
  assert.equal(at(setHeight(stack, 'a', 1), 'b')[1], 1);
});
test('random edits never overlap or leave the grid', () => {
  let s = 7; const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
  let bs = [];
  for (let i = 0; i < 3000; i++) {
    const k = bs.length && bs[rnd(bs.length)].id;
    const op = rnd(5);
    if (op === 0 && bs.length < 25) bs = insert(bs, B('n' + i, rnd(4), rnd(12), 1 + rnd(4), 1 + rnd(3)));
    else if (op === 1 && bs.length > 5) bs = remove(bs, k);
    else if (op === 2 && k) bs = setHeight(bs, k, 1 + rnd(4));
    else if (k) bs = place(bs, k, { x: rnd(5) - 1, y: rnd(14), w: 1 + rnd(4) });
    valid(bs);
  }
});
test('links: friendly input works, scripts do not', () => {
  assert.equal(cleanUrl('jo@x.com'), 'mailto:jo@x.com');
  assert.equal(cleanUrl('(555) 123-4567'), 'tel:5551234567');
  assert.equal(cleanUrl('x.com/a'), 'https://x.com/a');
  assert.equal(cleanUrl('localhost.test:8080/a'), 'https://localhost.test:8080/a');
  for (const u of ['javascript:alert(1)', ' JaVa\nscript:alert(1).x', 'data:text/html,<b>.x', 'vbscript:a.b']) assert.equal(cleanUrl(u), '', u);
});
test('hostile site data comes out harmless', () => {
  const s = clean({ name: '"><script>x', theme: { bg: 'red;}body{' }, assets: { a: 'data:image/svg+xml;base64,AAAA', b: '"onerror=1' },
    header: { mode: 'text', title: '<img onerror=x>', menu: [{ text: '<b>', url: 'javascript:x' }] },
    blocks: [{ type: 'image', src: 'a' }, { type: 'constructor' }, { type: 'text', id: '"><script>', text: '<script>x</script>', bg: 'url(x)' }, { type: 'icon', icon: 'toString' }] });
  const html = renderSite(s);
  assert.ok(!/<script|javascript:|<img|onerror=1|url\(x|red;/.test(html), html);
  valid(s.blocks);
  clean(null); clean({ blocks: 'x', header: 3 });
});
test('templates are valid and survive a round trip', () => {
  for (const t of Object.values(TEMPLATES)) { const s = t.make(); valid(s.blocks); assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s); }
});
