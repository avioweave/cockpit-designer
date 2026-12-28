import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayout, makeItem, normalizeLayout } from '../app/model.js';
import { buildProfiles } from '../app/profiles.js';
import { buildDevices, deviceGeometry, statusOf, DEVICE_PROFILES, profileFromForm, deviceProblems, sourcesUsed } from '../app/hardware.js';
import { defaultMachine, usable, fitOnBed, applyPreset, machineProblems } from '../app/machine.js';
import { collectCuts, avoidBoxes, checkClearance } from '../app/cuts.js';
import { autoSeams, tileCells, oversizeTiles, seamSegments, tileOutline } from '../app/tiling.js';
import { seamEdges, offsetPolyline, offsetPolygon, bowtieKey, SIZES, featureSpots } from '../app/joints.js';
import { buildPath, kerfPattern, wallParts, defaultWall, tabSlotSizes, pathLength } from '../app/wall.js';
import { buildProject } from '../app/parts.js';
import { partSVG, nestedSVG, assemblyGuideSVG, nest } from '../app/export-parts.js';
import { lineGap, rectOf, polyBounds, shapeGap, pointInPoly } from '../app/geom.js';
import { homeCockpit, SAMPLES } from '../app/samples.js';
import { spotU, spotDir } from '../app/joints.js';
import { laserSVG } from '../app/svg-export.js';
import { wallTopSVG, wallShape } from '../app/wall.js';

const IN = 25.4;
const profiles = buildProfiles();
const devices = buildDevices();
const ctx = (layout) => ({ profiles, devices, machine: layout.machine });

// A full-width panel: 40 x 12 in with two hardware devices and some instruments: needs splitting on any bed.
function bigPanel(over = {}) {
  const L = createLayout({ name: 'Full width', units: 'in', panel: { width: 40 * IN, height: 12 * IN, radius: 6 } });
  Object.assign(L.machine, over.machine || {});
  L.tiling.joint = over.joint || 'puzzle';
  const add = (kind, props) => { const it = makeItem(L, kind, props); L.items.push(it); return it; };
  add('device', { device: 'radio-panel', x: 20, y: 30 });
  add('device', { device: 'instrument-display', x: 330, y: 30 });
  add('device', { device: 'autopilot-panel', x: 520, y: 30 });
  add('gauge', { type: 'airspeed', x: 880, y: 30, w: 82.55, h: 82.55, profile: 'round-80' });
  add('device', { device: 'yoke', x: 560, y: 12 * IN - 150 });
  add('text', { text: 'MASTER', x: 60, y: 200, w: 40, h: 8, size: 5 });
  add('line', { x1: 20, y1: 250, x2: 980, y2: 250, width: 0.5 });     // crosses every seam
  return L;
}

test('device profiles: every number has a source; status = least-sure source', () => {
  for (const p of DEVICE_PROFILES) {
    assert.deepEqual(deviceProblems(p), [], p.id);
    for (const m of p.kind === 'slide-in' ? ['slide'] : Object.keys(p.mounts)) {
      for (const s of sourcesUsed(p, m)) assert.ok(['measured', 'published', 'estimate'].includes(s.kind), `${p.id} ${m} ${s.key}`);
    }
  }
  const fip = devices.byId['instrument-display'];
  assert.equal(statusOf(fip, 'behind'), 'published');           // traced from the maker's 1:1 drawing
  assert.equal(statusOf(fip, 'front'), 'estimate');             // the stand hinge clearance is not on the template
  assert.equal(statusOf(devices.byId.yoke, 'slide'), 'estimate');
  assert.equal(statusOf(devices.byId['hotas-throttle'], 'slide'), 'estimate');
  // the published template numbers
  assert.deepEqual(fip.holes.positions, [[4.5, 4.5], [89.5, 4.5], [89.5, 80.5], [4.5, 80.5]]);
  const radio = devices.byId['radio-panel'];
  assert.equal(radio.holes.positions[1][0] - radio.holes.positions[0][0], 274);
  assert.equal(radio.holes.positions[2][1] - radio.holes.positions[1][1], 76);
  assert.equal(devices.byId['quadrant'] ?? null, null);
  assert.equal(devices.byId['throttle-quadrant'].keepout.depth, 382);
  assert.equal(devices.byId.yoke.keepout.depth, 410);
});

test('device geometry: holes follow a quarter turn; slide-ins make an open slot', () => {
  const L = createLayout();
  const fip = makeItem(L, 'device', { device: 'instrument-display', x: 100, y: 50 });
  const g = deviceGeometry(fip, devices.byId['instrument-display']);
  assert.deepEqual(g.holes[0], { type: 'circle', cx: 104.5, cy: 54.5, r: 2.25 });
  const turned = { ...fip, rot: 90, w: fip.h, h: fip.w };
  const g2 = deviceGeometry(turned, devices.byId['instrument-display']);
  // the top-left hole (4.5, 4.5) of the face ends up 4.5 from the right edge after a clockwise quarter turn
  assert.deepEqual(g2.holes[0], { type: 'circle', cx: 100 + 85 - 4.5, cy: 54.5, r: 2.25 });
  const yoke = makeItem(L, 'device', { device: 'yoke', x: 10, y: L.panel.height - 150 });
  const gy = deviceGeometry(yoke, devices.byId.yoke);
  assert.equal(gy.slot.w, 279);
  assert.ok(gy.unverified.includes('slot depth'));
});

test('measure-it form builds a "measured" profile that loads and validates', () => {
  const p = profileFromForm({ name: 'My switch box', kind: 'faceplate', width: 150, height: 80, radius: 3, holeDiameter: 4, holes: [[5, 5], [145, 5], [145, 75], [5, 75]], openings: [{ shape: 'rect', x: 20, y: 15, w: 110, h: 50, label: 'body' }], mount: 'front', who: 'Lewis' });
  assert.deepEqual(deviceProblems(p), []);
  assert.equal(p.id, 'my-switch-box');
  assert.equal(statusOf(p, 'front'), 'measured');
  const s = profileFromForm({ name: 'My throttle', kind: 'slide-in', width: 200, height: 160, slotWidth: 190, slotDepth: 110 });
  assert.equal(statusOf(s, 'slide'), 'measured');
  const merged = buildDevices([p, { id: 'Bad', name: '' }]);
  assert.ok(merged.byId['my-switch-box']);
  assert.equal(merged.problems.length, 1);
});

test('machine: the Pro preset is the default; passthrough lifts the depth limit', () => {
  const m = defaultMachine();
  assert.equal(m.preset, 'hobby-pro');
  assert.ok(Math.abs(m.cutW - 19.5 * IN) < 1e-9 && Math.abs(m.cutH - 11 * IN) < 1e-9);
  assert.equal(usable(m).w, 19.5 * IN - 12);
  assert.equal(fitOnBed(m, 400, 600), null);
  assert.equal(fitOnBed({ ...m, passthrough: true }, 400, 1500), 'as-is');
  assert.equal(fitOnBed({ ...m, passthrough: true }, 1500, 400), 'turned');
  assert.equal(applyPreset({ ...m, passthrough: true }, 'hobby-base').passthrough, false);
  assert.match(machineProblems({ ...m, passthrough: true, thickness: 9 }).join(), /1\/4 in/);
});

test('tile splitting never cuts through a cutout or violates the web; every tile fits the bed', () => {
  for (const joint of ['backer', 'puzzle', 'bowtie', 'finger']) {
    for (const machine of [defaultMachine(), applyPreset(defaultMachine(), 'hobby-base')]) {
      const L = bigPanel({ joint, machine });
      const cuts = collectCuts(L, ctx(L));
      const { seamsX, seamsY, errors } = autoSeams(L, { machine: L.machine, joint, avoid: avoidBoxes(L, ctx(L)), cuts });
      assert.deepEqual(errors, [], `${joint} ${machine.preset}`);
      assert.ok(seamsX.length >= 1);
      for (const c of cuts) {
        for (const s of seamsX) assert.ok(lineGap(c.shape, 'x', s) >= L.machine.web - 1e-6, `${joint}: seam x=${s} vs ${c.id} ${c.label}`);
        for (const s of seamsY) assert.ok(lineGap(c.shape, 'y', s) >= L.machine.web - 1e-6, `${joint}: seam y=${s} vs ${c.id} ${c.label}`);
      }
      assert.deepEqual(oversizeTiles(L, seamsX, seamsY, machine, joint), []);
      L.tiling.seamsX = seamsX; L.tiling.seamsY = seamsY;
      const proj = buildProject(L, ctx(L));
      for (const p of proj.parts) assert.ok(p.fit, `${joint} ${machine.preset}: ${p.id} ${Math.round(p.size.w)}x${Math.round(p.size.h)} fits`);
      assert.equal(proj.warnings.filter((w) => w.kind === 'cut-seam').length, 0);
    }
  }
});

test('a device wider than the bed cannot be tiled around: the error says so', () => {
  const L = bigPanel({ machine: applyPreset(defaultMachine(), 'hobby-craft') });
  const r = autoSeams(L, { machine: L.machine, joint: 'backer', avoid: avoidBoxes(L, ctx(L)), cuts: collectCuts(L, ctx(L)) });
  assert.match(r.errors.join(), /No clear place for a seam/);
});

test('passthrough: a full-width panel lower than the cut width needs no seams at all', () => {
  const L = bigPanel({ machine: { ...defaultMachine(), passthrough: true } });
  const r = autoSeams(L, { machine: L.machine, joint: 'puzzle', avoid: avoidBoxes(L, ctx(L)), cuts: collectCuts(L, ctx(L)) });
  assert.deepEqual([r.seamsX, r.seamsY], [[], []]);
});

test('a hand-moved seam through a device is reported', () => {
  const L = bigPanel();
  const cuts = collectCuts(L, ctx(L));
  const w = checkClearance(L, cuts, { web: 6, seamsX: [100] });
  assert.ok(w.some((x) => x.kind === 'cut-seam' && x.ids.includes('d1')));
});

test('clearance: holes too close, too near an edge; a slot may touch the lower edge', () => {
  const L = createLayout({ panel: { width: 600, height: 300 } });
  L.items.push(makeItem(L, 'device', { device: 'instrument-display', x: 10, y: 10 }));
  L.items.push(makeItem(L, 'device', { device: 'instrument-display', x: 104, y: 10 }));
  L.items.push(makeItem(L, 'device', { device: 'yoke', x: 200, y: 150 }));
  const w = checkClearance(L, collectCuts(L, { profiles, devices }), { web: 6 });
  assert.ok(w.some((x) => x.kind === 'cut-cut' && x.ids.join() === 'd1,d2'));
  assert.ok(!w.some((x) => x.kind === 'cut-edge' && x.ids[0] === 'd3'), 'the slot touches the lower edge on purpose');
});

test('joint geometry mates: after the kerf burns away, both sides meet (plus the fit gap)', () => {
  const kerf = 0.2, fit = 0.1;
  for (const joint of ['puzzle', 'finger']) {
    const spots = featureSpots([[0, 300]], 30);
    const e = seamEdges(joint, 300, { spots, kerf, fit });
    const a = offsetPolyline(e.A, -kerf / 2), b = offsetPolyline(e.B, kerf / 2);    // what is left after cutting
    assert.equal(a.length, b.length);
    a.forEach((p, i) => {
      const gap = offsetPolyline(b, -fit)[i];                                          // B moved back by the fit gap
      assert.ok(Math.abs(p[0] - gap[0]) < 1e-9 && Math.abs(p[1] - gap[1]) < 1e-9, `${joint} point ${i}`);
    });
    // a finger as drawn is the nominal width plus the kerf (less the fit); its socket the nominal less the kerf
    if (joint === 'finger') {
      const fing = e.A.filter(([, v]) => v > 4).map(([u]) => u).slice(0, 2);
      assert.ok(Math.abs(fing[1] - fing[0] - (SIZES.finger.width + kerf - fit)) < 1e-9, 'finger width');
      const sock = e.B.filter(([, v]) => v > 4).map(([u]) => u).slice(0, 2);
      assert.ok(Math.abs(sock[1] - sock[0] - (SIZES.finger.width - kerf + fit)) < 1e-9, 'socket width');
    }
  }
  // bowtie: the key is drawn kerf/2 bigger all round; after cutting, key and notches are the nominal shape
  const e = seamEdges('bowtie', 200, { spots: [100], kerf, fit: 0 });
  const back = offsetPolygon(e.keys[0], -kerf / 2), nominal = bowtieKey(100);
  back.forEach((pt) => assert.ok(nominal.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 1e-9), 'key after kerf = nominal'));
  const notchA = offsetPolyline(e.A, -kerf / 2);
  for (const q of nominal.filter(([, v]) => v < 0)) assert.ok(notchA.some((pt) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 1e-9), 'A notch after kerf = key half');
  const notchB = offsetPolyline(e.B, kerf / 2);
  for (const q of nominal.filter(([, v]) => v > 0)) assert.ok(notchB.some((pt) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 1e-9), 'B notch after kerf = key half');
  // wall tab and slot
  const ts = tabSlotSizes(15, 3, 0.2, 0.1);
  assert.ok(Math.abs((ts.tab.w - 0.2) - (ts.slot.w + 0.2) + 0.1) < 1e-9);
  assert.equal(offsetPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 1).map((p) => p.map((v) => Math.round(v * 1e9) / 1e9)).sort().join(';'), [[-1, -1], [11, -1], [11, 11], [-1, 11]].sort().join(';'));
});

test('part labels are unique, and the assembly guide lists every part', () => {
  const L = bigPanel({ joint: 'backer', machine: applyPreset(defaultMachine(), 'hobby-base') });
  L.wall.enabled = true;
  const cuts = collectCuts(L, ctx(L));
  Object.assign(L.tiling, autoSeams(L, { machine: L.machine, joint: 'backer', avoid: avoidBoxes(L, ctx(L)), cuts }));
  const proj = buildProject(L, ctx(L));
  const ids = proj.parts.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, ids.join());
  assert.ok(ids.some((i) => i.startsWith('S')) && ids.some((i) => i.startsWith('W')));
  const tiles = proj.parts.filter((p) => p.kind === 'tile');
  for (const t of tiles) {
    assert.ok(t.labels.some((l) => l.text === t.id), `${t.id} engraved number`);
    assert.ok(t.labels.some((l) => /joins/.test(l.text)), `${t.id} joins arrow`);
  }
  const guide = assemblyGuideSVG(L, proj, L.machine);
  for (const id of ids) assert.ok(guide.includes(`>${id}<`), `guide lists ${id}`);
  for (const f of proj.fasteners) assert.ok(guide.includes(f.name.replace(/&/g, '&amp;')), f.name);
  // the line crossing every seam is engraved piece by piece on each tile it crosses
  assert.ok(tiles.filter((t) => t.engrave.some((e) => e.from === 'l1')).length >= 2);
});

test('kerf-bend pattern length matches the arc length', () => {
  const wall = defaultWall(1000);
  const segs = buildPath(wall.points);
  const arcs = segs.filter((g) => g.type === 'arc');
  assert.equal(arcs.length, 2);
  for (const a of arcs) assert.ok(Math.abs(a.len - a.r * a.sweep) < 1e-9);
  const { parts } = wallParts(wall, 1000, { thickness: 3 });
  const strip = parts.find((p) => p.kind === 'wall-fascia');
  assert.equal(strip.bends.length, 2);
  strip.bends.forEach((b, i) => {
    assert.ok(Math.abs(b.zone[1] - b.zone[0] - arcs[i].len) < 1e-9, 'zone = arc length');
    const slits = strip.cutLines.filter((l) => l[0][0] >= b.zone[0] - 1e-9 && l[0][0] <= b.zone[1] + 1e-9);
    const us = slits.map((l) => l[0][0]);
    assert.ok(Math.abs(Math.max(...us) - Math.min(...us) - arcs[i].len) < 1e-9, 'slits span the arc');
  });
  assert.ok(Math.abs(strip.length - pathLength(segs)) < 1e-9);
  const kp = kerfPattern(100, 50, { thickness: 3, radius: 60 });
  assert.ok(kp.pitch <= 6 && kp.pitch >= 1.5);
  // ribs mode: one rib stack per curve, layers = height / thickness
  const ribs = wallParts({ ...wall, curve: 'ribs' }, 1000, { thickness: 3 }).parts.filter((p) => p.kind === 'wall-rib');
  assert.equal(ribs.length, 2);
  assert.equal(ribs[0].qty, Math.ceil(wall.height / 3));
  // LED: a ledge part and a wire hole in the plate
  const all = wallParts(wall, 1000, { thickness: 3 }).parts;
  assert.ok(all.some((p) => p.kind === 'wall-ledge'));
  assert.ok(all.find((p) => p.kind === 'wall-plate').holes.some((h) => h.label === 'LED wire pass-through'));
});

test('export SVG units are correct: page = bed, mm or inches', () => {
  const L = bigPanel({ joint: 'puzzle' });
  const cuts = collectCuts(L, ctx(L));
  Object.assign(L.tiling, autoSeams(L, { machine: L.machine, joint: 'puzzle', avoid: avoidBoxes(L, ctx(L)), cuts }));
  const proj = buildProject(L, ctx(L));
  const tile = proj.parts.find((p) => p.kind === 'tile');
  const mm = partSVG(tile, L.machine, { units: 'mm' });
  assert.match(mm, /width="495.3mm" height="279.4mm" viewBox="0 0 495.3 279.4"/);
  const inch = partSVG(tile, L.machine, { units: 'in' });
  assert.match(inch, /width="19.5in" height="11in" viewBox="0 0 19.5 11"/);
  assert.match(mm, /<g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.025">/);
  assert.match(mm, /<g id="LABEL"/);
  const nested = nestedSVG(proj.parts, L.machine);
  assert.ok(nested.sheets.length >= 1);
  for (const p of proj.parts) assert.ok(nested.svg.includes(`id="${p.id}-outline"`), p.id);
  // every nested part lies inside its sheet's usable area
  const u = usable(L.machine);
  for (const sh of nest(proj.parts, L.machine).sheets) for (const it of sh.items) assert.ok(it.x + it.w <= u.w + 1e-6 && it.y + it.h <= u.h + 1e-6, it.part.id);
});

test('unverified profiles trigger the export warning', () => {
  const L = createLayout({ panel: { width: 400, height: 250 } });
  L.items.push(makeItem(L, 'device', { device: 'yoke', x: 50, y: 100 }));
  const proj = buildProject(L, ctx(L));
  assert.ok(proj.warnings.some((w) => w.kind === 'unverified' && /MEASURE BEFORE CUTTING/.test(w.message)));
  const L2 = createLayout({ panel: { width: 400, height: 250 } });
  L2.items.push(makeItem(L2, 'device', { device: 'radio-panel', mount: 'behind', x: 50, y: 50 }));
  assert.ok(!buildProject(L2, ctx(L2)).warnings.some((w) => w.kind === 'unverified'), 'the radio panel behind-mount is all published');
});

test('version 1 layouts still load; devices and project settings round-trip', () => {
  const old = { format: 'avioweave-cockpit-layout', version: 1, panel: { width: 300, height: 200 }, items: [{ kind: 'gauge', type: 'clock', x: 0, y: 0, w: 50, h: 50 }] };
  const L = normalizeLayout(old);
  assert.equal(L.version, 3);
  assert.equal(L.machine.preset, 'hobby-pro');
  const big = bigPanel();
  assert.deepEqual(normalizeLayout(JSON.parse(JSON.stringify(big))), big);
  assert.equal(tileCells(big, [300], [150]).map((t) => t.id).join(), 'A1,B1,A2,B2');
  const segs = seamSegments(big, [300], [], { joint: 'puzzle', cuts: [] });
  const out = tileOutline(big, tileCells(big, [300], [])[0], segs);
  assert.ok(polyBounds(out).w > 300, 'A1 carries the tabs');
  void rectOf;
});

test('no tab or key comes closer than the web to any cut (tabs point to the roomier side)', () => {
  const layouts = [homeCockpit(), bigPanel()];
  for (const base of layouts) {
    for (const joint of ['puzzle', 'finger', 'bowtie']) {
      const L = JSON.parse(JSON.stringify(base)); L.tiling.joint = joint;
      const cuts = collectCuts(L, ctx(L));
      Object.assign(L.tiling, autoSeams(L, { machine: L.machine, joint, avoid: avoidBoxes(L, ctx(L)), cuts }));
      const segs = seamSegments(L, L.tiling.seamsX, L.tiling.seamsY, { joint, cuts, web: L.machine.web });
      let n = 0;
      for (const g of segs) for (const sp of g.spots) {
        n += 1;
        const u = spotU(sp), half = joint === 'finger' ? SIZES.finger.width / 2 : SIZES.dovetail.head / 2;
        const v0 = joint === 'bowtie' ? -SIZES.bowtie.half : Math.min(0, spotDir(sp) * (joint === 'finger' ? SIZES.finger.depth : SIZES.dovetail.depth));
        const v1 = joint === 'bowtie' ? SIZES.bowtie.half : Math.max(0, spotDir(sp) * (joint === 'finger' ? SIZES.finger.depth : SIZES.dovetail.depth));
        const r = g.axis === 'x' ? { type: 'rect', x: g.s + v0, y: g.a + u - half, w: v1 - v0, h: 2 * half } : { type: 'rect', x: g.a + u - half, y: g.s + v0, w: 2 * half, h: v1 - v0 };
        for (const c of cuts) assert.ok(shapeGap(r, c.shape) >= L.machine.web - 1e-6, `${base.name} ${joint} ${g.id} spot ${Math.round(u)} vs ${c.id} ${c.label}`);
      }
      assert.ok(n > 0, `${base.name} ${joint} has joints`);
    }
  }
});

test('the home cockpit sample: three columns by two rows, every seam jointed, every part fits', () => {
  assert.equal(SAMPLES[0].id, 'home-cockpit');
  const L = homeCockpit();
  const proj = buildProject(L, ctx(L));
  assert.equal(proj.cells.length, 6);
  assert.deepEqual(proj.warnings.filter((w) => !['unverified'].includes(w.kind)), []);
  for (const g of proj.segments) assert.ok(g.spots.length >= 1, g.id);
  for (const p of proj.parts) assert.ok(p.fit, p.id);
  assert.deepEqual(proj.unverified.map((u) => u.id).sort(), ['d6', 'd7']);    // only the slide-ins' slot depths are estimates now
  assert.ok(proj.fasteners.some((f) => f.name === 'M4 pan head screw' && f.count === 20));
  assert.ok(proj.fasteners.some((f) => /M2.9/.test(f.name) && f.count === 4));
  assert.ok(proj.fasteners.some((f) => f.name === 'Plastic washer' && f.count === 8));
});

test('single-panel laser SVG: device cuts, slots notch the outline, unverified devices named in the file', () => {
  const L = createLayout({ panel: { width: 400, height: 250 } });
  L.items.push(makeItem(L, 'device', { device: 'radio-panel', x: 50, y: 20 }));
  L.items.push(makeItem(L, 'device', { device: 'yoke', x: 60, y: 100 }));
  const r = laserSVG(L, { profiles, devices });
  assert.equal((r.svg.match(/id="d1-hole-\d"/g) || []).length, 4);
  assert.match(r.svg, /<circle id="d1-hole-1" cx="54.5" cy="24.55" r="2.25"\/>/);   // holes 274 x 76 apart, centered on 283 x 85.1: 4.5 and 4.55 in
  assert.match(r.svg, /<path id="panel-outline" d="M/);
  assert.doesNotMatch(r.svg, /<rect id="panel-outline"/);
  assert.deepEqual(r.unverified.map((u) => u.id), ['d2']);
  assert.match(r.svg, /MEASURE BEFORE CUTTING, these sizes are estimates: d2 Yoke \(slot depth, front and back split\)\./);
  // the notch: the outline goes up the slot's side to the slot's top (y = 100)
  assert.match(r.svg, / 100 L/);
});

test('glareshield top view and ready-made shapes', () => {
  for (const k of ['curved', 'angled', 'arch', 'straight']) {
    const pts = wallShape(k, 1000, 110);
    assert.equal(pts[0].x, 0); assert.equal(pts.at(-1).x, 1000);
    assert.equal(Math.max(...pts.map((p) => p.z)), 110);
    const svg = wallTopSVG({ ...defaultWall(1000), points: pts, enabled: true }, 1000);
    assert.match(svg, /^<svg[^>]+role="img"/);
    assert.equal((svg.match(/stroke="#ff9f43"/g) || []).length, pts.filter((p) => p.smooth).length, `${k}: one orange curve per round point`);
  }
});

test('every hole and label of every part lies inside the part, clear of its edge (no open notches, no labels on cuts)', () => {
  const near = (pts, x, y) => {             // distance from a point to the outline
    let best = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
      best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
    }
    return best;
  };
  for (const curve of ['kerf', 'ribs']) {
    const L = homeCockpit();
    L.wall.curve = curve;
    const proj = buildProject(L, ctx(L));
    for (const p of proj.parts) {
      for (const h of p.holes) {
        const pts = h.type === 'poly' ? h.pts : h.type === 'circle' ? [[h.cx - h.r, h.cy], [h.cx + h.r, h.cy], [h.cx, h.cy - h.r], [h.cx, h.cy + h.r]] : [[h.x, h.y], [h.x + h.w, h.y], [h.x + h.w, h.y + h.h], [h.x, h.y + h.h]];
        for (const [x, y] of pts) assert.ok(pointInPoly(x, y, p.outline) && near(p.outline, x, y) > 0.9, `${curve} ${p.id}: hole ${h.label || h.type} reaches the edge at ${x.toFixed(1)},${y.toFixed(1)}`);
      }
      for (const l of p.labels) {
        const w = l.text.length * l.size * 0.6, h = l.size * 1.3;
        const box = { type: 'rect', x: l.x - w / 2, y: l.y - h / 2, w, h };
        for (const [x, y] of [[box.x, box.y], [box.x + w, box.y], [box.x + w, box.y + h], [box.x, box.y + h]]) assert.ok(pointInPoly(x, y, p.outline), `${curve} ${p.id}: label "${l.text}" sticks out`);
        for (const hole of p.holes) if (hole.type !== 'poly') assert.ok(shapeGap(hole, box) > 1, `${curve} ${p.id}: label "${l.text}" on a hole`);
        for (const c of p.cutLines) assert.ok(shapeGap({ type: 'rect', ...polyBounds(c) }, box) > 1, `${curve} ${p.id}: label "${l.text}" on a slit`);
      }
    }
  }
});
