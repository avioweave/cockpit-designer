// samples.js - ready-made panels that use "Your hardware" (real devices) rather than screen gauges. Kept apart
// from the vehicle presets: these are about building a physical panel (tiles, joints, a glareshield).

import { createLayout, makeItem } from './model.js';
import { MM_PER_IN } from './units.js';
import { buildDevices, deviceSize, defaultMount } from './hardware.js';
import { collectCuts, avoidBoxes } from './cuts.js';
import { autoSeams } from './tiling.js';
import { buildProfiles } from './profiles.js';
import { wallShape } from './wall.js';

const IN = MM_PER_IN;

// A full-width home cockpit: 40 x 15 in. Top row: radio, autopilot, two instrument displays and an airspeed
// indicator. Lower row: the switch panel, then the yoke and the throttle quadrant sliding up from the lower edge.
// The panel is 15 in tall so the yoke (208 mm) and quadrant (198 mm) bodies, standing on the table in front of
// their slots, stay clear of the top row. Clear lanes run top to bottom between the groups for the tile seams.
// It sits in an enclosure: walls with round top corners (kerf-bent), a base, a back brace, leaning back 10 degrees.
export function homeCockpit({ devices = buildDevices(), profiles = buildProfiles() } = {}) {
  const L = createLayout({ name: 'Home cockpit (full width)', units: 'in', panel: { width: 40 * IN, height: 15 * IN, radius: 6, color: '#23272c' } });
  const add = (kind, props) => { const it = makeItem(L, kind, props); L.items.push(it); return it; };
  const dev = (id, x, y) => {
    const p = devices.byId[id];
    const { w, h } = deviceSize(p);
    return add('device', { device: id, mount: defaultMount(p), x, y: y ?? L.panel.height - h, w, h });
  };
  const top = 26;
  dev('radio-panel', 24, top);
  dev('autopilot-panel', 349, top);
  dev('instrument-display', 672, top);
  dev('instrument-display', 778, top);
  add('gauge', { type: 'airspeed', x: 896, y: top + 1.3, w: 82.55, h: 82.55, profile: 'round-80' });
  dev('switch-panel', 24, 150);
  dev('yoke', 340);
  dev('throttle-quadrant', 668);
  dev('single-knob', 968, 200);
  const label = (text, cx, y, w = 120) => add('text', { text, size: 4, x: cx - w / 2, y, w, h: 6, align: 'center' });
  label('RADIOS', 24 + 141.5, 12);
  label('AUTOPILOT', 349 + 141, 12);
  label('FLIGHT DISPLAYS', 778, 12, 150);
  label('LIGHTS AND POWER', 24 + 141, 242, 150);
  add('line', { x1: 40, y1: 290, x2: 290, y2: 290, width: 0.5 });
  add('text', { text: 'HOME COCKPIT', size: 6, x: 40, y: 298, w: 250, h: 10, align: 'center' });
  L.tiling.joint = 'puzzle';
  L.wall = { ...L.wall, enabled: true, points: wallShape('curved', L.panel.width, 110) };
  L.enclosure = { ...L.enclosure, enabled: true, depth: 130, setback: 6, top: true, bottom: 'base', baseDepth: 240, tilt: 10,
    corners: [{ style: 'round', r: 40 }, { style: 'round', r: 40 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }], curve: 'kerf', back: 'brace', braceH: 60 };
  const ctx = { profiles, devices };
  const r = autoSeams(L, { machine: L.machine, joint: L.tiling.joint, avoid: avoidBoxes(L, ctx), cuts: collectCuts(L, ctx) });
  L.tiling.seamsX = r.seamsX; L.tiling.seamsY = r.seamsY;
  return L;
}

export const SAMPLES = [
  { id: 'home-cockpit', name: 'Home cockpit, full width (your hardware)', about: 'A 40 x 15 in panel for real devices: radio, autopilot, two instrument displays, a knob controller, the switch panel, and the yoke and throttle quadrant sliding up from below, their bodies clear of the top row. Split into tiles with puzzle joints, in an enclosure leaning back 10 degrees with round top corners, under a curved glareshield with an LED strip.', build: homeCockpit },
];
