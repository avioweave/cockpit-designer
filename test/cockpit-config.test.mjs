import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cockpitConfig, guessVehicleType, pilotDefaults, COCKPIT_FORMAT, VEHICLE_TYPES, PRESET_TYPES, FIELD_ACTIONS } from '../app/cockpit-config.js';
import { vehicleLayout, VEHICLES } from '../app/vehicles.js';
import { GAUGES, controlsOf } from '../app/catalog.js';
import { createLayout, makeItem } from '../app/model.js';

const catalog = { titleOf: (t) => GAUGES[t]?.title, readsOf: (t) => GAUGES[t]?.reads, controlsOf };
const now = new Date('2026-12-29T12:00:00Z');

test('every vehicle preset maps to a Controls vehicle type', () => {
  const ids = new Set(VEHICLE_TYPES.map((v) => v.id));
  for (const v of VEHICLES) assert.ok(ids.has(PRESET_TYPES[v.id]), `${v.id} -> ${PRESET_TYPES[v.id]}`);
});

test('the classic trainer exports a cockpit config with eye, panel, instruments and actions', () => {
  const layout = vehicleLayout('classic-trainer');
  const type = guessVehicleType(layout, 'classic-trainer');
  assert.equal(type, 'aircraft/fixed-wing/light-single');
  const cfg = cockpitConfig(layout, { vehicleType: type, ...pilotDefaults(type) }, catalog, { app: 'test', preset: 'classic-trainer', now });
  assert.equal(cfg.format, COCKPIT_FORMAT);
  assert.equal(cfg.version, 1);
  assert.equal(cfg.vehicleType, type);
  assert.deepEqual(cfg.eye.position, [0, 0, 0]);
  assert.equal(cfg.eye.reference, 'vehicle-default');
  assert.equal(cfg.eye.fov, 60);
  assert.equal(cfg.eye.look.pitch, -8);
  assert.deepEqual(cfg.eye.limits.yaw, [-150, 150]);
  assert.ok(cfg.panel.width > 300 && cfg.panel.distance === 700 && cfg.panel.eyeAbove > 90);
  assert.equal(cfg.instruments.length, layout.items.filter((i) => i.kind === 'gauge').length);
  const all = cfg.instruments.flatMap((i) => i.controls.map((c) => ({ ...c, type: i.type })));
  const master = all.find((c) => c.field === 'master');
  assert.ok(master, 'the switches gauge lists MASTER');
  assert.equal(master.action, 'electrical.battery');
  assert.ok(all.some((c) => c.field === 'baro' && c.action === null), 'a baro knob is panel only');
  for (const it of cfg.instruments) assert.ok(it.rect.w > 0 && it.title && Array.isArray(it.reads), it.type);
  assert.equal(cfg.layout, layout, 'the layout rides along so the panel can be redrawn');
  assert.equal(cfg.source.exported, '2026-12-29T12:00:00.000Z');
});

test('hardware on the panel is listed with its Controls device class; settings are clamped to numbers', () => {
  const layout = createLayout({ name: 'Home cockpit' });
  layout.items.push(makeItem(layout, 'device', { device: 'yoke', x: 100, y: 40, w: 200, h: 90 }));
  const cfg = cockpitConfig(layout, { vehicleType: 'ground/car', fov: 70, pitch: -5, distance: 600, up: 0.05, back: 0.1 }, catalog, { now });
  assert.deepEqual(cfg.devices.map((d) => d.deviceClass), ['yoke']);
  assert.deepEqual(cfg.eye.position, [0, 0.05, 0.1]);
  assert.equal(cfg.eye.fov, 70);
  assert.deepEqual(cfg.eye.limits.yaw, pilotDefaults('ground/car').yaw);
});

test('field table covers every switch field the cockpit library offers', () => {
  for (const f of ['master', 'avionics1', 'avionics2', 'beacon', 'navLights', 'strobe', 'taxiLight', 'landingLight', 'fuelPump', 'pitotHeat', 'magnetos', 'gearHandle', 'apOn']) {
    assert.ok(FIELD_ACTIONS[f], f);
  }
});
