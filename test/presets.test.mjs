import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLES, vehicleLayout } from '../app/vehicles.js';
import { normalizeLayout, overlaps, bbox } from '../app/model.js';
import { gaugeTypes, GAUGES } from '../app/catalog.js';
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
        assert.equal(it.w, it.h, `${it.id} is square`);
        if (it.profile) {
          const size = bezelSizeMM(profiles.byId[it.profile]);
          assert.ok(Math.abs(size.w - it.w) < 0.01, `${it.id} is its bezel size`);
        }
      }
    }
    for (let i = 0; i < gauges.length; i++) {
      for (let j = i + 1; j < gauges.length; j++) assert.ok(!overlaps(bbox(gauges[i]), bbox(gauges[j])), `${gauges[i].id} and ${gauges[j].id} overlap`);
    }
    // rows are centered: the gap left and right of every row is equal
    const rows = new Map();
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

test('classic trainer is ready to cut: every gauge physical, six pack on 3 1/2 in centers', () => {
  const L = vehicleLayout('classic-trainer');
  const gauges = L.items.filter((it) => it.kind === 'gauge');
  assert.ok(gauges.every((g) => g.profile));
  const { warnings } = laserSVG(L);
  assert.deepEqual(warnings, []);
  const big = gauges.filter((g) => g.profile === 'round-80');
  assert.equal(big.length, 6);
  const xs = [...new Set(big.map((g) => Math.round((g.x + g.w / 2) * 1000) / 1000))].sort((a, b) => a - b);
  assert.ok(Math.abs(xs[1] - xs[0] - 3.5 * IN) < 0.01 && Math.abs(xs[2] - xs[1] - 3.5 * IN) < 0.01);
});
