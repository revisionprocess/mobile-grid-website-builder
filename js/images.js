// Photos are shrunk on the phone as they come in, and again to fit in a link.
const load = (src) => new Promise((ok, no) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => no(new Error('unreadable image'));
  im.src = src;
});

const seeThrough = (ctx, w, h) => {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
};

/** Redraw so the longest side is at most `max` pixels. Returns a data URL. */
export async function shrink(src, max, quality) {
  const im = await load(src);
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, 0, 0, c.width, c.height);
  const webp = c.toDataURL('image/webp', quality); // Safari answers with a PNG instead
  if (webp.startsWith('data:image/webp')) return { url: webp, ratio: c.height / c.width };
  const url = seeThrough(ctx, c.width, c.height) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality);
  return { url, ratio: c.height / c.width };
}

export function pick(multiple = false, accept = 'image/*') {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple; i.hidden = true;
    i.onchange = () => { ok([...i.files]); i.remove(); };
    i.oncancel = () => { ok([]); i.remove(); };
    document.body.append(i);
    i.click();
  });
}

export async function importFile(file) {
  const u = URL.createObjectURL(file);
  try { return await shrink(u, 1400, 0.82); } finally { URL.revokeObjectURL(u); }
}
