// vehicles.js - ready-made dashboards for many kinds of vehicle. Each one is built from rows of gauges that are
// centered on the panel, so every preset comes out tidy: equal gaps, rows centered, an engraved name plate at the
// bottom. Lengths here are in inches (converted to mm in the layout). Numbers on the gauges are made-up examples.

import { createLayout, makeItem } from './model.js';
import { MM_PER_IN } from './units.js';
import { PRESETS } from '../vendor/avioweave-cockpit/src/index.js';
import { aspectOf } from './catalog.js';
import { buildProfiles, bezelSizeMM } from './profiles.js';

const IN = MM_PER_IN;
const r3 = (v) => Math.round(v * 1000) / 1000;

// spec: { id, name, color, minWidth, rows: [{ size, gap, profile, items: [type | { type, size, options, profile }] }],
//         frames: [[firstRow, lastRow]], plate }
function build(spec) {
  const margin = 0.5, rowGap = 0.3, top = 0.5;
  const rows = spec.rows.map((row) => {
    const items = row.items.map((t) => (typeof t === 'string' ? { type: t } : t)).map((t) => ({
      ...t, size: t.size ?? row.size, profile: t.profile !== undefined ? t.profile : row.profile ?? null,
    }));
    const gap = row.gap ?? 0.25;
    const width = items.reduce((s, t) => s + t.size, 0) + gap * (items.length - 1);
    const height = Math.max(...items.map((t) => t.size));
    return { items, gap, width, height };
  });
  const W = Math.max(spec.minWidth || 0, ...rows.map((r) => r.width + 2 * margin));
  const layout = createLayout({ name: spec.name, units: 'in', panel: { width: r3(W * IN), height: 10, radius: r3(0.25 * IN), color: spec.color || '#20252b' } });
  let y = top;
  const rowBoxes = [];
  for (const row of rows) {
    let x = (W - row.width) / 2;
    for (const t of row.items) {
      const it = makeItem(layout, 'gauge', {
        type: t.type, x: r3(x * IN), y: r3((y + (row.height - t.size) / 2) * IN), w: r3(t.size * IN), h: r3(t.size * IN),
        profile: t.profile, options: t.options || {},
      });
      layout.items.push(it);
      x += t.size + row.gap;
    }
    rowBoxes.push({ x: (W - row.width) / 2, y, w: row.width, h: row.height });
    y += row.height + rowGap;
  }
  for (const [a, b] of spec.frames || []) {               // an engraved screen outline around some rows
    const boxes = rowBoxes.slice(a, b + 1);
    const x0 = Math.min(...boxes.map((q) => q.x)) - 0.15, y0 = boxes[0].y - 0.15;
    const x1 = Math.max(...boxes.map((q) => q.x + q.w)) + 0.15, y1 = boxes.at(-1).y + boxes.at(-1).h + 0.15;
    layout.items.push(makeItem(layout, 'rect', { x: r3(x0 * IN), y: r3(y0 * IN), w: r3((x1 - x0) * IN), h: r3((y1 - y0) * IN), radius: r3(0.12 * IN), width: 0.5, layer: 'engrave' }));
  }
  namePlate(layout, spec, W, margin, y - rowGap);
  return layout;
}

// Engraved name plate (text with a short rule under it) below `bottom` (in); sets the panel height.
function namePlate(layout, spec, W, margin, bottom) {
  const plate = spec.plate ?? spec.name.toUpperCase();
  const ty = bottom + 0.22;
  layout.items.push(makeItem(layout, 'text', { text: plate, size: r3(0.17 * IN), x: r3(margin * IN), y: r3(ty * IN), w: r3((W - 2 * margin) * IN), h: r3(0.28 * IN), align: 'center' }));
  const lw = Math.min(3, W * 0.25);
  layout.items.push(makeItem(layout, 'line', { x1: r3(((W - lw) / 2) * IN), y1: r3((ty + 0.36) * IN), x2: r3(((W + lw) / 2) * IN), y2: r3((ty + 0.36) * IN), width: 0.4 }));
  layout.panel.height = r3((ty + 0.62) * IN);
}

// The cell grid of a cockpit-library preset (columns, rows, cell/span), laid out at real size: every cell is
// `cell` inches square with `gap` between cells (rowHeights can make some rows lower). Each gauge sits in the
// middle of its cells: a round gauge with a fixed-size profile takes its bezel size, a rectangular gauge keeps
// its frame's shape, as large as fits. So the designer's preset has the same gauges in the same places as the
// library's. spec: { library: presetName, cell, gap, rowHeights: { row: inches }, profiles: { type: id } }
export function libraryGrid(spec) {
  const P = PRESETS[spec.library];
  if (!P) throw new Error(`the cockpit library has no preset "${spec.library}"`);
  const margin = 0.5, top = 0.5, { cell, gap } = spec;
  const cols = P.columns, rows = P.rows;
  const rowH = (r) => spec.rowHeights?.[r] ?? cell;
  const rowY = (r) => top + Array.from({ length: r - 1 }, (_, i) => rowH(i + 1) + gap).reduce((a, b) => a + b, 0);
  const W = cols * cell + (cols - 1) * gap + 2 * margin;
  const layout = createLayout({ name: spec.name, units: 'in', panel: { width: r3(W * IN), height: 10, radius: r3(0.25 * IN), color: spec.color || '#20252b' } });
  const profiles = buildProfiles();
  const used = new Set();
  const free = () => { for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) if (!used.has(`${c},${r}`)) return [c, r]; return null; };
  for (const raw of P.gauges) {
    const g = typeof raw === 'string' ? { type: raw } : raw;
    const [c, r] = g.cell || free();
    const [sc, sr] = g.span || [1, 1];
    for (let i = 0; i < sc; i++) for (let j = 0; j < sr; j++) used.add(`${c + i},${r + j}`);
    const bx = margin + (c - 1) * (cell + gap), by = rowY(r);
    const bw = sc * cell + (sc - 1) * gap;
    const bh = rowY(r + sr - 1) + rowH(r + sr - 1) - by;
    const options = g.options || {};
    const profile = spec.profiles?.[g.type] ?? null;
    const fixed = profile && bezelSizeMM(profiles.byId[profile]);
    let w, h;
    if (fixed) { w = fixed.w / IN; h = fixed.h / IN; } else {
      const a = aspectOf(g.type, options);
      w = Math.min(bw, bh * a); h = w / a;
    }
    layout.items.push(makeItem(layout, 'gauge', {
      type: g.type, x: r3((bx + (bw - w) / 2) * IN), y: r3((by + (bh - h) / 2) * IN), w: r3(w * IN), h: r3(h * IN), profile, options,
    }));
  }
  namePlate(layout, spec, W, margin, rowY(rows) + rowH(rows));
  return layout;
}

export const VEHICLES = [
  {
    id: 'classic-trainer', name: 'Classic trainer', library: 'classic-trainer', cell: 3.25, gap: 0.25, rowHeights: { 4: 1.25 },
    about: 'The cockpit library\'s classic trainer at real size: the six pack in the standard T on 3 1/2 in centers, compass, clock, VOR, engine and electrical gauges, the key and the switch row. Flight instruments, the VOR and the tachometer cut 3 1/8 in holes; the small engine and electrical gauges 2 1/4 in holes.',
    profiles: {
      airspeed: 'round-80', attitude: 'round-80', altimeter: 'round-80', 'turn-coordinator': 'round-80', heading: 'round-80',
      'vertical-speed': 'round-80', vor: 'round-80', tachometer: 'round-80',
      clock: 'round-57', suction: 'round-57', ammeter: 'round-57', oil: 'round-57', fuel: 'round-57',
    },
  },
  {
    id: 'glass-trainer', name: 'Glass trainer', library: 'glass-trainer', cell: 2.375, gap: 0.25,
    rowHeights: { 1: 1.634, 2: 1.634, 3: 1.634 },   // three rows exactly as tall as the screens' shape needs
    about: 'The cockpit library\'s glass trainer at real size: the flight display (PFD) and moving map (MFD) as two screen cutouts, the autopilot, and 2 1/4 in standby instruments with the compass.',
    profiles: { pfd: 'rect-custom', mfd: 'rect-custom', airspeed: 'round-57', attitude: 'round-57', altimeter: 'round-57' },
  },
  {
    id: 'helicopter', name: 'Helicopter',
    about: 'Flight instruments plus the helicopter\'s own: the dual tachometer (engine and rotor together) and torque.',
    rows: [
      { size: 3, items: ['airspeed', 'attitude', 'altimeter', 'rotor-tach'] },
      { size: 3, items: ['vertical-speed', 'heading', 'torque', 'turn-coordinator'] },
      { size: 2.25, gap: 0.5, items: ['oil', 'fuel-level', 'battery', 'clock'] },
    ],
  },
  {
    id: 'vtol', name: 'VTOL tilt-rotor',
    about: 'A tilt-rotor: the nacelle angle shows hover (90) to airplane mode (0); rotor speed and torque matter in both.',
    rows: [
      { size: 3, items: ['airspeed', 'attitude', 'altimeter', 'nacelle-angle'] },
      { size: 3, items: ['vertical-speed', 'heading', 'rotor-tach', 'torque'] },
      { size: 2.25, gap: 0.5, items: ['fuel-level', 'oil', 'battery', 'clock'] },
    ],
  },
  {
    id: 'blimp', name: 'Blimp',
    about: 'An airship: envelope pressure keeps its shape; the rest is a slow, simple airplane panel.',
    rows: [
      { size: 3, items: ['airspeed', 'altimeter', 'vertical-speed', 'envelope-pressure'] },
      { size: 2.25, gap: 0.4, items: ['heading', 'tachometer', 'oil', 'fuel', 'clock'] },
    ],
  },
  {
    id: 'balloon', name: 'Hot-air balloon',
    about: 'A balloon instrument pack: envelope temperature, variometer and altimeter, then propane tanks and the burner lamps.',
    rows: [
      { size: 3, items: ['envelope-temp', 'variometer', 'altimeter'] },
      { size: 2.25, gap: 0.5, items: ['fuel-tanks', 'pilot-light', 'clock'] },
    ],
  },
  {
    id: 'paraglider', name: 'Paraglider',
    about: 'A small flight deck for the harness: variometer and altimeter big, then heading, ground speed and the time.',
    rows: [
      { size: 3, items: [{ type: 'variometer', options: { unit: 'm/s', max: 5 } }, 'altimeter'] },
      { size: 2, items: ['heading', { type: 'speedometer', options: { unit: 'KM/H', max: 80, every: 2, major: 20 } }, 'clock'] },
    ],
  },
  {
    id: 'steamboat', name: 'Steamboat',
    about: 'The pilot house and engine room in one: steam pressure, the water glass, the engine telegraph and the rudder.',
    color: '#3a2a1f',
    rows: [
      { size: 3, items: ['boiler-pressure', 'water-glass', 'engine-telegraph', 'rudder-angle'] },
      { size: 2.25, gap: 0.5, items: ['heading', 'clock'] },
    ],
  },
  {
    id: 'car', name: 'Car',
    about: 'A car cluster: speedometer and tachometer, with fuel, temperature and the turn signal arrows beside them.',
    rows: [
      { gap: 0.3, items: [{ type: 'fuel-level', size: 2 }, { type: 'tachometer', size: 4, options: { max: 8000, every: 250, major: 1000, arcs: [], lines: [{ at: 6500, color: 'red' }] } }, { type: 'speedometer', size: 4.5 }, { type: 'coolant-temp', size: 2 }] },
      { size: 1.75, gap: 0.5, items: ['turn-signals', 'clock'] },
    ],
  },
  {
    id: 'truck-rv', name: 'Truck towing an RV',
    about: 'A heavy pickup pulling a big RV: trailer brake controller, air brake pressure and transmission temperature next to the usual gauges.',
    rows: [
      { size: 3.25, gap: 0.35, items: ['speedometer', { type: 'tachometer', options: { max: 4000, every: 100, major: 500, arcs: [{ from: 1400, to: 2600, color: 'green' }], lines: [{ at: 3200, color: 'red' }] } }, 'trailer-brake', 'air-pressure'] },
      { size: 2.25, gap: 0.45, items: ['fuel-level', 'coolant-temp', 'trans-temp', 'oil', 'turn-signals'] },
    ],
  },
  {
    id: 'diesel-locomotive', name: 'Diesel locomotive',
    about: 'A diesel-electric locomotive: speed, load meter (motor current), throttle notch and the air brake gauge.',
    rows: [
      { size: 3.25, gap: 0.35, items: [{ type: 'speedometer', options: { max: 80, every: 2, major: 10 } }, 'load-meter', 'throttle-notch', { type: 'air-pressure', options: { labels: ['MAIN RES', 'BRAKE PIPE'] } }] },
      { size: 2.25, gap: 0.5, items: [{ type: 'coolant-temp', options: { title: 'WATER' } }, 'fuel-level', 'clock'] },
    ],
  },
  {
    id: 'steam-locomotive', name: 'Steam locomotive',
    about: 'An old steam locomotive backhead: boiler pressure between two water glasses, then the reverser, air brakes and speed.',
    color: '#1f2a22',
    rows: [
      { gap: 0.4, items: [{ type: 'water-glass', size: 2.75 }, { type: 'boiler-pressure', size: 3.5 }, { type: 'water-glass', size: 2.75 }] },
      { size: 2.5, gap: 0.35, items: ['reverser', { type: 'air-pressure', options: { labels: ['MAIN RES', 'BRAKE PIPE'] } }, { type: 'speedometer', options: { max: 80, every: 2, major: 10 } }, 'clock'] },
    ],
  },
  {
    id: 'holiday-sleigh', name: 'Holiday sleigh',
    about: 'Just for fun: reindeer readiness, the magic level and the nice-list lamp, with an altimeter and compass for the rooftops.',
    color: '#4a1a1e', plate: 'SLEIGH ONE',
    rows: [
      { size: 3.25, items: ['reindeer-readiness', 'magic-level', 'nice-list'] },
      { size: 2.25, gap: 0.5, items: ['altimeter', 'heading', 'clock'] },
    ],
  },
  {
    id: 'rc-submarine', name: 'R/C submarine',
    about: 'A radio-controlled submarine\'s ground station: depth, ballast tank, battery and heading, plus attitude and radio link.',
    color: '#1b2833',
    rows: [
      { size: 3, items: ['depth', 'ballast', 'battery', 'heading'] },
      { size: 2.25, gap: 0.5, items: ['attitude', 'link', 'clock'] },
    ],
  },
  {
    id: 'quadcopter', name: 'Quadcopter drone',
    about: 'A drone ground station: battery, radio link and GPS satellites first, then attitude, height, heading and climb.',
    rows: [
      { size: 3, items: ['battery', 'link', 'gps-sats', 'altimeter'] },
      { size: 2.25, gap: 0.5, items: ['attitude', 'heading', 'vertical-speed', 'clock'] },
    ],
  },
];

export const vehicleLayout = (id) => {
  const v = VEHICLES.find((x) => x.id === id);
  if (!v) return null;
  return v.library ? libraryGrid(v) : build(v);
};
