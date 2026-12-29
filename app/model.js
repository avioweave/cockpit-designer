// model.js - the layout file and the plain functions that change it. No DOM here, so tests run in Node.
//
// A layout (what Save, Export JSON and Copy layout JSON write) looks like:
//   {
//     format: 'avioweave-cockpit-layout', version: 1,
//     name: 'My panel', units: 'in' | 'mm',             // units = what the page shows; lengths are ALWAYS mm
//     panel: { width, height, radius, color },           // mm
//     grid: { pitch, show, snap },                       // mm
//     items: [ item, ... ]                               // drawn in order: later items on top
//   }
// Items:
//   { id, kind: 'gauge', type, x, y, w, h, rot, profile, options }    rot = 0 | 90 | 180 | 270
//   { id, kind: 'text',  x, y, w, h, rot, text, size, align, font }   size = letter height in mm
//   { id, kind: 'line',  x1, y1, x2, y2, width }                      width in mm
//   { id, kind: 'rect',  x, y, w, h, rot, width, radius, layer }      layer = 'engrave' | 'cut'
//   { id, kind: 'device', device, mount, x, y, w, h, rot }            a physical device ("Your hardware", hardware.js)
// profile = the id of a physical cutout profile (see profiles.js), or null for a screen-only gauge.
// Version 2 (designer 0.3.0) adds devices and three project settings (version 1 files still load):
//   machine: the laser and material (machine.js)     tiling: { joint, seamsX, seamsY, fit } (tiling.js)
//   wall:    the glareshield (wall.js)
// Version 3 (designer 0.4.0) adds `enclosure` (enclosure.js: frame, base, back, tilt), `tiling.locked` (part ids
// whose rotation is locked, e.g. for grain or engraving) and per-device `ears` ({ r, hole, margin }).

import { MM_PER_IN } from './units.js';
import { defaultMachine } from './machine.js';
import { defaultWall } from './wall.js';
import { defaultEnclosure } from './enclosure.js';
import { DEVICE_PROFILES, deviceSize, defaultMount } from './hardware.js';

export const FORMAT = 'avioweave-cockpit-layout';
export const VERSION = 3;
export const KINDS = ['gauge', 'text', 'line', 'rect', 'device'];
export const JOINT_IDS = ['backer', 'puzzle', 'bowtie', 'finger'];
export const defaultTiling = () => ({ joint: 'backer', seamsX: [], seamsY: [], fit: 0, locked: [] });
export const ROTATIONS = [0, 90, 180, 270];

export class LayoutError extends Error {
  constructor(message) { super(message); this.name = 'LayoutError'; }
}

export function createLayout(over = {}) {
  return {
    format: FORMAT,
    version: VERSION,
    name: 'Untitled panel',
    units: 'in',
    panel: { width: 12 * MM_PER_IN, height: 7 * MM_PER_IN, radius: 0, color: '#20252b', ...(over.panel || {}) },
    grid: { pitch: 0.25 * MM_PER_IN, show: true, snap: true, ...(over.grid || {}) },
    machine: { ...defaultMachine(), ...(over.machine || {}) },
    tiling: { ...defaultTiling(), ...(over.tiling || {}) },
    wall: over.wall ? clone(over.wall) : defaultWall(over.panel?.width ?? 12 * MM_PER_IN),
    enclosure: { ...defaultEnclosure(), ...(over.enclosure ? clone(over.enclosure) : {}) },
    ...withoutKeys(over, ['panel', 'grid', 'items', 'machine', 'tiling', 'wall', 'enclosure']),
    items: (over.items || []).map((it) => ({ ...it })),
  };
}

const withoutKeys = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
export const clone = (v) => JSON.parse(JSON.stringify(v));

// The next free id for an item kind: g1, g2... for gauges, t1... for text, l1... lines, r1... rectangles.
export function newId(layout, kind) {
  const p = kind[0];
  let n = 0;
  for (const it of layout.items) {
    const m = new RegExp(`^${p}(\\d+)$`).exec(it.id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `${p}${n + 1}`;
}

// The box an item covers on the panel: { x, y, w, h } in mm. Lines get the box around both ends.
export function bbox(it) {
  if (it.kind === 'line') {
    const x = Math.min(it.x1, it.x2), y = Math.min(it.y1, it.y2);
    return { x, y, w: Math.abs(it.x2 - it.x1), h: Math.abs(it.y2 - it.y1) };
  }
  return { x: it.x, y: it.y, w: it.w, h: it.h };
}

export const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];

export function unionBox(items) {
  if (!items.length) return null;
  const boxes = items.map(bbox);
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w)), btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
}

export function moveItem(it, dx, dy) {
  if (it.kind === 'line') { it.x1 += dx; it.x2 += dx; it.y1 += dy; it.y2 += dy; }
  else { it.x += dx; it.y += dy; }
  return it;
}

// Fit an item into a new box. Lines keep which end is which.
export function setBox(it, box) {
  if (it.kind === 'line') {
    const old = bbox(it);
    const map = (v, o, ow, n, nw) => (ow ? n + ((v - o) / ow) * nw : n + nw / 2);
    it.x1 = map(it.x1, old.x, old.w, box.x, box.w); it.x2 = map(it.x2, old.x, old.w, box.x, box.w);
    it.y1 = map(it.y1, old.y, old.h, box.y, box.h); it.y2 = map(it.y2, old.y, old.h, box.y, box.h);
  } else {
    Object.assign(it, { x: box.x, y: box.y, w: Math.max(0.5, box.w), h: Math.max(0.5, box.h) });
  }
  return it;
}

// Turn an item a quarter turn clockwise about its own center. The box swaps width and height.
export function rotateItem(it, quarter = 1) {
  const [cx, cy] = center(bbox(it));
  for (let i = 0; i < ((quarter % 4) + 4) % 4; i++) {
    if (it.kind === 'line') {
      const turn = (x, y) => [cx - (y - cy), cy + (x - cx)];
      [it.x1, it.y1] = turn(it.x1, it.y1);
      [it.x2, it.y2] = turn(it.x2, it.y2);
    } else {
      const { w, h } = it;
      Object.assign(it, { x: cx - h / 2, y: cy - w / 2, w: h, h: w, rot: ((it.rot || 0) + 90) % 360 });
    }
  }
  return it;
}

function segmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// The topmost item under a panel point (mm). `tol` widens thin things (lines) so they are easy to click.
export function hitTest(layout, x, y, tol = 1) {
  for (let i = layout.items.length - 1; i >= 0; i--) {
    const it = layout.items[i];
    if (it.kind === 'line') {
      if (segmentDistance(x, y, it.x1, it.y1, it.x2, it.y2) <= Math.max(tol, it.width / 2)) return it;
    } else if (x >= it.x - tol / 2 && x <= it.x + it.w + tol / 2 && y >= it.y - tol / 2 && y <= it.y + it.h + tol / 2) {
      return it;
    }
  }
  return null;
}

// Items whose whole box lies inside a rectangle (a marquee selection).
export function itemsInRect(layout, r) {
  const x0 = Math.min(r.x, r.x + r.w), x1 = Math.max(r.x, r.x + r.w);
  const y0 = Math.min(r.y, r.y + r.h), y1 = Math.max(r.y, r.y + r.h);
  return layout.items.filter((it) => {
    const b = bbox(it);
    return b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1;
  });
}

// Rough text width for a font size in mm, used when no canvas is around to measure (Node, tests).
export const estimateTextWidth = (text, size) => Math.max(size, String(text).length * size * 0.62);

export function makeItem(layout, kind, props = {}) {
  const base = { id: newId(layout, kind), kind };
  if (kind === 'gauge') return { ...base, type: 'airspeed', x: 0, y: 0, w: 76.2, h: 76.2, rot: 0, profile: null, options: {}, ...props };
  if (kind === 'text') {
    const size = props.size ?? 4;
    const text = props.text ?? 'TEXT';
    return { ...base, x: 0, y: 0, w: estimateTextWidth(text, size) + size, h: size * 1.6, rot: 0, text, size, align: 'center', font: 'sans-serif', ...props };
  }
  if (kind === 'line') return { ...base, x1: 0, y1: 0, x2: 25.4, y2: 0, width: 0.5, ...props };
  if (kind === 'rect') return { ...base, x: 0, y: 0, w: 25.4, h: 12.7, rot: 0, width: 0.5, radius: 0, layer: 'engrave', ...props };
  if (kind === 'device') {
    const p = DEVICE_PROFILES.find((d) => d.id === (props.device || 'instrument-display')) || DEVICE_PROFILES[0];
    const size = deviceSize(p);
    return { ...base, device: p.id, mount: defaultMount(p), x: 0, y: 0, w: size.w, h: size.h, rot: 0, ...props };
  }
  throw new LayoutError(`unknown item kind "${kind}"`);
}

// Check a layout read from a file or a preset, fill in defaults, and return a clean copy.
// Throws LayoutError with a plain message when something is wrong. `knownTypes` (optional) = gauge types.
// `aliases` (optional) = { oldType: { type, options } } renames gauge types from older layouts (catalog.js).
export function normalizeLayout(input, { knownTypes, aliases } = {}) {
  let obj = input;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { throw new LayoutError('That is not valid JSON.'); }
  }
  if (!obj || typeof obj !== 'object') throw new LayoutError('A layout must be a JSON object.');
  if (obj.format && obj.format !== FORMAT) throw new LayoutError(`This file is a "${obj.format}", not a cockpit layout.`);
  if (obj.version && obj.version > VERSION) throw new LayoutError(`This layout is version ${obj.version}; this designer reads version ${VERSION}.`);
  const out = createLayout({
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 120) : 'Untitled panel',
    units: obj.units === 'mm' ? 'mm' : 'in',
    panel: obj.panel || {},
    grid: obj.grid || {},
    tiling: obj.tiling || {},
    wall: obj.wall && typeof obj.wall === 'object' ? obj.wall : undefined,
    machine: obj.machine || {},
    enclosure: obj.enclosure && typeof obj.enclosure === 'object' ? obj.enclosure : undefined,
    // pilot-view settings of the cockpit config export (app/cockpit-config.js); kept only when present
    ...(obj.cockpit && typeof obj.cockpit === 'object' && !Array.isArray(obj.cockpit) ? { cockpit: clone(obj.cockpit) } : {}),
  });
  for (const k of ['width', 'height']) {
    if (!finite(out.panel[k]) || out.panel[k] < 10 || out.panel[k] > 3000) throw new LayoutError(`Panel ${k} must be between 10 mm and 3 m.`);
  }
  if (!finite(out.panel.radius) || out.panel.radius < 0) out.panel.radius = 0;
  if (!finite(out.grid.pitch) || out.grid.pitch < 0.5) out.grid.pitch = 0.25 * MM_PER_IN;
  out.grid.show = out.grid.show !== false;
  out.grid.snap = out.grid.snap !== false;
  const dm = defaultMachine();
  for (const k of ['materialW', 'materialH', 'cutW', 'cutH', 'margin', 'thickness', 'kerf', 'web']) if (!finite(out.machine[k]) || out.machine[k] < 0) out.machine[k] = dm[k];
  out.machine.passthrough = !!out.machine.passthrough;
  if (!JOINT_IDS.includes(out.tiling.joint)) out.tiling.joint = 'backer';
  for (const k of ['seamsX', 'seamsY']) out.tiling[k] = Array.isArray(out.tiling[k]) ? out.tiling[k].filter(finite) : [];
  if (!finite(out.tiling.fit) || out.tiling.fit < 0) out.tiling.fit = 0;
  out.tiling.locked = Array.isArray(out.tiling.locked) ? out.tiling.locked.filter((v) => typeof v === 'string') : [];
  const de = defaultEnclosure(), e = out.enclosure;
  for (const k of ['depth', 'setback', 'baseDepth', 'braceH']) if (!finite(e[k]) || e[k] < 0) e[k] = de[k];
  if (!(e.depth > 10)) e.depth = de.depth;
  e.tilt = finite(e.tilt) ? Math.max(0, Math.min(45, e.tilt)) : 0;
  e.enabled = !!e.enabled; e.top = e.top !== false;
  if (!['none', 'lip', 'base'].includes(e.bottom)) e.bottom = de.bottom;
  if (!['kerf', 'ribs'].includes(e.curve)) e.curve = 'kerf';
  if (!['none', 'brace', 'ribs'].includes(e.back)) e.back = de.back;
  e.corners = [0, 1, 2, 3].map((i) => { const c = Array.isArray(e.corners) ? e.corners[i] : null; return { style: c?.style === 'round' ? 'round' : 'hard', r: finite(c?.r) && c.r >= 0 ? c.r : 0 }; });
  const dw = defaultWall(out.panel.width);
  out.wall = { ...dw, ...out.wall, led: { ...dw.led, ...(out.wall.led || {}) } };
  if (!Array.isArray(out.wall.points) || out.wall.points.length < 2 || !out.wall.points.every((p) => p && finite(p.x) && finite(p.z))) out.wall.points = dw.points;
  out.wall.points = out.wall.points.map((p) => ({ x: p.x, z: p.z, smooth: !!p.smooth, r: finite(p.r) && p.r >= 0 ? p.r : 0 }));
  for (const k of ['height', 'depth']) if (!finite(out.wall[k]) || out.wall[k] <= 0) out.wall[k] = dw[k];
  out.wall.enabled = !!out.wall.enabled;
  if (!['kerf', 'ribs'].includes(out.wall.curve)) out.wall.curve = 'kerf';
  if (!['finger', 'tabs'].includes(out.wall.corner)) out.wall.corner = 'tabs';
  if (!Array.isArray(obj.items)) obj.items = [];
  const seen = new Set();
  obj.items.forEach((raw, i) => {
    const where = `Item ${i + 1}`;
    if (!raw || !KINDS.includes(raw.kind)) throw new LayoutError(`${where}: kind must be one of ${KINDS.join(', ')}.`);
    const it = makeItem(out, raw.kind, withoutKeys(raw, ['id']));
    it.id = typeof raw.id === 'string' && raw.id && !seen.has(raw.id) ? raw.id : newId(out, raw.kind);
    seen.add(it.id);
    const nums = it.kind === 'line' ? ['x1', 'y1', 'x2', 'y2', 'width'] : ['x', 'y', 'w', 'h'];
    for (const k of nums) if (!finite(it[k])) throw new LayoutError(`${where} (${it.id}): ${k} must be a number.`);
    if (it.kind !== 'line') {
      if (it.w <= 0 || it.h <= 0) throw new LayoutError(`${where} (${it.id}): width and height must be above zero.`);
      if (!ROTATIONS.includes(it.rot)) it.rot = 0;
    }
    if (it.kind === 'gauge') {
      if (typeof it.type !== 'string') throw new LayoutError(`${where}: a gauge needs a type.`);
      const alias = aliases?.[it.type];
      if (alias) {
        it.type = alias.type;
        if (it.options && typeof it.options === 'object' && !Array.isArray(it.options)) it.options = { ...(alias.options || {}), ...it.options };
      }
      if (knownTypes && !knownTypes.includes(it.type)) throw new LayoutError(`${where}: there is no gauge called "${it.type}".`);
      if (it.profile !== null && typeof it.profile !== 'string') it.profile = null;
      if (!it.options || typeof it.options !== 'object' || Array.isArray(it.options)) it.options = {};
    }
    if (it.kind === 'text') {
      it.text = String(it.text ?? '');
      if (!finite(it.size) || it.size <= 0) it.size = 4;
      if (!['left', 'center', 'right'].includes(it.align)) it.align = 'center';
    }
    if (it.kind === 'rect' && !['engrave', 'cut'].includes(it.layer)) it.layer = 'engrave';
    if (it.kind === 'device') {
      if (typeof it.device !== 'string' || !it.device) throw new LayoutError(`${where}: a device needs a device id.`);
      if (typeof it.mount !== 'string' || !it.mount) it.mount = 'open';
      if (it.ears !== undefined && (typeof it.ears !== 'object' || it.ears === null)) delete it.ears;
    }
    out.items.push(it);
  });
  return out;
}

// Two boxes overlap (touching edges do not count).
export const overlaps = (a, b) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;

// The first spot (scanning rows from the top left, in `step` mm) where a w x h box fits on the panel without
// overlapping anything. Falls back to the panel's middle when the panel is full.
export function findFreeSpot(layout, w, h, step = 6.35, margin = 6.35) {
  const boxes = layout.items.map(bbox);
  for (let y = margin; y + h <= layout.panel.height - margin + 1e-6; y += step) {
    for (let x = margin; x + w <= layout.panel.width - margin + 1e-6; x += step) {
      const b = { x, y, w, h };
      if (!boxes.some((o) => overlaps(o, { x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 }))) return { x, y };
    }
  }
  return { x: (layout.panel.width - w) / 2, y: (layout.panel.height - h) / 2 };
}

// Line up several items: edge = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom' (on their union box).
export function alignItems(items, edge) {
  const u = unionBox(items);
  if (!u) return;
  for (const it of items) {
    const b = bbox(it);
    const dx = edge === 'left' ? u.x - b.x : edge === 'right' ? u.x + u.w - (b.x + b.w) : edge === 'hcenter' ? u.x + u.w / 2 - (b.x + b.w / 2) : 0;
    const dy = edge === 'top' ? u.y - b.y : edge === 'bottom' ? u.y + u.h - (b.y + b.h) : edge === 'vcenter' ? u.y + u.h / 2 - (b.y + b.h / 2) : 0;
    moveItem(it, dx, dy);
  }
}

// Equal gaps between three or more items along 'x' or 'y'; the first and last stay where they are.
export function distributeItems(items, axis) {
  if (items.length < 3) return;
  const key = axis === 'x' ? 'x' : 'y', len = axis === 'x' ? 'w' : 'h';
  const sorted = [...items].sort((a, b) => bbox(a)[key] - bbox(b)[key]);
  const boxes = sorted.map(bbox);
  const span = boxes.at(-1)[key] + boxes.at(-1)[len] - boxes[0][key];
  const gap = (span - boxes.reduce((s, b) => s + b[len], 0)) / (sorted.length - 1);
  let pos = boxes[0][key] + boxes[0][len] + gap;
  for (let i = 1; i < sorted.length - 1; i++) {
    const d = pos - boxes[i][key];
    moveItem(sorted[i], key === 'x' ? d : 0, key === 'y' ? d : 0);
    pos += boxes[i][len] + gap;
  }
}
