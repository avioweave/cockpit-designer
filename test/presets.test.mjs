import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLES, vehicleLayout } from '../app/vehicles.js';
import { normalizeLayout, overlaps, bbox } from '../app/model.js';
import { gaugeTypes, GAUGES, aspectOf } from '../app/catalog.js';
import { PRESETS } from '../vendor/avioweave-cockpit/src/index.js';
import { buildProfiles, bezelSizeMM } from '../app/profiles.js';
import { laserSVG } from '../app/svg-export.js';

const IN = 25.4;
const REQUIRED = ['classic-trainer', 'glass-trainer', 'helicopter', 'vtol', 'blimp', 'balloon', 'paraglider', 'steamboat', 'car',
  'truck-rv', 'diesel-locomotive', 'steam-locomotive', 'holiday-sleigh', 'rc-submarine', 'quadcopter'];

test('every requested vehicle has a preset', () => {
  assert.deepEqual(VEHICLES.map((v) => v.id), REQUIRED);
  for (const v of VEHICLES) assert.ok(v.about && v.about.length > 30, `${v.id} has an about`);
});

for (const v of VEHICLES) {
  test(`preset ${v.id}: valid, inside the panel, nothing overlapping, known gauges`, () => {
    const L = vehicleLayout(v.id);
    const again = normalizeLayout(JSON.parse(JSON.stringify(L)), { knownTypes: gaugeTypes() });
    assert.deepEqual(again, L, 'normalizing changes nothing');
    const profiles = buildProfiles();
    const gauges = L.items.filter((it) => it.kind === 'gauge');
    assert.ok(gauges.length >= 4, 'at least four gauges');
    for (const it of L.items) {
      const b = bbox(it);
      assert.ok(b.x >= 6 && b.y >= 6 && b.x + b.w <= L.panel.width - 6 && b.y + b.h <= L.panel.height - 6, `${it.id} keeps a margin inside the panel`);
      if (it.kind === 'gauge') {
        assert.ok(GAUGES[it.type], `${it.type} exists`);
        let a = aspectOf(it.type, it.options);
        if (it.rot % 180) a = 1 / a;
        assert.ok(Math.abs(it.w / it.h - a) < 1e-3, `${it.id} keeps its gauge's shape (round = square)`);
        if (it.profile) {
          const size = bezelSizeMM(profiles.byId[it.profile]);
          if (size) assert.ok(Math.abs(size.w - it.w) < 0.01, `${it.id} is its bezel size`);   // null = item-sized (rect-custom)
        }
      }
    }
    for (let i = 0; i < gauges.length; i++) {
      for (let j = i + 1; j < gauges.length; j++) assert.ok(!overlaps(bbox(gauges[i]), bbox(gauges[j])), `${gauges[i].id} and ${gauges[j].id} overlap`);
    }
    // rows are centered: the gap left and right of every row is equal (library grids: checked below by cell)
    const rows = new Map();
    if (v.library) gauges.length = 0;
    for (const g of gauges) { const key = Math.round(g.y + g.h / 2); rows.set(key, [...(rows.get(key) || []), g]); }
    for (const row of rows.values()) {
      const left = Math.min(...row.map((g) => g.x)), right = Math.max(...row.map((g) => g.x + g.w));
      assert.ok(Math.abs(left - (L.panel.width - right)) < 0.01, `${v.id}: row centered`);
    }
    assert.ok(L.items.some((it) => it.kind === 'text' && it.text.length), 'engraved name plate');
    const { svg } = laserSVG(L);
    assert.match(svg, /panel-outline/);
  });
}

// The trainer presets come from the cockpit library's presets: same gauges, same order, each centered on its cell.
for (const id of ['classic-trainer', 'glass-trainer']) {
  test(`${id} matches the cockpit library preset`, () => {
    const v = VEHICLES.find((x) => x.id === id);
    assert.equal(v.library, id);
    const P = PRESETS[id];
    const L = vehicleLayout(id);
    const gauges = L.items.filter((it) => it.kind === 'gauge');
    assert.deepEqual(gauges.map((g) => g.type), P.gauges.map((g) => (typeof g === 'string' ? g : g.type)));
    const pitch = (v.cell + v.gap) * IN;
    P.gauges.forEach((g, i) => {
      const [c] = g.cell, [sc] = g.span || [1, 1];
      const cx = (0.5 + v.cell / 2) * IN + (c - 1 + (sc - 1) / 2) * pitch;
      assert.ok(Math.abs(gauges[i].x + gauges[i].w / 2 - cx) < 0.01, `${g.type} centered on its cells across`);
      assert.deepEqual(gauges[i].options, g.options || {});
    });
    // the panel is symmetric: the grid is centered
    const left = Math.min(...gauges.map((g) => g.x)), right = Math.max(...gauges.map((g) => g.x + g.w));
    assert.ok(Math.abs(left - (L.panel.width - right)) < 0.01);
  });
}

test('classic trainer: six pack on 3 1/2 in centers, only the compass, key and switch row are screen only', () => {
  const L = vehicleLayout('classic-trainer');
  const gauges = L.items.filter((it) => it.kind === 'gauge');
  const { warnings } = laserSVG(L);
  assert.deepEqual(warnings.map((w) => w.type).sort(), ['compass', 'magnetos', 'switches']);
  const six = ['airspeed', 'attitude', 'altimeter', 'turn-coordinator', 'heading', 'vertical-speed'];
  const big = gauges.filter((g) => six.includes(g.type));
  assert.ok(big.every((g) => g.profile === 'round-80'));
  const xs = [...new Set(big.map((g) => Math.round((g.x + g.w / 2) * 1000) / 1000))].sort((a, b) => a - b);
  assert.equal(xs.length, 3);
  assert.ok(Math.abs(xs[1] - xs[0] - 3.5 * IN) < 0.01 && Math.abs(xs[2] - xs[1] - 3.5 * IN) < 0.01);
});

test('glass trainer: the two screens are cut as rectangles the size of the display', () => {
  const L = vehicleLayout('glass-trainer');
  const { svg } = laserSVG(L);
  for (const t of ['pfd', 'mfd']) {
    const g = L.items.find((it) => it.type === t);
    assert.equal(g.profile, 'rect-custom');
    assert.ok(svg.includes(`id="${g.id}-cutout"`));
  }
});
