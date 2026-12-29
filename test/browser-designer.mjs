// Browser test for the designer (headless Chromium via Playwright).
//   python3 -m http.server <port> --directory <repo> &     then
//   NODE_PATH=<a node_modules with playwright> node test/browser-designer.mjs http://localhost:<port>/ [out-dir]
// Drags a gauge from the palette, checks grid and edge snapping, nudges, undo/redo, adds text, picks a cutout, saves,
// reloads, loads the saved panel back, downloads the laser SVG and checks it, then screenshots the page at two sizes,
// every vehicle preset and a sheet of every designer gauge. Prints pass/fail; exits 1 on any failure.
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// `node --test` loads every file in test/: do nothing unless run directly with a URL.
if (process.argv[1]?.endsWith('browser-designer.mjs') && process.argv[2]) await run(process.argv[2], process.argv[3] || 'shots');

async function run(base, out) {
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  let pass = 0, fail = 0;
  const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 760 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const L = () => page.evaluate(() => JSON.parse(JSON.stringify(window.designer.layout)));
  const ready = async () => { await page.waitForFunction(() => window.designer, null, { timeout: 30000 }); await page.evaluate(() => window.designer.ready); await wait(400); };
  const near = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

  // ---- 1. loads, no page scrolling, panes scroll inside
  await page.goto(base);
  await ready();
  for (const [w, h] of [[1440, 760], [1280, 700]]) {
    await page.setViewportSize({ width: w, height: h });
    await wait(400);
    const m = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight,
      pal: getComputedStyle(document.querySelector('.palette')).overflowY, palScroll: document.querySelector('.palette').scrollHeight > document.querySelector('.palette').clientHeight,
      header: document.querySelector('.bar').getBoundingClientRect().height,
    }));
    check(`${w}x${h}: no page scrolling`, m.sw <= m.iw && m.sh <= m.ih, JSON.stringify(m));
    check(`${w}x${h}: palette scrolls inside`, m.pal === 'auto' && m.palScroll);
    check(`${w}x${h}: header is one row`, m.header < 50, `${m.header}px`);
    check(`${w}x${h}: Your hardware is the first palette group`, await page.evaluate(() => document.querySelector('#gauge-list h2')?.textContent === 'Your hardware' && document.querySelectorAll('.device-item').length === 8 && !!document.querySelector('[data-device="single-knob"]')));
    // the right column scrolls inside and its end (the saved list, under the Restore backup row) can be reached
    const last = await page.evaluate(() => {
      const pane = document.querySelector('.props');
      pane.scrollTop = pane.scrollHeight;
      const btn = pane.querySelector('#saved-body .saved-list').getBoundingClientRect();   // the column's last element
      const box = pane.getBoundingClientRect();
      const r = { overflow: getComputedStyle(pane).overflowY, bottom: btn.bottom, paneBottom: box.bottom, vh: innerHeight, scrolled: pane.scrollTop };
      pane.scrollTop = 0;
      return r;
    });
    check(`${w}x${h}: right column scrolls to its end (saved list last)`, last.overflow === 'auto' && last.bottom <= last.paneBottom + 0.5 && last.paneBottom <= last.vh, JSON.stringify(last));
    await page.screenshot({ path: `${out}/designer-${w}x${h}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 760 });
  await wait(300);
  check('storage opened with IndexedDB', (await page.evaluate(() => window.designer.store?.backend)) === 'indexeddb');
  const painted = await page.evaluate(() => {
    const c = document.getElementById('panel');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 211) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return seen.size;
  });
  check('the starter panel is drawn (many colors on the canvas)', painted > 20, `${painted} colors`);
  check('every palette entry has a picture', await page.evaluate(() => [...document.querySelectorAll('.gauge-item canvas')].length === document.querySelectorAll('.gauge-item').length && document.querySelectorAll('.gauge-item').length >= 41));

  // ---- 2. new panel, drag a gauge from the palette, grid snap
  await page.click('#new-btn');
  await wait();
  check('New gives an empty panel', (await L()).items.length === 0);
  const screen = (x, y) => page.evaluate(([x, y]) => window.designer.view.toScreen(x, y), [x, y]);
  const canvasBox = await page.locator('#panel').boundingBox();
  const [tx, ty] = await screen(80, 70);                                // a spot away from the panel's center lines
  await page.dragAndDrop('[data-type="speedometer"]', '#panel', { targetPosition: { x: tx - canvasBox.x + 3, y: ty - canvasBox.y + 2 } });
  await wait();
  let lay = await L();
  const g1 = lay.items[0];
  check('drag from palette adds the gauge', lay.items.length === 1 && g1?.type === 'speedometer', JSON.stringify(g1));
  const pitch = lay.grid.pitch;
  check('dropped gauge snapped to the grid', g1 && near(g1.x / pitch, Math.round(g1.x / pitch)) && near(g1.y / pitch, Math.round(g1.y / pitch)), `${g1?.x}, ${g1?.y}, pitch ${pitch}`);

  // ---- 3. add a second gauge by clicking, then drag it so its top edge snaps to the first one's
  await page.click('[data-type="clock"]');
  await wait();
  lay = await L();
  const g2 = lay.items.find((i) => i.type === 'clock');
  check('click on a palette entry adds the gauge in a free spot', !!g2 && (g2.x >= g1.x + g1.w || g2.y >= g1.y + g1.h));
  const [sx, sy] = await screen(g2.x + g2.w / 2, g2.y + g2.h / 2);
  const target = { x: g1.x + g1.w + 30, y: g1.y + 1.3 };                 // aim 1.3 mm below the first one's top edge
  const [ex, ey] = await screen(target.x + g2.w / 2, target.y + g2.h / 2);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
  await page.mouse.move(ex, ey, { steps: 6 });
  const guides = await page.evaluate(() => window.designer.view.guides.length);
  await page.mouse.up();
  await wait();
  lay = await L();
  const g2b = lay.items.find((i) => i.id === g2.id);
  check('dragged gauge snapped its top edge to the other gauge', near(g2b.y, g1.y), `${g2b.y} vs ${g1.y}`);
  check('a guide line showed while dragging', guides > 0, `${guides} guides`);

  // ---- 4. nudge, undo, redo, rotate
  const x0 = g2b.x;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  lay = await L();
  check('arrow keys nudge 1/32 in, Shift 1/4 in', near(lay.items.find((i) => i.id === g2.id).x - x0, 25.4 / 32 + 6.35), `${lay.items.find((i) => i.id === g2.id).x - x0}`);
  await page.keyboard.press('Control+z');
  lay = await L();
  check('Ctrl+Z undoes the nudges (one step)', near(lay.items.find((i) => i.id === g2.id).x, x0));
  await page.keyboard.press('Control+Shift+z');
  lay = await L();
  check('Ctrl+Shift+Z redoes', !near(lay.items.find((i) => i.id === g2.id).x, x0));
  await page.keyboard.press('r');
  lay = await L();
  check('R turns the selection 90 degrees', lay.items.find((i) => i.id === g2.id).rot === 90);
  await page.keyboard.press('Control+z');

  // ---- 5. engraving text with the Text tool
  await page.click('[data-tool="text"]');
  const [qx, qy] = await screen(60, 140);
  await page.mouse.click(qx, qy);
  await wait();
  await page.fill('#sel-body [data-focus]', 'MASTER');
  await wait();
  lay = await L();
  const t = lay.items.find((i) => i.kind === 'text');
  check('Text tool adds engraving text you can type', t?.text === 'MASTER', JSON.stringify(t));

  // ---- 6. a physical cutout for the speedometer
  const [g1x, g1y] = await screen(g1.x + g1.w / 2, g1.y + 3);
  await page.mouse.click(g1x, g1y);
  await wait();
  await page.selectOption('#sel-body select[aria-label="Physical cutout"]', 'round-80');
  await wait();
  lay = await L();
  const g1p = lay.items.find((i) => i.id === g1.id);
  check('picking the 3 1/8 in cutout sizes the gauge to its 3.25 in bezel', g1p.profile === 'round-80' && near(g1p.w, 82.55) && near(g1p.h, 82.55), `${g1p.w}`);

  // ---- 7. save, reload, load
  await page.fill('#panel-body .field input[type="text"]', 'Browser test panel');
  await page.click('#save-btn');
  await page.waitForFunction(() => document.querySelectorAll('#saved-body li[data-id]').length === 1, null, { timeout: 10000 });
  check('Save lists the panel under Saved panels', true);
  check('the save chip says Saved', (await page.textContent('#save-state')) === 'Saved');
  const savedItems = (await L()).items.length;
  await page.reload();
  await ready();
  check('after reload the draft is back', (await L()).name === 'Browser test panel');
  check('after reload the saved panel is still listed (IndexedDB)', await page.locator('#saved-body li[data-id]').count() === 1);
  await page.click('#new-btn');
  await wait();
  check('New after reload is empty', (await L()).items.length === 0);
  await page.click('#saved-body li[data-id] button:has-text("Load")');
  await wait(400);
  lay = await L();
  check('Load brings the saved panel back', lay.name === 'Browser test panel' && lay.items.length === savedItems, `${lay.items.length} items`);
  check('loaded panel counts as saved', (await page.textContent('#save-state')) === 'Saved');

  // ---- 8. export the laser SVG and check it
  await page.click('#export-btn');
  await wait();
  const warnText = await page.textContent('#laser-warnings');
  check('export dialog warns about the gauge without a cutout', /1 gauge has no physical profile/.test(warnText) && /Clock/.test(warnText), warnText.slice(0, 160));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#laser-btn')]);
  const svg = readFileSync(await download.path(), 'utf8');
  const W = (await L()).panel.width;
  check('laser SVG file name', /browser-test-panel-laser-mm\.svg$/.test(download.suggestedFilename()), download.suggestedFilename());
  check('laser SVG is real size in mm', svg.includes(`width="${Math.round(W * 1000) / 1000}mm"`) || new RegExp(`width="${W.toFixed(1)}`).test(svg), svg.slice(0, 200));
  check('laser SVG has a red CUT layer with the cutout and 4 screw holes', /<g id="CUT"[^>]*stroke="#ff0000"/.test(svg) && svg.includes(`${g1.id}-cutout`) && (svg.match(new RegExp(`${g1.id}-hole-`, 'g')) || []).length === 4);
  check('laser SVG has a black ENGRAVE layer with the text', /<g id="ENGRAVE"[^>]*stroke="#000000"/.test(svg) && svg.includes('>MASTER</text>'));
  const [pngDl] = await Promise.all([page.waitForEvent('download'), page.click('#png-btn')]);
  check('PNG picture downloads', /\.png$/.test(pngDl.suggestedFilename()) && readFileSync(await pngDl.path()).subarray(1, 4).toString() === 'PNG');
  await page.click('#export-dialog [data-close]');

  // ---- 8b. knobs during Demo run; plain selection when it is off
  await page.selectOption('#preset-select', 'classic-trainer');
  await wait(300);
  // ---- 8a. pilot view: the vehicle cockpit config for AvioWeave Controls and the sim
  await page.click('#export-btn');
  await wait();
  check('pilot view picks the light single for the classic trainer', (await page.inputValue('#cockpit-vehicle')) === 'aircraft/fixed-wing/light-single');
  check('pilot view defaults: 60 deg view, 8 deg down', (await page.inputValue('#cockpit-fov')) === '60' && (await page.inputValue('#cockpit-pitch')) === '8');
  await page.locator('#cockpit-btn').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/designer-pilot-view.png` });
  const [ckDl] = await Promise.all([page.waitForEvent('download'), page.click('#cockpit-btn')]);
  const cockpitText = readFileSync(await ckDl.path(), 'utf8');
  const ck = JSON.parse(cockpitText);
  writeFileSync(`${out}/classic-trainer.cockpit.json`, cockpitText);
  check('cockpit config file name', /\.cockpit\.json$/.test(ckDl.suggestedFilename()), ckDl.suggestedFilename());
  check('cockpit config: format, vehicle, eye', ck.format === 'avioweave-vehicle-cockpit' && ck.version === 1 && ck.vehicleType === 'aircraft/fixed-wing/light-single'
    && ck.eye.fov === 60 && ck.eye.look.pitch === -8 && ck.eye.reference === 'vehicle-default');
  const ckControls = ck.instruments.flatMap((i) => i.controls);
  check('cockpit config maps MASTER to electrical.battery', ckControls.some((c) => c.field === 'master' && c.action === 'electrical.battery'));
  await page.click('#export-dialog [data-close]');
  if ((await page.getAttribute('#demo-btn', 'aria-pressed')) !== 'true') await page.click('#demo-btn');
  await page.evaluate(() => window.designer.selection.clear());
  const knob = await page.evaluate(() => {
    const it = window.designer.layout.items.find((i) => i.type === 'altimeter');
    const c = window.designer.controlsOf('altimeter', it.options).find((k) => k.id === 'baro');
    const s = Math.min(it.w, it.h) / 2 / 108;                  // mm per dial unit
    return { id: it.id, x: it.x + it.w / 2 + (c.x + c.r * 0.5) * s, y: it.y + it.h / 2 + c.y * s, wheelX: it.x + it.w / 2 + c.x * s };
  });
  const baro0 = await page.evaluate(() => window.designer.state.baro);
  const [kx, ky] = await screen(knob.x, knob.y);
  await page.mouse.click(kx, ky);
  await wait(150);
  const baro1 = await page.evaluate(() => window.designer.state.baro);
  check('Demo run: clicking the right half of the altimeter knob turns the pressure up', baro1 > baro0, `${baro0} -> ${baro1}`);
  check('Demo run: working a knob does not select or move the gauge', (await page.evaluate(() => window.designer.selection.size)) === 0);
  const [wx] = await screen(knob.wheelX, knob.y);
  await page.mouse.move(wx, ky);
  await page.mouse.wheel(0, 120);
  await wait(150);
  const baro2 = await page.evaluate(() => window.designer.state.baro);
  check('Demo run: scrolling down over the knob turns it back down', baro2 < baro1, `${baro1} -> ${baro2}`);
  const sw = await page.evaluate(() => {
    const it = window.designer.layout.items.find((i) => i.type === 'switches');
    const c = window.designer.controlsOf('switches', it.options).find((k) => k.id === 'landingLight');
    const s = Math.min(it.w / 576, it.h / 110);                  // mm per frame unit (frame 576 x 110)
    return { x: it.x + it.w / 2 + (c.x - 288) * s, y: it.y + it.h / 2 + (c.y - 55) * s };
  });
  const before = await page.evaluate(() => window.designer.state.landingLight);
  const [sx2, sy2] = await screen(sw.x, sw.y);
  await page.mouse.click(sx2, sy2);
  await wait(150);
  check('Demo run: clicking a switch in the switch row flips it', (await page.evaluate(() => window.designer.state.landingLight)) !== before);
  await page.click('#demo-btn');                                   // Demo run off: edit clicks only
  await wait(150);
  const baro3 = await page.evaluate(() => window.designer.state.baro);
  await page.mouse.click(kx, ky);
  await wait(150);
  check('Demo run off: the same click selects the gauge and leaves the knob alone',
    (await page.evaluate((id) => window.designer.selection.has(id), knob.id)) && (await page.evaluate(() => window.designer.state.baro)) === baro3);
  await page.click('#demo-btn');
  await page.locator('.canvas-wrap').screenshot({ path: `${out}/controls-classic-trainer.png` });

  // ---- 9. every vehicle preset: tidy screenshot (checked by eye), no errors
  const ids = await page.$$eval('#preset-select option', (o) => o.map((x) => x.value).filter((v) => v && !v.startsWith('sample:')));
  for (const id of ids) {
    await page.selectOption('#preset-select', id);
    await wait(350);
    await page.locator('.canvas-wrap').screenshot({ path: `${out}/preset-${id}.png` });
  }
  check('15 vehicle presets load', ids.length === 15, `${ids.length}`);
  await page.keyboard.press('Control+z');
  await wait();
  check('Ctrl+Z after a preset returns to the previous panel', (await L()).name !== 'Quadcopter drone');
  await page.selectOption('#preset-select', 'classic-trainer');
  await wait(300);
  await page.screenshot({ path: `${out}/designer-classic-trainer.png` });

  // ---- 11. Your hardware: devices from the palette, mounts, slide-ins on the lower edge, web warnings
  await page.click('#new-btn');
  await wait();
  await page.evaluate(() => { const d = window.designer; const L = d.layout; L.panel.width = 1000; L.panel.height = 300; L.units = 'mm'; d.layout = L; });
  await wait();
  const hb = await page.locator('#panel').boundingBox();
  const [rx, ry] = await page.evaluate(() => window.designer.view.toScreen(200, 80));
  await page.dragAndDrop('[data-device="radio-panel"]', '#panel', { targetPosition: { x: rx - hb.x, y: ry - hb.y } });
  await wait();
  lay = await L();
  const radio = lay.items.find((i) => i.kind === 'device');
  check('drag a device from Your hardware adds it at its real size', radio?.device === 'radio-panel' && near(radio.w, 283) && near(radio.h, 85.1), JSON.stringify(radio));
  check('the dropped device snapped to the grid', radio && near(radio.x / 6.35, Math.round(radio.x / 6.35)), `${radio?.x}`);
  await page.click('[data-device="instrument-display"]');
  await wait();
  check('instrument display defaults to the open face with screw ears (ear settings shown)', (await L()).items.at(-1).mount === 'open' && /Ear radius/.test(await page.textContent('#sel-body')));
  await page.fill('#sel-body input[aria-label="Ear radius in mm"]', '10');
  await page.press('#sel-body input[aria-label="Ear radius in mm"]', 'Enter');
  await wait();
  check('ear radius setting is saved on the item', (await L()).items.at(-1).ears?.r === 10, JSON.stringify((await L()).items.at(-1).ears));
  await page.selectOption('#sel-body select[aria-label="How it is fitted"]', 'behind');
  await wait();
  check('fitted behind the panel: all from the maker\'s template', /published data/.test(await page.textContent('#sel-body')) && (await L()).items.at(-1).mount === 'behind');
  await page.click('[data-device="yoke"]');
  await wait();
  lay = await L();
  const yoke = lay.items.at(-1);
  check('a slide-in device sits on the panel\'s lower edge', yoke.device === 'yoke' && near(yoke.y + yoke.h, 300), `${yoke.y} + ${yoke.h}`);
  await page.keyboard.press('ArrowUp');
  await wait();
  check('nudging a slide-in up keeps it on the lower edge', near((await L()).items.at(-1).y + yoke.h, 300));
  // the yoke's body (208 mm tall) under the radio: a red collision in Issues; moving it clears it
  await page.evaluate(() => { const d = window.designer, L = d.layout, r = L.items.find((i) => i.device === 'radio-panel'), y = L.items.find((i) => i.device === 'yoke'); y.x = r.x; d.layout = L; });
  await wait();
  const col = await page.evaluate(() => ({ e: window.designer.overlay.issues.filter((q) => q.level === 'error').length, sum: document.getElementById('issues-sum').textContent }));
  check('yoke body under the radio: a collision listed in Issues', col.e > 0 && /collision/.test(col.sum), JSON.stringify(col));
  await page.screenshot({ path: `${out}/collision-2d.png` });
  await page.evaluate(() => { const d = window.designer, L = d.layout, y = L.items.find((i) => i.device === 'yoke'); y.x = 700; d.layout = L; });
  await wait();
  check('moving the yoke clears the collision', await page.evaluate(() => !window.designer.overlay.issues.some((q) => q.level === 'error' && q.ids.some((i) => window.designer.layout.items.find((it) => it.id === i)?.device === 'yoke'))));
  await page.evaluate(() => { const d = window.designer, L = d.layout, r = L.items.find((i) => i.device === 'radio-panel'), f = L.items.find((i) => i.device === 'instrument-display'); f.x = r.x + r.w + 1; f.y = r.y; d.layout = L; });
  await wait();
  const webWarn = await page.evaluate(() => window.designer.overlay.warnings.map((w) => w.kind));
  await page.evaluate(() => { document.getElementById('laser-section').open = true; });
  check('two faceplates too close: a red web warning', webWarn.includes('cut-cut') && /material between holes/.test(await page.textContent('#laser-body')), webWarn.join());

  // ---- 12. full-width panel: tiles, seams, joints, exports
  await page.selectOption('#preset-select', 'sample:home-cockpit');
  await wait(400);
  let proj = await page.evaluate(() => { const p = window.designer.project(); return { cells: p.cells.length, parts: p.parts.length, warn: p.warnings.map((w) => w.kind), seams: window.designer.layout.tiling.seamsX }; });
  check('home cockpit sample: 40 in panel split into 6 tiles that fit the bed', proj.cells === 6 && !proj.warn.includes('fit') && !proj.warn.includes('cut-seam'), JSON.stringify(proj));
  await page.evaluate(() => { document.getElementById('laser-section').open = true; document.getElementById('wall-section').open = true; document.getElementById('sel-section').open = false; document.getElementById('panel-section').open = false; });
  await wait(300);
  for (const [w, h] of [[1440, 760], [1280, 700]]) {
    await page.setViewportSize({ width: w, height: h });
    await wait(300);
    await page.screenshot({ path: `${out}/home-cockpit-${w}x${h}.png` });
  }
  // drag the first seam by its top grip into the radio panel: a red warning; Ctrl+Z puts it back
  const sx0 = proj.seams[0];
  const [gx, gy] = await page.evaluate((x) => { const v = window.designer.view; const [a, b] = v.toScreen(x, 0); return [a, b - 14]; }, sx0);
  await page.mouse.move(gx, gy); await page.mouse.down();
  const [tx2] = await page.evaluate(() => window.designer.view.toScreen(200, 0));
  await page.mouse.move((gx + tx2) / 2, gy, { steps: 4 }); await page.mouse.move(tx2, gy, { steps: 4 }); await page.mouse.up();
  await wait();
  const moved = await page.evaluate(() => ({ s: window.designer.layout.tiling.seamsX[0], w: window.designer.overlay.warnings.map((x) => x.kind) }));
  check('drag a seam by its grip; a seam through a device warns', Math.abs(moved.s - 200) < 3 && moved.w.includes('cut-seam'), JSON.stringify(moved));
  await page.keyboard.press('Control+z');
  await wait();
  check('Ctrl+Z puts the seam back', near(await page.evaluate(() => window.designer.layout.tiling.seamsX[0]), sx0));
  await page.click('text=No seams');
  await wait();
  await page.click('text=Split to fit bed');
  await wait();
  check('Split to fit bed finds clear seams again', (await page.evaluate(() => window.designer.project().cells.length)) === 6 && !(await page.evaluate(() => window.designer.overlay.warnings.some((w) => w.kind === 'cut-seam'))));
  await page.locator('#wall-body .wall-top').screenshot({ path: `${out}/glareshield-top.png` });
  check('glareshield top view drawn with curves and the LED channel', await page.evaluate(() => { const svg = document.querySelector('#wall-body .wall-top svg'); return !!svg && svg.querySelectorAll('polyline[stroke="#ff9f43"]').length === 2 && !!svg.querySelector('rect[fill="#ffd166"]'); }));
  await page.click('#wall-body button:has-text("Stacked ribs")');
  await wait();
  check('stacked ribs: rib parts in the project', await page.evaluate(() => window.designer.project().parts.some((p) => p.kind === 'wall-rib')));
  await page.keyboard.press('Control+z');
  await wait();
  // v0.4.0: no issues on the sample; the enclosure pane, frame parts, rotation arrows
  check('home cockpit: Issues says none', /Issues: none/.test(await page.textContent('#issues-sum')));
  const encInfo = await page.evaluate(() => { const p = window.designer.project(); return { enc: window.designer.layout.enclosure.enabled, strips: p.parts.filter((q) => q.kind === 'frame-strip').length, base: p.parts.some((q) => q.kind === 'frame-base'), turned: window.designer.overlay.tiles.filter((t) => t.fit === 'turned').length, all: window.designer.overlay.tiles.every((t) => t.fit) }; });
  check('home cockpit: enclosure with frame strips and a base, every tile fits (some turned)', encInfo.enc && encInfo.strips >= 1 && encInfo.base && encInfo.all, JSON.stringify(encInfo));
  await page.evaluate(() => { document.getElementById('enclosure-section').open = true; document.getElementById('laser-section').open = false; document.getElementById('wall-section').open = false; });
  await wait(300);
  check('Base and frame pane: side view and a strip laid flat', await page.evaluate(() => document.querySelectorAll('#enclosure-body .wall-top svg').length === 2));
  await page.locator('#enclosure-section').screenshot({ path: `${out}/enclosure-pane.png` });
  await page.screenshot({ path: `${out}/home-cockpit-enclosure-1440x760.png` });
  // exports
  await page.click('#export-btn');
  await wait(300);
  const partsText = await page.textContent('#parts-export');
  check('export: tiles and parts summary, MEASURE BEFORE CUTTING listed', /6 tiles, \d+ parts/.test(partsText) && /MEASURE BEFORE CUTTING/.test(partsText), partsText.slice(0, 160));
  check('export: no collisions on the sample, laser files not blocked', !(await page.isDisabled('#nested-btn')) && !/collision/.test(partsText));
  check('export: each part has a lock-rotation toggle', await page.locator('#parts-export input[data-lock]').count() > 20);
  const [nDl] = await Promise.all([page.waitForEvent('download'), page.click('#nested-btn')]);
  const nested = readFileSync(await nDl.path(), 'utf8');
  check('nested sheets SVG: every part on bed-sized sheets', /Sheet 1 of \d/.test(nested) && ['A1', 'C2', 'W0.1', 'W1.1', 'W4.S2'].every((id) => nested.includes(`id="${id}-outline"`)) && /<g id="CUT" fill="none" stroke="#ff0000"/.test(nested));
  const [gDl] = await Promise.all([page.waitForEvent('download'), page.click('#guide-btn')]);
  const guide = readFileSync(await gDl.path(), 'utf8');
  check('assembly guide SVG: parts list, fasteners, steps', /assembly guide/.test(guide) && />A1</.test(guide) && /M4 pan head screw/.test(guide) && /Steps/.test(guide));
  const [lDl] = await Promise.all([page.waitForEvent('download'), page.click('#laser-btn')]);
  const one = readFileSync(await lDl.path(), 'utf8');
  check('single laser SVG: slots notch the outline; estimates named in the file', /<path id="panel-outline"/.test(one) && /MEASURE BEFORE CUTTING, these sizes are estimates/.test(one));
  await page.keyboard.press('Escape');
  const gp = await context.newPage();
  await gp.setViewportSize({ width: 1056, height: 1300 });
  await gp.setContent(`<body style="margin:0;background:#fff">${guide.replace(/^<\?xml[^>]*>/, '').replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="1056"')}</body>`);
  await gp.screenshot({ path: `${out}/assembly-guide.png`, fullPage: true });
  await gp.close();
  // 3D view (three.js loads on demand)
  const before3d = await page.evaluate(() => [...performance.getEntriesByType('resource')].some((r) => r.name.includes('three.module')));
  check('three.js is not loaded until the 3D view opens', !before3d);
  await page.click('#view3d-btn');
  await page.waitForFunction(() => /Drag to turn|Could not/.test(document.getElementById('view3d-msg').textContent), null, { timeout: 30000 });
  await wait(1500);
  const msg3d = await page.textContent('#view3d-msg');
  await page.locator('#view3d-dialog').screenshot({ path: `${out}/glareshield-3d.png` });
  const lit = await page.evaluate(() => { const c = document.getElementById('view3d'); const g = document.createElement('canvas'); g.width = 120; g.height = 60; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 120, 60); const d = x.getImageData(0, 0, 120, 60).data; const set = new Set(); for (let i = 0; i < d.length; i += 4) set.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return set.size; });
  check('3D view draws the panel and glareshield', /Drag to turn/.test(msg3d) && lit > 30, `${msg3d} / ${lit} colors`);
  check('3D caption names both regions: grey behind, blue on the pilot\'s side', /Grey: room behind the panel/.test(msg3d) && /Blue: slide-in handles and levers on the pilot's side/.test(msg3d), msg3d);
  // both front corners: left-front (default) and right-front, so each side wall is seen from outside
  await page.locator('#view3d-dialog').screenshot({ path: `${out}/enclosure-3d-left.png` });
  await page.evaluate(() => { const v = window.designer.preview.view; v.yaw = -v.yaw; });
  await wait(800);
  await page.locator('#view3d-dialog').screenshot({ path: `${out}/enclosure-3d-right.png` });
  await page.keyboard.press('Escape');
  // Measure it: a measured device of yours
  await page.click('#measure-btn');
  await page.fill('#measure-dialog [name=name]', 'Test box');
  await page.fill('#measure-dialog [name=width]', '120');
  await page.fill('#measure-dialog [name=height]', '60');
  await page.fill('#measure-dialog [name=holeDiameter]', '4');
  await page.fill('#measure-dialog [name=holes]', '5, 5\n115, 5\n115, 55\n5, 55');
  await page.fill('#measure-dialog [name=openings]', 'rect 15 10 90 40 body');
  await page.fill('#measure-dialog [name=who]', 'Browser test');
  await page.click('#measure-dialog button[type=submit]');
  await wait();
  check('Measure it saves your device into Your hardware, marked measured', await page.locator('[data-device="test-box"] small.measured').count() === 1);
  const [mDl] = await Promise.all([page.waitForEvent('download'), page.click('#measure-download')]);
  const mine = JSON.parse(readFileSync(await mDl.path(), 'utf8'));
  check('Download my-panels.json carries your device', mine.devices?.some((q) => q.id === 'test-box' && q.sources.measured.kind === 'measured'));
  await page.keyboard.press('Escape');

  // ---- 10. gauge sheet
  const sheet = await context.newPage();
  await sheet.goto(new URL('test/gauge-sheet.html', base).href);
  await sheet.waitForFunction(() => window.sheetDone, null, { timeout: 20000 });
  const parts = await sheet.$$('.page');
  for (let i = 0; i < parts.length; i++) await parts[i].screenshot({ path: `${out}/gauge-sheet-${i + 1}.png` });
  check('gauge sheet drawn', parts.length >= 3);

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
