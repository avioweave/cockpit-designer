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

// A full-width home cockpit: 40 x 12 in. Top row: radio, autopilot, two instrument displays and an airspeed
// indicator. Lower row: the switch panel, then the yoke and the throttle quadrant sliding up from the lower edge.
// Laid out so that clear lanes run top to bottom between the groups: that is where the tile seams can go.
export function homeCockpit({ devices = buildDevices(), profiles = buildProfiles() } = {}) {
  const L = createLayout({ name: 'Home cockpit (full width)', units: 'in', panel: { width: 40 * IN, height: 12 * IN, radius: 6, color: '#23272c' } });
  const add = (kind, props) => { const it = makeItem(L, kind, props); L.items.push(it); return it; };
  const dev = (id, x, y) => {
    const p = devices.byId[id];
    const { w, h } = deviceSize(p);
    return add('device', { device: id, mount: defaultMount(p), x, y: y ?? L.panel.height - h, w, h });
  };
  const top = 24;
  dev('radio-panel', 24, top);
  dev('autopilot-panel', 331, top);
  dev('instrument-display', 637, top);
  dev('instrument-display', 743, top);
  add('gauge', { type: 'airspeed', x: 861, y: top + 1.3, w: 82.55, h: 82.55, profile: 'round-80' });
  dev('switch-panel', 24, 133);
  dev('yoke', 333);
  dev('throttle-quadrant', 640);
  const label = (text, cx, y, w = 120) => add('text', { text, size: 4, x: cx - w / 2, y, w, h: 6, align: 'center' });
  label('RADIOS', 24 + 141.5, 9);
  label('AUTOPILOT', 331 + 141, 9);
  label('FLIGHT DISPLAYS', 690 + 47, 9, 150);
  label('LIGHTS AND POWER', 24 + 141, 222, 150);
  add('line', { x1: 40, y1: 248, x2: 290, y2: 248, width: 0.5 });
  add('text', { text: 'HOME COCKPIT', size: 6, x: 40, y: 256, w: 250, h: 10, align: 'center' });
  L.tiling.joint = 'puzzle';
  L.wall = { ...L.wall, enabled: true, points: wallShape('curved', L.panel.width, 110) };
  const ctx = { profiles, devices };
  const r = autoSeams(L, { machine: L.machine, joint: L.tiling.joint, avoid: avoidBoxes(L, ctx), cuts: collectCuts(L, ctx) });
  L.tiling.seamsX = r.seamsX; L.tiling.seamsY = r.seamsY;
  return L;
}

export const SAMPLES = [
  { id: 'home-cockpit', name: 'Home cockpit, full width (your hardware)', about: 'A 40 in wide panel for real devices: radio, autopilot, two instrument displays, the switch panel, and the yoke and throttle quadrant sliding up from below. Split into tiles with puzzle joints, with a curved glareshield and LED strip.', build: homeCockpit },
];
