import test from 'node:test';
import assert from 'node:assert/strict';
import { laserSVG, CUT_COLOR, ENGRAVE_COLOR } from '../app/svg-export.js';
import { normalizeLayout } from '../app/model.js';
import { buildProfiles, STANDARD_PROFILES, physicalGeometry, profileProblems, squarePattern } from '../app/profiles.js';

// A small known layout: one physical 3 1/8 in instrument, one screen-only gauge, text, a line and a cut rectangle.
const KNOWN = normalizeLayout({
  name: 'Test panel', units: 'mm',
  panel: { width: 200, height: 100, radius: 0 },
  items: [
    { id: 'g1', kind: 'gauge', type: 'clock', x: 10, y: 10, w: 82.55, h: 82.55, profile: 'round-80' },
    { id: 'g2', kind: 'gauge', type: 'altimeter', x: 110, y: 10, w: 60, h: 60 },
    { id: 't1', kind: 'text', text: 'FUEL & OIL <1>', x: 110, y: 75, w: 60, h: 8, size: 5, align: 'center' },
    { id: 'l1', kind: 'line', x1: 10, y1: 95, x2: 190, y2: 95, width: 0.5 },
    { id: 'r1', kind: 'rect', x: 180, y: 10, w: 12, h: 20, radius: 1, layer: 'cut' },
  ],
});

// Written by hand from the profile numbers (3.125 in hole, #8 holes on a 3.5 in circle), not copied from output.
const EXPECTED_MM = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="200mm" height="100mm" viewBox="0 0 200 100">
  <title>Test panel</title>
  <desc>AvioWeave Cockpit Designer laser file. Units: millimeters (1 user unit = 1 mm). Red hairlines = CUT. Black = ENGRAVE. Verify instrument cutouts and screw holes against your parts before cutting.</desc>
  <g id="ENGRAVE" fill="none" stroke="#000000" stroke-width="0.25">
    <text id="t1" x="140" y="79" font-family="sans-serif" font-size="5" text-anchor="middle" dominant-baseline="central" fill="#000000" stroke="none">FUEL &amp; OIL &lt;1&gt;</text>
    <line id="l1" x1="10" y1="95" x2="190" y2="95" stroke-width="0.5" stroke-linecap="round"/>
  </g>
  <g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.025">
    <circle id="g1-cutout" cx="51.275" cy="51.275" r="39.688"/>
    <circle id="g1-hole-1" cx="19.844" cy="19.844" r="2.159"/>
    <circle id="g1-hole-2" cx="82.706" cy="19.844" r="2.159"/>
    <circle id="g1-hole-3" cx="82.706" cy="82.706" r="2.159"/>
    <circle id="g1-hole-4" cx="19.844" cy="82.706" r="2.159"/>
    <rect id="r1" x="180" y="10" width="12" height="20" rx="1"/>
    <rect id="panel-outline" x="0" y="0" width="200" height="100"/>
  </g>
</svg>
`;

const attrs = (svg, tag) => [...svg.matchAll(new RegExp(`<${tag} ([^>]*)/?>`, 'g'))].map((m) => Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));
const group = (svg, id) => svg.split(`<g id="${id}"`)[1].split('</g>')[0];

test('a known layout gives exactly the expected millimeter file', () => {
  const { svg, warnings, counts } = laserSVG(KNOWN, { units: 'mm' });
  assert.equal(svg, EXPECTED_MM);
  assert.deepEqual(warnings, [{ id: 'g2', type: 'altimeter', reason: 'no physical profile' }]);
  assert.deepEqual(counts, { cut: 7, engrave: 2 });
});

test('the same layout in inches: units on width/height, viewBox in inches, same physical positions', () => {
  const { svg } = laserSVG(KNOWN, { units: 'in' });
  const root = attrs(svg, 'svg')[0];
  assert.equal(root.width, '7.874in');
  assert.equal(root.height, '3.937in');
  assert.equal(root.viewBox, '0 0 7.874 3.937');
  const circles = attrs(svg, 'circle');
  const cut = circles.find((c) => c.id === 'g1-cutout');
  assert.equal(cut.r, '1.5625');                     // 3.125 in hole
  const c = 51.275 / 25.4;
  const off = 1.75 * Math.SQRT1_2;                    // #8 holes on a 3.5 in circle, at 45 degrees
  const holes = circles.filter((q) => q.id.startsWith('g1-hole'));
  assert.equal(holes.length, 4);
  const want = [[-off, -off], [off, -off], [off, off], [-off, off]];
  holes.forEach((h, i) => {
    assert.ok(Math.abs(Number(h.cx) - (c + want[i][0])) < 6e-5, `hole ${i + 1} x`);
    assert.ok(Math.abs(Number(h.cy) - (c + want[i][1])) < 6e-5, `hole ${i + 1} y`);
    assert.equal(h.r, '0.085');                       // 0.170 in clearance hole
  });
  assert.match(svg, /<g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.001">/);
});

test('layers: cut shapes are red hairlines, engraving is black, panel outline is cut last', () => {
  const { svg } = laserSVG(KNOWN);
  assert.equal(CUT_COLOR, '#ff0000');
  assert.equal(ENGRAVE_COLOR, '#000000');
  const cut = group(svg, 'CUT'), engrave = group(svg, 'ENGRAVE');
  assert.match(cut, /^ fill="none" stroke="#ff0000"/);
  assert.match(engrave, /^ fill="none" stroke="#000000"/);
  assert.ok(!/<text|<line/.test(cut), 'no text or lines in CUT');
  assert.ok(!/circle/.test(engrave), 'no cutouts in ENGRAVE');
  assert.ok(cut.trim().split('\n').at(-1).includes('panel-outline'));
  assert.ok(svg.indexOf('id="ENGRAVE"') < svg.indexOf('id="CUT"'), 'engrave before cut');
});

test('face outlines: screen-only gauges get an engraved circle, physical ones an engraved bezel square', () => {
  const { svg } = laserSVG(KNOWN, { faceOutlines: true });
  const engrave = group(svg, 'ENGRAVE');
  assert.match(engrave, /<circle id="g2-face" cx="140" cy="40" r="27.778"/);   // 30 * 100/108
  assert.match(engrave, /<rect id="g1-bezel" x="10" y="10" width="82.55" height="82.55"/);
});

test('rotation turns screw holes with the instrument', () => {
  const extra = [{ id: 'odd', name: 'Odd test part', units: 'mm', bezel: { shape: 'rect', width: 40, height: 20 }, cutout: { shape: 'rect', width: 30, height: 10, radius: 2 }, holes: { diameter: 3, positions: [[15, 0]] } }];
  const profiles = buildProfiles(extra);
  assert.deepEqual(profiles.problems, []);
  const it = { x: 0, y: 0, w: 40, h: 20, rot: 0 };
  assert.deepEqual(physicalGeometry(it, profiles.byId.odd).holes, [{ cx: 35, cy: 10, r: 1.5 }]);
  const turned = { x: 10, y: -10, w: 20, h: 40, rot: 90 };       // same center (20, 10), a quarter turn
  const g = physicalGeometry(turned, profiles.byId.odd);
  assert.deepEqual(g.holes, [{ cx: 20, cy: 25, r: 1.5 }]);
  assert.deepEqual(g.cutout, { shape: 'rect', x: 15, y: -5, w: 10, h: 30, r: 2 });
});

test('custom rectangle profile cuts the item box with inset, corner radius and optional corner screws', () => {
  const p = STANDARD_PROFILES.find((q) => q.id === 'rect-custom');
  const g = physicalGeometry({ x: 10, y: 20, w: 50, h: 30, rot: 0, cutout: { inset: 2, radius: 1.5, holeDiameter: 3, holeOffset: 4 } }, p);
  assert.deepEqual(g.cutout, { shape: 'rect', x: 12, y: 22, w: 46, h: 26, r: 1.5 });
  assert.deepEqual(g.holes.map((h) => [h.cx, h.cy]), [[14, 24], [56, 24], [56, 46], [14, 46]]);
});

test('unknown profile ids are warned about, not cut', () => {
  const L = normalizeLayout({ panel: { width: 100, height: 100 }, items: [{ id: 'g1', kind: 'gauge', type: 'clock', x: 0, y: 0, w: 50, h: 50, profile: 'nope' }] });
  const { svg, warnings } = laserSVG(L);
  assert.equal(warnings[0].reason, 'unknown profile "nope"');
  assert.ok(!svg.includes('g1-cutout'));
});

test('standard profiles match their public sources and are marked verify', () => {
  const r80 = STANDARD_PROFILES.find((p) => p.id === 'round-80');
  const r57 = STANDARD_PROFILES.find((p) => p.id === 'round-57');
  assert.equal(r80.cutout.diameter, 3.125); assert.equal(r80.bezel.size, 3.25); assert.equal(r80.holes.diameter, 0.17);
  assert.equal(r57.cutout.diameter, 2.25); assert.equal(r57.bezel.size, 2.375);
  assert.deepEqual(r80.holes.positions, squarePattern(3.5));
  for (const p of STANDARD_PROFILES) {
    assert.ok(p.verify, `${p.id} verify`);
    assert.deepEqual(profileProblems(p), [], p.id);
    assert.match(p.note, /[Vv]erify/);
  }
  assert.ok(r80.sources.every((s) => /^https:\/\//.test(s.url)));
});

test('bad extra profiles are skipped with a plain reason', () => {
  const { problems, byId } = buildProfiles([{ id: 'Bad Id', name: '', units: 'ft', bezel: {}, cutout: { shape: 'circle' } }]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /id:.*units:.*cutout.diameter/);
  assert.ok(!byId['Bad Id']);
});
