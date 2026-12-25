// The grid engine. Every block is a rectangle {id,x,y,w,h} on a grid that is
// 4 squares wide and as tall as it needs to be. Pure functions, no DOM.

export const COLS = 4;

export const hit = (a, b) =>
  a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const rows = (blocks) => blocks.reduce((m, b) => Math.max(m, b.y + b.h), 0);

const clampRect = (r) => {
  const w = Math.min(COLS, Math.max(1, r.w));
  return { w, h: Math.max(1, r.h), x: Math.min(COLS - w, Math.max(0, r.x)), y: Math.max(0, r.y) };
};

/** Remove rows in [from, to) that hold nothing, pulling everything below up. */
export function collapse(blocks, from, to) {
  let out = blocks;
  for (let r = to - 1; r >= from; r--) {
    if (out.some((b) => b.y <= r && r < b.y + b.h)) continue;
    out = out.map((b) => (b.y > r ? { ...b, y: b.y - 1 } : b));
  }
  return out;
}

/**
 * Put block `id` at `rect` and make room for it: blocks it lands on slip up into
 * the space it left when they fit there, otherwise they are pushed down.
 */
export function place(blocks, id, rect, { tidy = true } = {}) {
  const orig = blocks.find((b) => b.id === id);
  const me = { ...orig, ...clampRect({ ...orig, ...rect }) };
  const others = blocks.filter((b) => b.id !== id).map((b) => ({ ...b }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const before = new Map(others.map((b) => [b.id, b.y]));

  if (me.y > orig.y) {
    for (const o of others) {
      if (!hit(o, me)) continue;
      for (let y = orig.y; y < o.y; y++) {
        const t = { ...o, y };
        if (!hit(t, me) && !others.some((p) => hit(t, p))) { o.y = y; break; }
      }
    }
    others.sort((a, b) => a.y - b.y || a.x - b.x);
  }

  const settled = [me];
  for (const o of others) {
    let c;
    while ((c = settled.find((s) => hit(o, s)))) o.y = c.y + c.h;
    settled.push(o);
  }

  const shoved = others.some((o) => o.y !== before.get(o.id));
  const byId = new Map(settled.map((b) => [b.id, b]));
  const out = blocks.map((b) => byId.get(b.id));
  // Only close gaps when things were reordered, so a deliberate gap survives.
  return tidy && shoved ? collapse(out, orig.y, orig.y + orig.h) : out;
}

/** Change only the height, closing rows that a shorter block no longer uses. */
export function setHeight(blocks, id, h) {
  const b = blocks.find((k) => k.id === id);
  if (h === b.h) return blocks;
  const out = place(blocks, id, { h }, { tidy: false });
  return h < b.h ? collapse(out, b.y + h, b.y + b.h) : out;
}

/** Add a new block, narrowing it to the free space beside its neighbours. */
export function insert(blocks, block, minW = 1) {
  const r = clampRect(block);
  let w = Math.max(minW, Math.min(r.w, COLS - r.x));
  const probe = (width) => ({ ...block, ...r, w: width, h: 1 });
  while (w > minW && blocks.some((b) => hit(probe(w), b))) w--;
  const b = { ...block, ...clampRect({ ...r, w }) };
  return place([...blocks, b], b.id, {});
}

export function remove(blocks, id) {
  const b = blocks.find((k) => k.id === id);
  return collapse(blocks.filter((k) => k.id !== id), b.y, b.y + b.h);
}

export const addRowAbove = (blocks, id) => {
  const { y } = blocks.find((b) => b.id === id);
  return blocks.map((b) => (b.y >= y ? { ...b, y: b.y + 1 } : b));
};
