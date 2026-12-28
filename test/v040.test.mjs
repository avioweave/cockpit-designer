import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayout, makeItem, normalizeLayout } from '../app/model.js';
import { buildProfiles } from '../app/profiles.js';
import { buildDevices, deviceGeometry, earOpening, earRadius, statusOf, defaultMount, DEVICE_PROFILES } from '../app/hardware.js';
import { defaultMachine, applyPreset, usable } from '../app/machine.js';
import { collectCuts, avoidBoxes } from '../app/cuts.js';
import { autoSeams, tileCells } from '../app/tiling.js';
import { buildProject } from '../app/parts.js';
import { partSVG, nest, nestedSVG, assemblyGuideSVG, turnPart } from '../app/export-parts.js';
import { collisions, volumes, placeRibs } from '../app/collide.js';
import { defaultEnclosure, enclosureParts, framePath, fingerProfile, slantU, cornerRadii, panelTabs } from '../app/enclosure.js';
import { offsetPolyline } from '../app/joints.js';
import { laserSVG } from '../app/svg-export.js';
import { homeCockpit } from '../app/samples.js';
import { polyEdgeDist, pointInPoly, polyBounds } from '../app/geom.js';

const profiles = buildProfiles();
const devices = buildDevices();
const ctx = (L) => ({ profiles, devices, machine: L.machine });
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// ---------- 1. rotation when splitting and nesting

test('rotation: a 500 x 300 mm panel needs 4 tiles as drawn, 2 when tiles may turn', () => {
  // the cut area less margins is 483.3 x 267.4: 300 mm is too tall as drawn (two rows, and 500 > 483 so two
  // columns), but turned a quarter each 250 x 300 half lies 300 along the 483 width and 250 along the 267 depth
  const L = createLayout({ panel: { width: 500, height: 300 } });
  const plain = autoSeams(L, { machine: L.machine, joint: 'backer', allowRotate: false });
  const turned = autoSeams(L, { machine: L.machine, joint: 'backer' });
  assert.equal(plain.tiles, 4);
  assert.equal(turned.tiles, 2);
  assert.deepEqual(turned.seamsY, []);
  L.tiling.seamsX = turned.seamsX; L.tiling.seamsY = turned.seamsY;
  const proj = buildProject(L, ctx(L));
  for (const p of proj.parts) assert.ok(p.fit, `${p.id} fits`);
  assert.ok(proj.parts.filter((p) => p.kind === 'tile').every((p) => p.fit === 'turned'));
});

test('rotation: ties go to the shorter seams; passthrough needs no seam for a long panel', () => {
  const L = createLayout({ panel: { width: 900, height: 200 } });
  const r = autoSeams(L, { machine: L.machine, joint: 'backer' });
  assert.equal(r.tiles, 2);
  assert.equal(r.seamLength, 200);                  // one short vertical seam, not a long horizontal one
  const pt = autoSeams(L, { machine: { ...L.machine, passthrough: true }, joint: 'backer' });
  assert.equal(pt.tiles, 1);
});

test('rotation: every part of the full-width sample fits after rotation, and the splitter honors the web', () => {
  const L = homeCockpit();
  const proj = buildProject(L, ctx(L));
  for (const p of proj.parts) assert.ok(p.fit, `${p.id} ${Math.round(p.size.w)} x ${Math.round(p.size.h)}`);
  assert.equal(proj.warnings.filter((w) => w.kind === 'cut-seam' || w.kind === 'fit').length, 0);
  const u = usable(L.machine);
  for (const sh of nest(proj.parts, L.machine).sheets) for (const it of sh.items) assert.ok(it.x + it.w <= u.w + 1e-6 && it.y + it.h <= u.h + 1e-6, it.part.id);
});

test('rotation: text and labels turn with a turned part, so they read the same way on the wood', () => {
  const L = createLayout({ panel: { width: 250, height: 300 } });   // fits only turned
  L.items.push(makeItem(L, 'text', { text: 'FUEL', x: 50, y: 100, w: 60, h: 10, size: 6 }));
  const proj = buildProject(L, ctx(L));
  const p = proj.parts[0];
  assert.equal(p.fit, 'turned');
  const svg = partSVG(p, L.machine);
  const m = /<text x="([\d.]+)" y="([\d.]+)"[^>]*transform="rotate\(90 ([\d.]+) ([\d.]+)\)"[^>]*>FUEL<\/text>/.exec(svg);
  assert.ok(m, 'FUEL is rotated 90 degrees about its own anchor');
  assert.equal(m[1], m[3]); assert.equal(m[2], m[4]);
  // the anchor lands where the turn puts it: (x, y) -> (margin + h - y, margin + x)
  assert.ok(near(Number(m[1]), 6 + 300 - 105, 1e-3) && near(Number(m[2]), 6 + 80, 1e-3), `${m[1]}, ${m[2]}`);
  assert.match(svg, /<text[^>]*transform="rotate\(90[^>]*>\u2194 feed<\/text>/, 'the feed arrow label turns too');
  // a locked part is never turned: here it cannot fit, and says so
  L.tiling.locked = ['P1'];
  const locked = buildProject(L, ctx(L));
  assert.equal(locked.parts[0].fit, null);
  assert.ok(locked.warnings.some((w) => /rotation locked/.test(w.message)));
});

test('nesting: turning parts packs fewer sheets than keeping them as drawn (known case)', () => {
  const m = defaultMachine();                                       // usable 483.3 x 267.4
  const part = (id, w, h, locked = false) => ({ id, name: id, qty: 1, size: { w, h }, outline: [[0, 0], [w, 0], [w, h], [0, h]], holes: [], cutLines: [], labels: [], fit: 'as-is', locked });
  // three 260 x 120 parts: as drawn only one fits across (260 + 4 + 260 > 483), two rows deep -> 2 per sheet ->
  // 2 sheets; turned they are 120 wide x 260 deep: three across (3 x 124 < 483) -> 1 sheet
  const parts = Array.from({ length: 3 }, (_, i) => part(`P${i}`, 260, 120));
  assert.equal(nest(parts.map((p) => ({ ...p, locked: true })), m).sheets.length, 2);
  const free = nest(parts, m);
  assert.equal(free.sheets.length, 1);
  assert.ok(free.sheets[0].items.every((it) => it.rot === 90));
  // half turns never change a box: turnPart keeps w, h; a quarter swaps them
  const p = part('X', 100, 40);
  assert.deepEqual([turnPart(p, 180).w, turnPart(p, 180).h], [100, 40]);
  assert.deepEqual([turnPart(p, 270).w, turnPart(p, 270).h], [40, 100]);
  assert.deepEqual(turnPart(p, 180).tf(0, 0), [100, 40]);
});

test('passthrough: sheets and parts say which way the material feeds', () => {
  const L = homeCockpit();
  L.machine.passthrough = true;
  const proj = buildProject(L, ctx(L));
  assert.ok(proj.parts.some((p) => p.labels.some((l) => /feed \(passthrough\)/.test(l.text))));
  assert.match(nestedSVG(proj.parts, L.machine).svg, /passthrough feed/);
  assert.match(partSVG(proj.parts[0], L.machine), /Passthrough: feed the material in from the bottom of the page/);
});

// ---------- 2. device bodies and collisions

test('collision: the yoke under an instrument is an error; moving it clears it', () => {
  const L = createLayout({ panel: { width: 700, height: 300 } });
  L.items.push(makeItem(L, 'gauge', { type: 'airspeed', x: 60, y: 30, w: 82.55, h: 82.55, profile: 'round-80' }));
  const yoke = makeItem(L, 'device', { device: 'yoke', x: 20, y: 150 });
  yoke.y = L.panel.height - yoke.h;
  L.items.push(yoke);
  let issues = collisions(L, { profiles, devices });
  assert.ok(issues.some((q) => q.level === 'error' && q.ids.includes('g1') && q.ids.includes('d1')), JSON.stringify(issues));
  // the body stands on the table: 208 mm tall, so it reaches up to y = 300 - 208 = 92, over the gauge (to 112)
  const body = volumes(L, { profiles, devices }).find((v) => v.kind === 'body');
  assert.ok(near(body.rect.y, 92) && near(body.rect.w, 273) && near(body.rect.h, 208));
  yoke.x = 380;
  issues = collisions(L, { profiles, devices });
  assert.deepEqual(issues.filter((q) => q.level === 'error'), []);
});

test('slide-in bodies: housing behind and under the panel (no taller than the slot), handles on the pilot\'s side', () => {
  for (const [id, total] of [['yoke', 410], ['throttle-quadrant', 382]]) {
    const p = devices.byId[id];
    const L = createLayout({ panel: { width: 700, height: 300 } });
    const it = makeItem(L, 'device', { device: id, x: 100, y: 0 });
    it.y = 300 - it.h;
    L.items.push(it);
    const g = deviceGeometry(it, p);
    // the maker's overall depth is split, most of it behind (the housing), the rest out toward the pilot
    assert.equal(g.body.depthFront + g.body.depthBehind, total, id);
    assert.ok(g.body.depthBehind > g.body.depthFront, `${id}: the housing is the bigger part`);
    // the housing goes through the slot: inside it, standing on the panel's lower edge
    assert.ok(g.housing.h <= it.h && near(g.housing.y + g.housing.h, 300) && g.housing.depth === g.body.depthBehind, id);
    // the split is an estimate, so every export names it
    assert.ok(g.unverified.includes('front and back split'), id);
    assert.equal(p.sources[p.body.splitSrc].kind, 'estimate');
    const v = volumes(L, { profiles, devices });
    const body = v.find((q) => q.kind === 'body'), hs = v.find((q) => q.kind === 'housing');
    assert.ok(body.front > 0 && body.behind === 0 && hs.front === 0 && hs.behind > 0, id);
    // a back rib through the housing collides; the rib placer steps round it
    L.enclosure = { ...defaultEnclosure(), enabled: true, depth: 130, back: 'ribs' };
    const issues = collisions(L, { profiles, devices, ribs: [200] });
    assert.ok(issues.some((q) => q.ids.includes('enclosure') && /housing behind the panel/.test(q.message)), JSON.stringify(issues));
    L.tiling.seamsX = [200];
    const xs = placeRibs(L, { profiles, devices }).xs;
    assert.ok(xs.every((x) => x < hs.rect.x - 4 || x > hs.rect.x + hs.rect.w + 4), `${id}: ribs ${xs}`);
  }
});

test('collision: device keep-outs, the glareshield and the enclosure', () => {
  const L = createLayout({ panel: { width: 700, height: 300 } });
  const a = makeItem(L, 'device', { device: 'radio-panel', x: 20, y: 20 });
  L.items.push(a);
  const b = makeItem(L, 'device', { device: 'radio-panel', x: 20, y: 110 });   // keep-outs 80 tall around each face
  L.items.push(b);
  assert.deepEqual(collisions(L, { profiles, devices }).filter((q) => q.level === 'error'), []);
  b.y = 60;                                                                    // faces and bodies now overlap
  assert.ok(collisions(L, { profiles, devices }).some((q) => q.ids.join() === 'd1,d2'));
  b.y = 160;
  // a yoke whose body reaches into the glareshield
  const L2 = createLayout({ panel: { width: 700, height: 220 } });
  const y2 = makeItem(L2, 'device', { device: 'yoke', x: 200, y: 70 });
  L2.items.push(y2);
  L2.wall = { ...L2.wall, enabled: true };
  assert.ok(collisions(L2, { profiles, devices }).some((q) => q.ids.includes('glareshield')));
  // a deep keep-out through the back brace (walls 94 mm deep inside, the radio needs 100)
  const L3 = createLayout({ panel: { width: 700, height: 300 } });
  L3.items.push(makeItem(L3, 'device', { device: 'radio-panel', x: 20, y: 20 }));
  L3.enclosure = { ...defaultEnclosure(), enabled: true, depth: 100, setback: 6, back: 'brace' };
  assert.ok(collisions(L3, { profiles, devices }).some((q) => q.ids.includes('enclosure') && /back brace/.test(q.message)));
  L3.enclosure.depth = 130;
  assert.deepEqual(collisions(L3, { profiles, devices }).filter((q) => q.level === 'error'), []);
});

test('the full-width sample has no collisions, and the project carries the bodies for the guide', () => {
  const L = homeCockpit();
  const proj = buildProject(L, ctx(L));
  assert.deepEqual(proj.issues, []);
  assert.equal(proj.bodies.length, 2);
  for (const b of proj.bodies) assert.ok(b.rect.y > 26 + 85.1, `${b.id} body clears the top row`);
});

// ---------- 3. open face with screw ears; the knob controller

test('screw ears: hole centers match the template, one closed outline, the minimum web held', () => {
  for (const id of ['instrument-display', 'radio-panel', 'autopilot-panel', 'switch-panel']) {
    const p = devices.byId[id];
    assert.equal(defaultMount(p), 'open', `${id} defaults to the open face`);
    assert.equal(statusOf(p, 'open'), 'published');
    const it = { x: 100, y: 50, w: p.outline.w, h: p.outline.h, rot: 0, mount: 'open' };
    const g = deviceGeometry(it, p, { web: 6 });
    assert.equal(g.cuts.length, 1, 'one opening');
    const pts = g.cuts[0].shape.pts;
    // centers: the template's screw positions, moved to the item
    assert.deepEqual(g.holes.map((h) => [h.cx, h.cy]), p.holes.positions.map(([x, y]) => [100 + x, 50 + y]));
    assert.ok(g.holes.every((h) => near(h.r, 2.25)), 'M4 clearance 4.5 mm');
    // one simple closed path: no two edges cross
    const segs = pts.map((q, i) => [q, pts[(i + 1) % pts.length]]);
    const cross = (a, b, c, d) => { const o = (p1, p2, p3) => Math.sign((p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
    for (let i = 0; i < segs.length; i++) for (let j = i + 2; j < segs.length; j++) {
      if (i === 0 && j === segs.length - 1) continue;
      assert.ok(!cross(...segs[i], ...segs[j]), `${id}: edges ${i} and ${j} cross`);
    }
    // the ear ring: at least one web of wood between each hole and the opening's edge
    const R = earRadius({}, 6);
    assert.ok(near(R, 2.25 + 6), 'auto radius = hole radius + web (larger than 2.5 x)');
    for (const h of g.holes) {
      assert.ok(!pointInPoly(h.cx, h.cy, pts), 'the hole sits on wood, outside the opening');
      assert.ok(polyEdgeDist(pts, h.cx, h.cy) >= h.r + 6 - 0.05, `${id}: web round hole ${polyEdgeDist(pts, h.cx, h.cy) - h.r}`);
    }
    // the opening covers the whole face plus the margin
    const b = polyBounds(pts);
    assert.ok(near(b.x, 99) && near(b.y, 49) && near(b.w, p.outline.w + 2) && near(b.h, p.outline.h + 2));
  }
  // a smaller ear the user asks for is raised back to keep the web
  assert.ok(near(earRadius({ r: 4 }, 6), 8.25));
  // a screw far from any edge gets a tongue from the nearest edge, still one outline
  const op = earOpening(200, 100, [[100, 50]], 8, 1);
  assert.deepEqual(op.problems, []);
  assert.ok(polyEdgeDist(op.pts, 100, 50) >= 8 - 0.05 && !pointInPoly(100, 50, op.pts));
});

test('screw ears in the laser SVG: one path per opening, holes at the ear centers', () => {
  const L = createLayout({ panel: { width: 400, height: 150 } });
  L.items.push(makeItem(L, 'device', { device: 'radio-panel', x: 50, y: 30 }));
  const svg = laserSVG(L, { profiles, devices }).svg;
  assert.equal((svg.match(/<path id="d1-cut-1" d="M/g) || []).length, 1);
  assert.equal((svg.match(/id="d1-cut-/g) || []).length, 1);
  assert.match(svg, /<circle id="d1-hole-1" cx="54.5" cy="34.55" r="2.25"\/>/);
});

test('single knob controller: maker\'s drawing for the screws, estimates hatched for the knob hole', () => {
  const p = devices.byId['single-knob'];
  assert.equal(p.name, 'Single knob controller');
  assert.equal(defaultMount(p), 'surface');
  assert.equal(statusOf(p, 'surface'), 'published');
  assert.equal(statusOf(p, 'behind'), 'estimate');
  const [a, b, c] = p.holes.positions;
  assert.ok(near(b[0] - a[0], 15.57) && near(c[1] - b[1], 54.88));
  assert.ok(/docs\.siminnovations\.com/.test(p.sources.tplKnob.url));
  const brand = new URL(p.sources.tplKnob.url).pathname.split('/')[1];   // the product name, only in the link
  for (const s of Object.values(p.sources)) assert.ok(!s.title.toLowerCase().includes(brand), 'no brand in the titles shown');
  const g = deviceGeometry({ x: 0, y: 0, w: p.outline.w, h: p.outline.h, mount: 'behind' }, p);
  assert.equal(g.cuts[0].shape.type, 'circle');
  assert.ok(near(g.holes[0].r, 1.6), 'behind: 3.2 mm clearance holes');
  assert.ok(g.unverified.length > 0);
});

// ---------- 4. the enclosure

const encLayout = (over = {}) => {
  const L = createLayout({ panel: { width: 800, height: 300 } });
  L.enclosure = { ...defaultEnclosure(), enabled: true, ...over };
  return L;
};

test("enclosure: each hinge strip's bend zone is exactly the arc length (centerline radius x angle)", () => {
  const t = 3.175;
  const L = encLayout({ bottom: 'none', corners: [{ style: 'round', r: 40 }, { style: 'round', r: 60 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }] });
  const r = enclosureParts(L, { thickness: t });
  const strip = r.parts.find((p) => p.kind === 'frame-strip');
  assert.equal(strip.bends.length, 2);
  for (const [i, rad] of [[0, 40], [1, 60]]) {
    const b = strip.bends[i];
    const arc = (rad + t / 2) * Math.PI / 2;
    assert.ok(near(b.arc, arc) && near(b.zone[1] - b.zone[0], arc), `corner ${i}`);
    const us = strip.cutLines.filter((l) => l[0][0] >= b.zone[0] - 1e-9 && l[0][0] <= b.zone[1] + 1e-9).map((l) => l[0][0]);
    assert.ok(near(Math.max(...us) - Math.min(...us), arc), 'slits span the whole arc');
  }
  // the strip is as long as its path (side, corner, top, corner, side), its ends open
  const len = framePath(L, t).filter((g) => g.type !== 'break').reduce((s, g) => s + g.len, 0);
  assert.ok(near(strip.length, len, 1e-6), `${strip.length} vs ${len}`);
  assert.deepEqual(cornerRadii(L), [40, 60, 0, 0]);
});

test('enclosure: finger joints at hard corners mate after the kerf (with the fit gap)', () => {
  const t = 3.175, D = 100, kerf = 0.2, fit = 0.1, comp = kerf / 2 - fit / 2;
  const A = fingerProfile(500, D, t, { side: 'end', own: 'even', comp });
  const B = fingerProfile(0, D, t, { side: 'start', own: 'odd', comp });
  assert.equal(A.fingers % 2, 1);
  // what is left after the beam: the drawn line moved back by kerf/2 -> the nominal plus the fit
  const leftA = offsetPolyline(A.drawn, kerf / 2), leftB = offsetPolyline(B.drawn, -kerf / 2);
  const nomA = offsetPolyline(A.nominal, fit / 2), nomB = offsetPolyline(B.nominal, -fit / 2);
  leftA.forEach((p, i) => assert.ok(near(p[0], nomA[i][0], 1e-9) && near(p[1], nomA[i][1], 1e-9), `A ${i}`));
  leftB.forEach((p, i) => assert.ok(near(p[0], nomB[i][0], 1e-9) && near(p[1], nomB[i][1], 1e-9), `B ${i}`));
  // nominal fingers interleave: where A sticks out (u = 500), B is recessed (u = t from its start), and back
  for (let i = 0; i < A.fingers; i++) {
    const v = (i + 0.5) * A.width;
    const aOut = A.nominal.find((q, k) => k % 2 === 0 && q[1] <= v && A.nominal[k + 1]?.[1] >= v)[0] === 500;
    const bOut = B.nominal.find((q, k) => k % 2 === 0 && q[1] <= v && B.nominal[k + 1]?.[1] >= v)[0] === 0;
    assert.notEqual(aOut, bOut, `segment ${i}`);
  }
  // a hard corner in a real enclosure: the two strips carry complementary ends
  const L = encLayout({ corners: [{ style: 'hard', r: 0 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }] });
  const parts = enclosureParts(L, { thickness: t, kerf, fit }).parts.filter((p) => p.kind === 'frame-strip');
  assert.equal(parts.length, 3);                    // left, top, right (no bottom lip with a base)
  const byEdge = Object.fromEntries(parts.map((p) => [p.edges.join('+'), [p.startKind, p.endKind]]));
  assert.deepEqual(byEdge, { left: ['open', 'hard'], top: ['hard', 'hard'], right: ['hard', 'open'] });
});

test("enclosure: tilt slants the walls' lower ends; panel tabs line up with wall slots", () => {
  const t = 3.175;
  const L = encLayout({ tilt: 12, corners: [{ style: 'hard', r: 0 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }] });
  const r = enclosureParts(L, { thickness: t });
  const left = r.parts.find((p) => p.edges?.[0] === 'left');
  // the lower end runs from (0, v=0) to (D tan, v=D) after the shift: its u grows by D x tan(tilt)
  const lowPts = left.outline.filter(([u]) => u < 40);
  const du = Math.max(...lowPts.filter(([, v]) => near(v, 100, 1e-6)).map(([u]) => u)) - Math.min(...lowPts.filter(([, v]) => near(v, 0, 1e-6)).map(([u]) => u));
  assert.ok(near(du, slantU(100, 6, 12) - slantU(0, 6, 12), 1e-6), `${du}`);
  // tabs: every panel edge tab has one slot in a wall (or the base)
  const tabs = panelTabs(L, { thickness: t });
  const slotCount = r.parts.flatMap((p) => p.holes).filter((h) => h.label === 'panel tab slot').length;
  assert.equal(slotCount, tabs.length);
});

test('enclosure: every enclosure part fits the bed after splitting, and the guide lists every part in build order', () => {
  const L = homeCockpit();
  const proj = buildProject(L, ctx(L));
  const enc = proj.parts.filter((p) => p.id.startsWith('E'));
  assert.ok(enc.some((p) => p.kind === 'frame-strip') && enc.some((p) => p.kind === 'frame-base') && enc.some((p) => p.kind === 'frame-brace'));
  for (const p of enc) assert.ok(p.fit, `${p.id} fits`);
  const guide = assemblyGuideSVG(L, proj, L.machine);
  for (const p of proj.parts) assert.ok(guide.includes(`>${p.id}<`), `guide lists ${p.id}`);
  const at = (s) => guide.indexOf(s);
  assert.ok(at('Base: ') < at('Walls: ') && at('Walls: ') < at('Panel: ') && at('Panel: ') < at('Glareshield: '), 'steps in order');
  // the panel tiles carry the enclosure tabs (they stick out of the outer edges)
  const a1 = proj.parts.find((p) => p.id === 'A1');
  assert.ok(a1.size.w > a1.cell.w + 3, 'A1 grows by its left-edge tabs and joint');
});

test('layouts with an enclosure, locks and ear settings round-trip (format 3); version 2 files load', () => {
  const L = homeCockpit();
  L.tiling.locked = ['A1'];
  L.items.find((i) => i.device === 'radio-panel').ears = { r: 9, hole: 4.5, margin: 1.5 };
  assert.deepEqual(normalizeLayout(JSON.parse(JSON.stringify(L))), L);
  const v2 = JSON.parse(JSON.stringify(L)); v2.version = 2; delete v2.enclosure; delete v2.tiling.locked;
  v2.items.find((i) => i.device === 'radio-panel').mount = 'front';
  const back = normalizeLayout(v2);
  assert.equal(back.enclosure.enabled, false);
  assert.equal(back.items.find((i) => i.device === 'radio-panel').mount, 'front', 'an old mount stays as saved');
  assert.deepEqual(back.tiling.locked, []);
});
