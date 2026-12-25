// Behaviour for a finished site: menu, slideshows, photo viewer. It has no
// imports because exported files carry a copy of it inline.
(() => {
  if (window.__fourby) return;
  window.__fourby = true;
  const live = (el) => el && !el.closest('[data-editing]');
  const closeMenus = () => document.querySelectorAll('.menu:not([hidden])').forEach((m) => {
    if (!live(m)) return;
    m.hidden = true;
    m.previousElementSibling.setAttribute('aria-expanded', 'false');
  });

  const zoom = (btn) => {
    const imgs = [...btn.parentElement.querySelectorAll('img')];
    let i = imgs.indexOf(btn.querySelector('img'));
    const box = document.createElement('div');
    box.className = 'zoom';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Photo');
    const track = document.createElement('div');
    imgs.forEach((im) => { const c = document.createElement('div'); c.append(im.cloneNode()); track.append(c); });
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Close photo');
    box.append(track, x);
    const close = () => { box.remove(); removeEventListener('keydown', key); btn.focus({ preventScroll: true }); };
    const key = (e) => {
      if (e.key === 'Escape') close();
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) track.scrollBy({ left: d * track.clientWidth, behavior: 'smooth' });
    };
    box.onclick = (e) => { if (e.target.tagName !== 'IMG') close(); };
    addEventListener('keydown', key);
    document.body.append(box);
    track.scrollLeft = i * track.clientWidth;
    x.focus();
  };

  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-menu],[data-jump],[data-zoom]');
    if (!live(t)) return closeMenus();
    if (t.dataset.menu !== undefined) {
      const m = t.nextElementSibling, open = m.hidden;
      closeMenus();
      m.hidden = !open;
      t.setAttribute('aria-expanded', String(open));
    } else if (t.dataset.jump) {
      e.preventDefault(); // keep the address intact: the site itself lives in it
      closeMenus();
      document.getElementById('b-' + t.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else zoom(t);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && closeMenus());

  document.addEventListener('scroll', (e) => {
    const t = e.target;
    if (!t.classList?.contains('sl-t')) return;
    const n = Math.round(t.scrollLeft / t.clientWidth);
    t.parentElement.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === n));
  }, true);
  const hold = (e) => { const s = e.target.closest?.('[data-slides]'); if (s) s.dataset.held = '1'; };
  document.addEventListener('touchstart', hold, { passive: true });
  document.addEventListener('mousedown', hold);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => document.querySelectorAll('[data-auto]:not([data-held]) .sl-t').forEach((t) => {
      if (!live(t) || document.hidden) return;
      const last = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
      t.scrollTo({ left: last ? 0 : t.scrollLeft + t.clientWidth, behavior: 'smooth' });
    }), 4000);
  }
})();
