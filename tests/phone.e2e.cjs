// Drives the real editor on an emulated phone with real touch events.
// Run: python3 -m http.server 8123 &  then  node tests/phone.e2e.cjs [screenshot-folder]
// The halves are independent: set PART=journey and PART=templates to run them side by side.
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const URL0 = process.env.URL || 'http://localhost:8123/';
const out = process.argv[2];
const part = process.env.PART; // 'journey', 'templates', or both when unset
let page0, errs;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  page0 = p;
  const errors = errs = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n, pg = p) => out && pg.waitForTimeout(350).then(() => pg.screenshot({ path: `${out}/${n}.png` }));
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (from, to, hold = 0) => {
    await touch('touchStart', ...from);
    await p.waitForTimeout(hold);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await p.waitForTimeout(16); }
    await touch('touchEnd');
    await p.waitForTimeout(300);
  };
  const mid = async (loc) => { const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const pos = (sel) => p.locator(sel).first().evaluate((e) => ['--x', '--y', '--w', '--h'].map((k) => +e.style.getPropertyValue(k)));
  // Photos drawn in the page, so the test needs no binary files.
  const photo = async (hue, w = 1200, h = 900) => Buffer.from((await p.evaluate(([hue, w, h]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue} 70% 72%)`); g.addColorStop(1, `hsl(${hue + 50} 60% 38%)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${hue + i * 3} 70% ${30 + i % 50}% / .35)`; x.beginPath(); x.arc((i * 211) % w, (i * 137) % h, 40 + i * 2, 0, 7); x.fill(); }
    return c.toDataURL('image/jpeg', 0.9);
  }, [hue, w, h])).split(',')[1], 'base64');
  const choose = async (click, files) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), click()]); await fc.setFiles(files); await p.waitForTimeout(500); };
  const file = async (hue, w, h) => ({ name: `${hue}.jpg`, mimeType: 'image/jpeg', buffer: await photo(hue, w, h) });

  await p.goto(URL0);
  await shot('01-welcome');
  await p.getByRole('button', { name: /Business card/ }).tap();
  await p.waitForTimeout(400);
  await shot('02-card');

  if (part !== 'templates') {
  // Text: select, edit, grow with its words.
  const title = '.b:has(h1)';
  await p.locator(title).tap();
  await shot('03-selected');
  await p.locator(title).tap();
  await p.locator('.sheet.on textarea').fill('Maya Lindqvist, ceramics & workshops in Portland');
  await p.waitForTimeout(300);
  assert.ok((await pos(title))[3] >= 2, 'title grew to fit');
  await shot('04-edit-text');
  await p.locator('.sheet.on textarea').fill('Maya Lindqvist');
  await p.waitForTimeout(300);
  assert.equal((await pos(title))[3], 1, 'title shrank back');
  await p.locator('.sheet.on .txt').tap();

  // Logo + photo
  await p.locator('#canvas .logo').tap();
  await choose(() => p.getByRole('button', { name: 'Choose photo' }).tap(), await file(20, 900, 900));
  await p.locator('.sheet.on .txt').tap();
  await p.waitForTimeout(300);
  assert.ok(await p.locator('#canvas .logo img').count());
  await p.locator('.b:has(.in-image)').scrollIntoViewIfNeeded();
  await choose(async () => { await p.locator('.b:has(.in-image)').tap(); await p.getByRole('button', { name: 'Choose photo' }).tap(); }, await file(190));
  assert.deepEqual((await pos('.b:has(.in-image)')).slice(2), [4, 3]);
  await p.locator('.sheet.on .txt').tap();
  await p.locator('#dock').getByText('Done').tap();

  // Plain swipe scrolls; long press lifts and moves.
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(300);
  const before = await pos('.b:has(.in-image)');
  await drag([200, 560], [200, 300]);
  assert.ok(await p.evaluate(() => scrollY) > 50, 'swipe scrolls');
  assert.deepEqual(await pos('.b:has(.in-image)'), before, 'swipe moves nothing');
  await p.waitForTimeout(500);
  const ico = p.locator('.b:has(.ico)').first(), idSel = `.b[data-id="${await ico.getAttribute('data-id')}"]`;
  const c = await p.evaluate(() => document.querySelector('.grid').clientWidth / 4);
  await ico.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); // clear of the top bar
  await p.waitForTimeout(200);
  const from = await mid(ico), was = await pos(idSel);
  await touch('touchStart', ...from); await p.waitForTimeout(450);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', from[0] + (c * i) / 6, from[1] + (c * i) / 6); await p.waitForTimeout(20); }
  await shot('05-dragging');
  await touch('touchEnd'); await p.waitForTimeout(300);
  const now = await pos(idSel);
  assert.equal(now[0], was[0] + 1, 'moved one square right');
  assert.equal(now[1], was[1] + 1, 'moved one square down');
  await p.getByRole('button', { name: 'Undo' }).tap();
  await p.waitForTimeout(300);
  assert.deepEqual(await pos(idSel), was, 'undo restores');

  // Resize by the corner
  if (!(await p.locator(`${idSel}.sel`).count())) await p.locator(idSel).tap();
  const rz = await mid(p.locator('.rz'));
  await drag(rz, [rz[0] + c, rz[1] + c]);
  assert.deepEqual((await pos(idSel)).slice(2), [2, 2], 'resized to 2x2');
  await p.getByRole('button', { name: 'Undo' }).tap();
  await p.locator('#dock').getByText('Done').tap().catch(() => {});

  // Link, gallery, slideshow
  await p.locator('.b:has(.btn)').scrollIntoViewIfNeeded();
  await p.locator('.b:has(.btn)').tap(); await p.locator('.b:has(.btn)').tap();
  await p.getByLabel('Link', { exact: true }).fill('javascript:alert(1)');
  await p.getByLabel('Label', { exact: true }).tap();
  assert.ok(await p.locator('.note.bad').isVisible(), 'bad link explained');
  await p.getByLabel('Link', { exact: true }).fill('maya@example.com');
  await p.locator('.sheet.on .txt').tap();
  await p.locator('#dock').getByText('Done').tap();
  for (const [name, hues] of [['Gallery', [0, 60, 120, 260]], ['Slideshow', [300, 200]]]) {
    await p.locator('#dock').getByText('Add').tap();
    if (name === 'Gallery') await shot('06-add');
    await choose(() => p.locator('.tiles').getByText(name).tap(), await Promise.all(hues.map((x) => file(x))));
    await p.waitForTimeout(500);
    if (name === 'Gallery') await shot('07-gallery');
    await p.locator('.sheet.on .txt').tap();
    await p.locator('#dock').getByText('Done').tap();
  }
  await p.locator('#dock').getByText('Menu').tap(); await shot('08-menu');
  await p.waitForTimeout(400); // let it finish sliding in
  assert.ok(await p.locator('.sheet.on').evaluate((e) => Math.abs(e.getBoundingClientRect().bottom - innerHeight) < 2), 'sheet sits at the bottom');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
  await p.locator('#dock').getByText('Style').tap(); await shot('09-style');
  await p.locator('.themes').getByText('Cream').tap(); await shot('10-cream');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);

  await p.locator('#dock').getByText('Preview').tap(); await shot('11-preview');
  await p.getByRole('button', { name: 'Back to editing' }).tap();

  // Share: the link opens for someone with an empty browser.
  await p.locator('.share').tap();
  await p.getByRole('button', { name: 'Copy link' }).waitFor();
  await shot('12-share');
  const link = await p.locator('.linkbox').textContent();
  console.log('link length with 8 photos:', link.length);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { navigator.canShare = undefined; }).then(() => p.getByRole('button', { name: /web page file/ }).tap())]);
  const saved = await dl.path();
  await p.locator('.sheet.on .txt').tap();

  const other = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  other.on('pageerror', (e) => errors.push('visitor: ' + e.message));
  await other.goto(link);
  assert.equal(await other.locator('h1').textContent(), 'Maya Lindqvist');
  assert.equal(await other.locator('.btn').getAttribute('href'), 'mailto:maya@example.com');
  assert.equal(await other.locator('.btn').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 255, 255)', 'button text stands out');
  assert.equal(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
  await shot('13-visitor', other);
  await other.locator('[data-menu]').tap(); await shot('14-visitor-menu', other);
  await other.locator('[data-jump]').last().tap(); await other.waitForTimeout(700);
  assert.ok(await other.evaluate(() => scrollY) > 100, 'menu jumps'); assert.ok(other.url().includes('#s='), 'link survives a jump');
  await other.locator('[data-zoom]').first().tap(); await shot('15-zoom', other);
  await other.getByRole('button', { name: 'Close photo' }).tap();
  if (out) await other.screenshot({ path: `${out}/16-visitor-full.png`, fullPage: true });
  await other.goto(link.slice(0, -900)); // the page reloads itself when the link changes
  await other.getByText("This link didn't open").waitFor();

  // The saved file works by itself and can be opened again.
  const html = fs.readFileSync(saved, 'utf8');
  const lone = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  lone.on('pageerror', (e) => errors.push('file: ' + e.message));
  await lone.setContent(html);
  await lone.locator('[data-menu]').tap();
  assert.ok(await lone.locator('.menu').isVisible(), 'file menu works');
  await p.reload(); await p.waitForTimeout(500);
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'work is saved');
  await p.locator('.name').tap(); await shot('17-sites');
  await choose(() => p.getByRole('button', { name: /saved site file/ }).tap(), { name: 'a.html', mimeType: 'text/html', buffer: Buffer.from(html) });
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'file reopens');
  }
  if (part !== 'journey') {
  for (const [i, n] of [['18', 'Portfolio'], ['19', 'Profile']]) {
    await p.locator('.name').tap(); await p.getByRole('button', { name: 'New site' }).tap();
    await p.locator('.sheet.on').getByText(n, { exact: true }).tap(); await p.waitForTimeout(400); await shot(`${i}-${n}`);
  }
  // Tapping an empty square adds there.
  await p.locator('.name').tap(); await p.getByRole('button', { name: 'New site' }).tap(); await p.locator('.sheet.on').getByText('Blank', { exact: true }).tap(); await p.waitForTimeout(400);
  const gr = await p.locator('.grid').boundingBox();
  await p.touchscreen.tap(gr.x + gr.width * 0.6, gr.y + gr.width * 0.3);
  await p.locator('.tiles').getByText('Icon').tap();
  assert.deepEqual(await pos('.b'), [2, 1, 1, 1], 'added where tapped');

  }
  if (out && part !== 'journey') { // how it looks on a computer
    const wide = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })).newPage();
    await wide.goto(URL0); await wide.getByText('Portfolio', { exact: true }).click(); await wide.waitForTimeout(400);
    await wide.locator('.b').nth(1).click(); await wide.locator('.b').nth(1).click(); await shot('20-desktop', wide);
  }
  assert.deepEqual(errors, []);
  console.log(`phone run passed (${part || 'all'})`);
  await browser.close();
})().catch(async (e) => { console.error(e, errs); if (out && page0) await page0.screenshot({ path: `${out}/fail.png` }); process.exit(1); });
