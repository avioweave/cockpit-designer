import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAUGES, LIBRARY_CATEGORY, CATEGORY_ORDER, TYPE_ALIASES, SHADOWED, gaugeList, aspectOf, fromLibrary, controlsOf,
  controlAt, applyControl,
} from '../app/catalog.js';
import { ALL_GAUGES } from '../vendor/avioweave-cockpit/src/index.js';
import { EXTRA_GAUGES } from '../src/gauges/index.js';
import { normalizeLayout } from '../app/model.js';
import { laserSVG } from '../app/svg-export.js';
import { demoState, rangesFor } from '../app/sim.js';

test('every library gauge is in the palette, in a named group', () => {
  const libTypes = ALL_GAUGES.map((g) => g.type).sort();
  assert.ok(libTypes.length >= 29);
  for (const t of libTypes) {
    assert.ok(LIBRARY_CATEGORY[t], `${t} needs a palette group in LIBRARY_CATEGORY`);
    assert.ok(CATEGORY_ORDER.includes(LIBRARY_CATEGORY[t]));
    assert.ok(fromLibrary(t), `${t} comes from the library`);
  }
  for (const t of ['pfd', 'mfd', 'hsi', 'compass', 'autopilot', 'switches', 'magnetos', 'trim', 'annunciator']) assert.ok(GAUGES[t], t);
  assert.equal(gaugeList().length, libTypes.length + EXTRA_GAUGES.length);
  assert.ok(!gaugeList().some((g) => g.category === 'Other'));
});

test('none of our gauges shares a type name with a library gauge', () => {
  assert.deepEqual(SHADOWED, []);
});

test('type aliases: every alias points at a real gauge, and old layouts load through one', () => {
  for (const [from, to] of Object.entries(TYPE_ALIASES)) {
    assert.ok(GAUGES[to.type], `${from} -> ${to.type}`);
    assert.ok(!GAUGES[from], `${from} is no longer a gauge of its own`);
  }
  // the mechanism itself, with a made-up alias
  const L = normalizeLayout({ items: [{ kind: 'gauge', type: 'old-fuel', x: 0, y: 0, w: 50, h: 50, options: { unit: 'L' } }] },
    { knownTypes: Object.keys(GAUGES), aliases: { 'old-fuel': { type: 'fuel', options: { capacity: 40, unit: 'GAL' } } } });
  assert.equal(L.items[0].type, 'fuel');
  assert.deepEqual(L.items[0].options, { capacity: 40, unit: 'L' });
});

test('rectangular library gauges report their frame shape; round ones are square', () => {
  assert.equal(aspectOf('airspeed'), 1);
  assert.ok(Math.abs(aspectOf('pfd') - 480 / 340) < 1e-9);
  assert.ok(aspectOf('switches') > 4);
  assert.equal(aspectOf('no-such-gauge'), 1);
});

test('controls: a knob click on its right half turns it up, the left half down; a switch toggles', () => {
  assert.ok(controlsOf('altimeter').length >= 1);
  const baro = controlsOf('altimeter')[0];
  // the altimeter's knob, in a 216 x 216 px box (1 px = 1 dial unit) at its middle + 5 units right
  const hit = controlAt('altimeter', 216, 216, 108 + baro.x + 5, 108 + baro.y);
  assert.equal(hit?.control.id, baro.id);
  assert.equal(hit.delta, 1);
  const up = applyControl('altimeter', hit.control, { baro: 29.92 }, { delta: 1 });
  assert.ok(up.baro > 29.92);
  const sw = controlsOf('switches').find((c) => c.id === 'master');
  assert.deepEqual(applyControl('switches', sw, { master: 0 }, { delta: 1 }), { master: 1 });
});

test('the demo turns on the glass panel: master, avionics and engine numbers are set', () => {
  const s = demoState(3, [GAUGES.pfd, GAUGES.mfd, GAUGES.autopilot]);
  assert.equal(s.master, 1);
  assert.equal(s.avionics1, 1);
  assert.ok(s.manifold > 0 && s.egt > 0 && s.volts > 20);
  assert.ok('posX' in rangesFor([]));
});

test('laser face outlines: rectangular gauges get a box, round gauges a ring', () => {
  const L = normalizeLayout({ panel: { width: 300, height: 120 }, items: [
    { id: 'g1', kind: 'gauge', type: 'switches', x: 10, y: 10, w: 200, h: 38.2 },
    { id: 'g2', kind: 'gauge', type: 'clock', x: 220, y: 10, w: 60, h: 60 },
  ] });
  const { svg } = laserSVG(L, { faceOutlines: true, isRound: (it) => it.type !== 'switches' });
  assert.match(svg, /<rect id="g1-face" x="10" y="10" width="200" height="38.2"/);
  assert.match(svg, /<circle id="g2-face"/);
});
