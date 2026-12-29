// main.js - the designer page: palette, panel canvas, properties, undo, save/load, exports and the demo run.
// Everything here is wiring; the logic lives in small modules with unit tests (model, snap, history, profiles,
// svg-export, storage, vehicles).

import { open as openStore } from '../vendor/anywhere-store/anywhere-store.js';
import { DEFAULT_STATE } from '../vendor/avioweave-cockpit/src/index.js';
import {
  GAUGES, drawGauge, gaugeList, searchGauges, gaugeTypes, aspectOf, applyControl, mergeState, frameOf, controlsOf, TYPE_ALIASES,
} from './catalog.js';
import {
  createLayout, makeItem, normalizeLayout, bbox, moveItem, rotateItem, clone, newId, findFreeSpot,
  alignItems, distributeItems, LayoutError,
} from './model.js';
import { History } from './history.js';
import { snapMove } from './snap.js';
import { buildProfiles, bezelSizeMM } from './profiles.js';
import { laserSVG } from './svg-export.js';
import { openPanelStore } from './storage.js';
import { VEHICLES, vehicleLayout } from './vehicles.js';
import { SAMPLES } from './samples.js';
import { demoState, levelState } from './sim.js';
import { PanelView } from './view.js';
import { panelPNG, panelSVG } from './picture.js';
import { toMM, show, nudgeStep, MM_PER_IN } from './units.js';
import { VERSION } from './version.js';
import { cockpitConfig, VEHICLE_TYPES, guessVehicleType, pilotDefaults } from './cockpit-config.js';
import { buildDevices, deviceGeometry, deviceSize, defaultMount, mountsOf, MOUNT_LABEL, KIND_LABEL, sourcesUsed, statusOf, profileFromForm, deviceProblems, EAR_DEFAULTS, earRadius } from './hardware.js';
import { collisions, placeRibs } from './collide.js';
import { enclosureParts, enclosureCorners, CORNER_NAMES, slantU } from './enclosure.js';
import { tileNeed, tileOrientation } from './tiling.js';
import { drawDevice } from './hardware-draw.js';
import { MACHINE_PRESETS, MACHINE_SOURCES, applyPreset, usable, passthroughOn } from './machine.js';
import { collectCuts, avoidBoxes, checkClearance } from './cuts.js';
import { autoSeams, tileCells, oversizeTiles } from './tiling.js';
import { JOINTS } from './joints.js';
import { wallTopSVG, wallShape, wallParts } from './wall.js';
import { buildProject } from './parts.js';
import { partSVG, nestedSVG, assemblyGuideSVG } from './export-parts.js';

const KEY = 'avioweave-cockpit-designer';
const LS_DRAFT = `${KEY}:draft`, LS_PREFS = `${KEY}:prefs`, LS_PROFILES = `${KEY}:profiles`, LS_DEVICES = `${KEY}:devices`;
const $ = (id) => document.getElementById(id);
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};

// ---------------- state ----------------
let layout = vehicleLayout('classic-trainer');
const history = new History();
const selection = new Set();
let tool = 'select';
let extraProfiles = [];
let profiles = buildProfiles();
let profileProblems = [];
let devices = buildDevices();
let fileDevices = [];
let overlay = { warnings: [], showTiles: true, tiles: [], issues: [] };
let exportOverride = false;
let store = null;
let savedId = null, savedSnap = null;
let savedList = [];
let pendingDelete = null;
let clipboard = null;
let lastNudge = 0;
const prefs = { snapObjects: true, cutLines: true, demo: true, level: 0.5, laserUnits: 'mm', faceOutlines: false, showTiles: true, bodies: true, keepouts: false, ...(ls.get(LS_PREFS) || {}) };
let simT = 0;
let gaugeState = { ...DEFAULT_STATE };
// What you set with knobs, buttons and switches during Demo run. Laid over the pretend numbers, so a heading bug
// you turned stays put while the airplane flies on. Kept until the page reloads.
let controlState = {};

const savePrefs = () => ls.set(LS_PREFS, prefs);
const selected = () => layout.items.filter((it) => selection.has(it.id));
const status = (text) => { const el = $('status'); el.textContent = text; el.title = text; };
const isDirty = () => JSON.stringify(layout) !== savedSnap;
const units = () => layout.units;

// ---------------- the canvas ----------------
const app = {
  layout: () => layout,
  selection,
  profiles: () => profiles,
  state: () => gaugeState,
  tool: () => tool,
  options: () => prefs,
  begin() { history.record(layout); },
  end() { history.discardIfUnchanged(layout); changed(); },
  changedLive() { computeOverlay(); describeSelection(); },
  devices: () => devices,
  overlay: () => overlay,
  issues: () => overlay.issues,
  cornerHandles: () => !!layout.enclosure?.enabled,
  keepoutOf: (it) => (devices.byId[it.device] ? deviceGeometry(it, devices.byId[it.device], { web: layout.machine.web }).keepout : null),
  dropDevice(id, x, y) { addDevice(id, { x, y }); },
  constrain(items) { keepSlidesDown(items); },
  // extra snap targets while moving physical things: every other physical item grown by the minimum web, so an
  // edge can snap to "just far enough" as well as "touching"
  snapExtras(exclude) {
    const w = layout.machine.web;
    return layout.items.filter((it) => !exclude.has(it.id) && isPhysical(it)).map((it) => ({ x: it.x - w, y: it.y - w, w: it.w + 2 * w, h: it.h + 2 * w }));
  },
  undoGesture() { const prev = history.undo(layout); if (prev) { layout = prev; history.future.pop(); } changed(); },
  select(ids, mode = 'replace') {
    if (mode === 'replace') selection.clear();
    for (const id of ids) {
      if (mode === 'toggle' && selection.has(id)) selection.delete(id); else selection.add(id);
    }
    renderProps();
    view.render();
  },
  dropGauge(type, x, y) { addGauge(type, { x, y }); },
  // Knobs, buttons and switches work only during Demo run. Edit clicks always select and drag; Alt stays the
  // "place freely" key while dragging, so it is not also a controls key.
  controlsLive: () => prefs.demo && tool === 'select',
  operate(item, control, input) { operateControl(item, control, input); },
  createAt(kind, x0, y0, x1, y1) { createDrawn(kind, x0, y0, x1, y1); },
};
const view = new PanelView($('panel'), app);

// Call after every committed change: autosave the draft, refresh buttons, panes and the canvas.
const GEOMETRY = ['x', 'y', 'w', 'h', 'x1', 'y1', 'x2', 'y2', 'size', 'width', 'radius'];
const tidy = (v) => Math.round(v * 1e4) / 1e4;   // 0.0001 mm: keeps saved JSON free of float noise like 44.449999999

const isPhysical = (it) => it.kind === 'device' || (it.kind === 'gauge' && !!it.profile) || (it.kind === 'rect' && it.layer === 'cut');
const isSlide = (it) => it.kind === 'device' && devices.byId[it.device]?.kind === 'slide-in';
const turnable = (it) => !isSlide(it);
// a slide-in device's slot is open at the panel's lower edge, so it always sits on that edge
function keepSlidesDown(items) { for (const it of items) if (isSlide(it)) it.y = layout.panel.height - it.h; }

// The red minimum-web warnings and the seams shown on the canvas.
// The red minimum-web warnings, the seams and each tile's way on the bed, and the collisions.
function computeOverlay() {
  const cuts = collectCuts(layout, { profiles, devices });
  const m = layout.machine, locked = new Set(layout.tiling.locked || []);
  const cells = tileCells(layout, layout.tiling.seamsX, layout.tiling.seamsY);
  const reach = layout.enclosure?.enabled ? m.thickness + m.kerf : 0;
  const id = (t) => (cells.length > 1 ? t.id : 'P1');
  const tiles = cells.map((t) => {
    const need = tileNeed(t, layout.tiling.joint);
    const edges = (t.col === 0) + (t.col === t.cols - 1), edgesY = (t.row === 0) + (t.row === t.rows - 1);
    const full = { w: need.w + reach * edges, h: need.h + reach * edgesY };
    return { id: id(t), cell: { x: t.x0, y: t.y0, w: t.x1 - t.x0, h: t.y1 - t.y0 }, need: full, locked: locked.has(id(t)), fit: tileOrientation(full, m, { locked: locked.has(id(t)) }) };
  });
  const ribs = layout.enclosure?.enabled && layout.enclosure.back === 'ribs' ? placeRibs(layout, { profiles, devices, web: m.web, thickness: m.thickness }).xs : [];
  const issues = collisions(layout, { profiles, devices, web: m.web, thickness: m.thickness, ribs });
  overlay = { showTiles: prefs.showTiles, tiles, issues, warnings: checkClearance(layout, cuts, { web: m.web, seamsX: layout.tiling.seamsX, seamsY: layout.tiling.seamsY }) };
}

function changed({ props = true } = {}) {
  for (const id of [...selection]) if (!layout.items.some((it) => it.id === id)) selection.delete(id);
  keepSlidesDown(layout.items);
  for (const it of layout.items) for (const k of GEOMETRY) if (typeof it[k] === 'number') it[k] = tidy(it[k]);
  layout.tiling.seamsX = layout.tiling.seamsX.map(tidy); layout.tiling.seamsY = layout.tiling.seamsY.map(tidy);
  computeOverlay();
  ls.set(LS_DRAFT, { layout, savedId, savedSnap });
  $('undo-btn').disabled = !history.canUndo;
  $('redo-btn').disabled = !history.canRedo;
  const chip = $('save-state');
  chip.textContent = isDirty() ? 'Not saved' : 'Saved';
  chip.classList.toggle('ok', !isDirty());
  if (props) renderProps();
  else describeSelection();
  view.render();
}

// Replace the whole layout (preset, load, import, new) as one undoable step.
function replaceLayout(next, { id = null, snap = null, message } = {}) {
  history.record(layout);
  layout = next;
  savedId = id;
  savedSnap = snap;
  selection.clear();
  changed();
  if (message) status(message);
}

// ---------------- adding things ----------------
function defaultGaugeSize() {
  const want = layout.units === 'in' ? 3 * MM_PER_IN : 76;
  return Math.min(want, layout.panel.height * 0.45, layout.panel.width * 0.45);
}

// A gauge's box for a size: round gauges are square; rectangular ones keep their frame's shape, `size` wide
// (but no taller than a round one would be).
function gaugeBox(type, size, options = {}) {
  const a = aspectOf(type, options);
  return a >= 1 ? { w: Math.min(size * a, layout.panel.width * 0.9), h: Math.min(size * a, layout.panel.width * 0.9) / a } : { w: size * a, h: size };
}

function addGauge(type, at) {
  if (!GAUGES[type]) { status(`There is no gauge called "${type}".`); return; }
  const { w, h } = gaugeBox(type, defaultGaugeSize());
  let pos;
  if (at) {
    const box = { x: at[0] !== undefined ? at[0] : at.x, y: at[1] !== undefined ? at[1] : at.y, w, h };
    box.x -= w / 2; box.y -= h / 2;
    const snap = snapMove(box, { others: layout.items.map(bbox), panel: layout.panel, grid: layout.grid, objects: prefs.snapObjects, threshold: 7 / view.scale });
    pos = { x: snap.x, y: snap.y };
  } else {
    pos = findFreeSpot(layout, w, h, layout.grid.pitch || 6.35, layout.grid.pitch || 6.35);
  }
  history.record(layout);
  const it = makeItem(layout, 'gauge', { type, x: pos.x, y: pos.y, w, h });
  layout.items.push(it);
  selection.clear(); selection.add(it.id);
  changed();
  status(`Added ${GAUGES[type].title || type}. Drag it to move; drag a corner to resize; arrow keys nudge.`);
}

function addDevice(id, at) {
  const p = devices.byId[id];
  if (!p) { status(`There is no device called "${id}".`); return; }
  const { w, h } = deviceSize(p);
  let pos;
  if (at) {
    const box = { x: (at[0] ?? at.x) - w / 2, y: (at[1] ?? at.y) - h / 2, w, h };
    const snap = snapMove(box, { others: [...layout.items.map(bbox), ...app.snapExtras(new Set())], panel: layout.panel, grid: layout.grid, objects: prefs.snapObjects, threshold: 7 / view.scale });
    pos = { x: snap.x, y: snap.y };
  } else {
    pos = findFreeSpot(layout, w + 2 * layout.machine.web, h + 2 * layout.machine.web, layout.grid.pitch || 6.35, layout.machine.web);
    pos = { x: pos.x + layout.machine.web, y: pos.y + layout.machine.web };
  }
  history.record(layout);
  const it = makeItem(layout, 'device', { device: id, mount: defaultMount(p), x: pos.x, y: pos.y, w, h });
  layout.items.push(it);
  selection.clear(); selection.add(it.id);
  changed();
  const st = statusOf(p, it.mount);
  status(`Added ${p.name}${p.kind === 'slide-in' ? ' (it slides up into a slot from the panel\'s lower edge)' : ''}.${st === 'estimate' ? ' Some of its sizes are estimates: MEASURE BEFORE CUTTING (see Selection).' : ''}`);
}

function measureText(text, size, font) {
  const c = measureText.ctx || (measureText.ctx = document.createElement('canvas').getContext('2d'));
  c.font = `100px ${font || 'sans-serif'}`;
  return (c.measureText(text || ' ').width / 100) * size;
}

function fitText(it) {
  const w = measureText(it.text, it.size, it.font) + it.size * 0.8;
  const h = it.size * 1.5;
  const odd = (it.rot || 0) % 180 !== 0;
  const [cx, cy] = [it.x + it.w / 2, it.y + it.h / 2];
  const [bw, bh] = odd ? [h, w] : [w, h];
  if (it.align === 'left' && !odd) { it.w = bw; it.h = bh; it.y = cy - bh / 2; return; }
  if (it.align === 'right' && !odd) { const r = it.x + it.w; it.w = bw; it.h = bh; it.x = r - bw; it.y = cy - bh / 2; return; }
  Object.assign(it, { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh });
}

function createDrawn(kind, x0, y0, x1, y1) {
  history.record(layout);
  let it;
  if (kind === 'text') {
    const size = layout.units === 'in' ? 0.16 * MM_PER_IN : 4;
    it = makeItem(layout, 'text', { text: 'TEXT', size, x: x0, y: y0, w: 10, h: 6 });
    fitText(it);
    it.x = x0 - it.w / 2; it.y = y0 - it.h / 2;
  } else if (kind === 'line') {
    if (Math.hypot(x1 - x0, y1 - y0) < 1) { x1 = x0 + 25.4; y1 = y0; }
    it = makeItem(layout, 'line', { x1: x0, y1: y0, x2: x1, y2: y1 });
  } else {
    let w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    if (w < 2 || h < 2) { w = 25.4; h = 12.7; }
    it = makeItem(layout, 'rect', { x: Math.min(x0, x1), y: Math.min(y0, y1), w, h });
  }
  layout.items.push(it);
  selection.clear(); selection.add(it.id);
  setTool('select');
  changed();
  if (kind === 'text') { const f = document.querySelector('#sel-body [data-focus]'); f?.focus(); f?.select(); }
  status(kind === 'text' ? 'Type the engraving text in Selection on the right.' : `Added a ${kind === 'line' ? 'line' : 'rectangle'}.`);
}

function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  $('panel').style.cursor = t === 'select' ? 'default' : 'crosshair';
  if (t !== 'select') status(t === 'text' ? 'Click the panel where the text goes.' : `Drag on the panel to draw a ${t === 'line' ? 'line' : 'rectangle'}. Esc cancels.`);
}

// ---------------- editing the selection ----------------
function edit(fn, { props = true } = {}) {
  history.record(layout);
  fn();
  history.discardIfUnchanged(layout);
  changed({ props });
}

function deleteSelection() {
  if (!selection.size) return;
  const n = selection.size;
  edit(() => { layout.items = layout.items.filter((it) => !selection.has(it.id)); selection.clear(); });
  status(`Deleted ${n} item${n > 1 ? 's' : ''}. Ctrl+Z brings ${n > 1 ? 'them' : 'it'} back.`);
}

function duplicateItems(items, offset = 6.35) {
  if (!items.length) return;
  edit(() => {
    selection.clear();
    for (const src of items) {
      const it = clone(src);
      it.id = newId(layout, it.kind);
      moveItem(it, offset, offset);
      layout.items.push(it);
      selection.add(it.id);
    }
  });
}

function nudge(dx, dy) {
  if (!selection.size) return;
  const now = performance.now();
  if (now - lastNudge > 700) history.record(layout);
  lastNudge = now;
  for (const it of selected()) moveItem(it, dx, dy);
  changed({ props: false });
}

function reorder(dir) {
  edit(() => {
    const sel = selected();
    const rest = layout.items.filter((it) => !selection.has(it.id));
    layout.items = dir > 0 ? [...rest, ...sel] : [...sel, ...rest];
  });
}

function setProfile(it, id) {
  it.profile = id || null;
  const p = id ? profiles.byId[id] : null;
  const size = p ? bezelSizeMM(p) : null;
  if (size) {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    const odd = (it.rot || 0) % 180 !== 0;
    const [w, h] = odd ? [size.h, size.w] : [size.w, size.h];
    Object.assign(it, { x: cx - w / 2, y: cy - h / 2, w, h });
  }
}

// ---------------- properties pane ----------------
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
    else if (k === 'text') e.textContent = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return e;
};
const field = (label, ...control) => el('label', { class: 'field' }, el('span', { text: label }), ...control);

// A length box in the panel's units. onSet(mm) runs on change.
function lengthInput(mm, onSet, { min = null } = {}) {
  const inp = el('input', { type: 'number', step: units() === 'in' ? '0.001' : '0.1', value: show(mm, units()), autocomplete: 'off', 'data-1p-ignore': true, 'data-lpignore': 'true' });
  inp.addEventListener('change', () => {
    const v = Number(inp.value);
    if (!Number.isFinite(v) || (min !== null && toMM(v, units()) < min)) { status(`Please type a number${min !== null ? ` of at least ${show(min, units())} ${units()}` : ''}.`); inp.value = show(mm, units()); return; }
    onSet(toMM(v, units()));
  });
  return inp;
}

function textInput(value, onLive, attrs = {}) {
  const inp = el('input', { type: 'text', value, autocomplete: 'off', 'data-1p-ignore': true, 'data-lpignore': 'true', ...attrs });
  let recorded = false;
  inp.addEventListener('focus', () => { recorded = false; });
  inp.addEventListener('input', () => {
    if (!recorded) { history.record(layout); recorded = true; }
    onLive(inp.value);
    changed({ props: false });
  });
  return inp;
}

function seg(options, current, onPick, label) {
  return el('span', { class: 'seg', role: 'group', 'aria-label': label },
    options.map(([value, text]) => el('button', { type: 'button', 'aria-pressed': String(value === current), on: { click: () => onPick(value) } }, text)));
}

function rotateButtons(items) {
  return el('span', { class: 'row' },
    el('button', { type: 'button', title: 'Turn a quarter left (Shift+R)', on: { click: () => edit(() => items.filter(turnable).forEach((it) => rotateItem(it, 3))) } }, '\u21BA 90\u00b0'),
    el('button', { type: 'button', title: 'Turn a quarter right (R)', on: { click: () => edit(() => items.filter(turnable).forEach((it) => rotateItem(it, 1))) } }, '\u21BB 90\u00b0'),
    el('span', { class: 'small', text: `now ${items[0].kind === 'line' ? '-' : (items[0].rot || 0) + '\u00b0'}` }));
}

function actionRow() {
  return el('div', { class: 'row' },
    el('button', { type: 'button', title: 'Ctrl+D', on: { click: () => duplicateItems(selected()) } }, 'Duplicate'),
    el('button', { type: 'button', title: 'Bring to front', on: { click: () => reorder(1) } }, 'Front'),
    el('button', { type: 'button', title: 'Send to back', on: { click: () => reorder(-1) } }, 'Back'),
    el('button', { type: 'button', class: 'danger', title: 'Delete (Del)', on: { click: deleteSelection } }, 'Delete'));
}

function renderProps() {
  renderIssues();
  renderSelection();
  renderPanelProps();
  renderLaserProps();
  renderWallProps();
  renderEnclosureProps();
  renderSaved();
}

// ---- issues: collisions (errors, they block the laser files) and warnings, each one clickable
function renderIssues() {
  const body = $('issues-body');
  body.replaceChildren();
  const errs = overlay.issues.filter((q) => q.level === 'error');
  const warns = overlay.warnings;
  const sum = $('issues-sum');
  sum.textContent = errs.length ? `Issues: ${errs.length} collision${errs.length === 1 ? '' : 's'}` : warns.length ? `Issues: ${warns.length} warning${warns.length === 1 ? '' : 's'}` : 'Issues: none';
  $('issues-section').classList.toggle('has-errors', errs.length > 0);
  if (errs.length) $('issues-section').open = true;
  const opt = (label, key, title) => el('label', { class: 'check', title }, el('input', { type: 'checkbox', checked: prefs[key] !== false, on: { change: (e) => { prefs[key] = e.target.checked; savePrefs(); view.render(); } } }), label);
  body.append(el('div', { class: 'row tight' }, opt('Device bodies', 'bodies', 'Show slide-in devices\' whole front view over the panel'), opt('Room behind', 'keepouts', 'Show the room each faceplate device needs behind the panel')));
  if (!errs.length && !warns.length) { body.append(el('p', { class: 'small', text: 'No collisions, and every hole has its minimum web.' })); return; }
  const pick = (ids) => () => { const real = ids.filter((i) => layout.items.some((it) => it.id === i)); if (real.length) app.select(real); };
  body.append(el('ul', { class: 'issue-list' },
    ...errs.map((q) => el('li', { class: 'err' }, el('button', { type: 'button', class: 'link', title: 'Select these items', on: { click: pick(q.ids) } }, q.message))),
    ...warns.slice(0, 12).map((q) => el('li', { class: 'wrn' }, el('button', { type: 'button', class: 'link', on: { click: pick(q.ids || []) } }, q.message))),
    warns.length > 12 ? el('li', { class: 'wrn', text: `...and ${warns.length - 12} more.` }) : ''));
  if (errs.length) body.append(el('p', { class: 'small', text: 'Collisions block the laser files until you fix them, or tick "Export anyway" in Export.' }));
}

// ---- the enclosure: frame walls, base, back, tilt
function renderEnclosureProps() {
  const body = $('enclosure-body');
  body.replaceChildren();
  const e = layout.enclosure, u = units(), t = layout.machine.thickness;
  const set = (fn) => edit(fn);
  body.append(el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: e.enabled, on: { change: (ev) => set(() => { e.enabled = ev.target.checked; }) } }), 'Base and frame around the dashboard'));
  if (!e.enabled) { body.append(el('p', { class: 'small', text: 'A box for the whole dashboard: walls all round the panel (round corners are cut as kerf-bent strips that bend from flat sheet), a base, a back brace or ribs, and a tilt so the panel leans back. All its parts are tiled to the bed and numbered.' })); return; }
  const slides = layout.items.some((it) => it.kind === 'device' && devices.byId[it.device]?.kind === 'slide-in');
  const C = enclosureCorners(layout);
  body.append(
    el('div', { class: 'field' }, el('span', { text: `Depth (${u})` }), lengthInput(e.depth, (v) => set(() => { e.depth = v; }), { min: 20 })),
    el('div', { class: 'field' }, el('span', { text: `Rim (${u})` }), lengthInput(e.setback, (v) => set(() => { e.setback = v; }))),
    el('div', { class: 'field' }, el('span', { text: 'Tilt (deg)' }), numberInput(e.tilt, (v) => set(() => { e.tilt = Math.min(45, v); }), { step: 1, label: 'Tilt in degrees' })),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: e.top, on: { change: (ev) => set(() => { e.top = ev.target.checked; }) } }), 'Top lip'),
    el('div', { class: 'field' }, el('span', { text: 'Bottom' }), el('select', { 'aria-label': 'Bottom of the enclosure', on: { change: (ev) => set(() => { e.bottom = ev.target.value; }) } },
      [['base', 'Base plate'], ['lip', 'Bottom lip'], ['none', 'Nothing']].map(([v, txt]) => el('option', { value: v, selected: e.bottom === v, disabled: v === 'lip' && (slides || e.tilt > 0) }, txt + (v === 'lip' && (slides || e.tilt > 0) ? ' (not with slide-ins or tilt)' : ''))))),
    e.bottom === 'base' ? el('div', { class: 'field' }, el('span', { text: `Base depth (${u})` }), lengthInput(e.baseDepth, (v) => set(() => { e.baseDepth = v; }), { min: 40 })) : '',
    el('div', { class: 'field' }, el('span', { text: 'Curves' }), seg([['kerf', 'Kerf-bent'], ['ribs', 'Ring stacks']], e.curve, (v) => set(() => { e.curve = v; }), 'How round corners are made')),
    el('div', { class: 'field' }, el('span', { text: 'Back' }), seg([['none', 'None'], ['brace', 'Brace'], ['ribs', 'Ribs']], e.back, (v) => set(() => { e.back = v; }), 'Stiffening at the back')),
    e.back === 'brace' ? el('div', { class: 'field' }, el('span', { text: `Brace (${u})` }), lengthInput(e.braceH, (v) => set(() => { e.braceH = v; }), { min: 20 })) : '',
    el('h4', { text: 'Corners' }),
    el('p', { class: 'small', text: 'Or drag the orange handles on the panel\'s corners. A corner can be round only where both of its walls are there.' }),
    ...CORNER_NAMES.map((name, i) => el('div', { class: 'field' }, el('span', { text: name }),
      C[i].exists ? el('div', { class: 'pair' },
        seg([['hard', 'Hard'], ['round', 'Round']], e.corners[i].style, (v) => set(() => { e.corners[i] = { style: v, r: v === 'round' ? (e.corners[i].r || 40) : 0 }; }), `${name} corner`),
        e.corners[i].style === 'round' ? lengthInput(e.corners[i].r, (v) => set(() => { e.corners[i].r = v; }), { min: 4 }) : el('span', { class: 'small', text: 'finger joint' }))
        : el('span', { class: 'small', text: 'no wall on one side' }))));
  // side view: the tilt, the walls' slanted lower ends and the base
  const sv = el('div', { class: 'wall-top' });
  sv.innerHTML = sideViewSVG(layout);
  body.append(el('h4', { text: 'Side view' }), sv);
  // the first kerf-bent strip, laid flat: the living hinge you will cut
  const res = enclosureParts(layout, { thickness: t, kerf: layout.machine.kerf });
  const bent = res.parts.find((p) => p.bends?.length);
  if (bent) {
    const fv = el('div', { class: 'wall-top hinge-view' });
    fv.innerHTML = stripSVG(bent);
    body.append(el('h4', { text: `${bent.id} laid flat (${Math.round(bent.length)} mm)` }), fv);
  }
  body.append(el('p', { class: 'small', text: `${res.parts.length} parts before splitting to the bed: ${res.parts.map((p) => `${p.id} ${p.name}`).join('; ')}.` }),
    ...res.warnings.map((w) => el('p', { class: 'note', text: w })),
    el('div', { class: 'row' }, el('button', { type: 'button', on: { click: open3D } }, '3D view...')));
}

// A flat strip as a small SVG (for the pane): outline, slits in orange, slots.
function stripSVG(p) {
  const W = 260, k = (W - 8) / p.length, H = p.height * k + 8;
  const f = (v) => Math.round(v * 10) / 10;
  const P = (pts) => pts.map(([x, y]) => `${f(4 + x * k)},${f(4 + y * k)}`).join(' ');
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f(H)}" width="${W}" height="${f(H)}" role="img" aria-label="Frame strip laid flat, with its bending slits">`];
  out.push(`<polygon points="${P(p.outline)}" fill="#2c3238" stroke="#d7dde3" stroke-width="0.8"/>`);
  for (const l of p.cutLines) out.push(`<polyline points="${P(l)}" fill="none" stroke="#ff9f43" stroke-width="0.6"/>`);
  for (const h of p.holes) if (h.type === 'poly') out.push(`<polygon points="${P(h.pts)}" fill="#0f1317" stroke="#9fd0ff" stroke-width="0.6"/>`);
  out.push('</svg>');
  return out.join('');
}

// The enclosure from the side (looking at the left wall): the panel leaning back, the wall, the base.
function sideViewSVG(L) {
  const e = L.enclosure, H = L.panel.height, D = e.depth, sb = e.setback || 0, th = (e.tilt * Math.PI) / 180;
  const up = [-Math.sin(th), Math.cos(th)], back = [-Math.cos(th), -Math.sin(th)];
  const P = (u, v) => [up[0] * u + back[0] * (v - sb), up[1] * u + back[1] * (v - sb)];   // world (h forward, height)
  const wall = [P(slantU(0, sb, e.tilt), 0), P(H + (e.top ? L.machine.thickness : 0), 0), P(H + (e.top ? L.machine.thickness : 0), D), P(slantU(D, sb, e.tilt), D)];
  const panel = [P(0, sb), P(H, sb), P(H, sb + L.machine.thickness), P(0, sb + L.machine.thickness)];
  const pts = [...wall, ...panel];
  const baseB = e.bottom === 'base' ? Math.max(e.baseDepth, (D - sb) / Math.cos(th) + 16) : 0;
  const xs = [...pts.map((q) => q[0]), -baseB, 10], ys = [...pts.map((q) => q[1]), -4];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const Wpx = 260, k = Math.min((Wpx - 16) / (x1 - x0), 150 / (y1 - y0)), Hpx = (y1 - y0) * k + 16;
  const X = (x) => 8 + (x - x0) * k, Y = (y) => Hpx - 8 - (y - y0) * k;
  const poly = (q, fill, stroke) => `<polygon points="${q.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wpx} ${Hpx.toFixed(1)}" width="${Wpx}" height="${Hpx.toFixed(1)}" role="img" aria-label="The enclosure from the side, the panel leaning back ${e.tilt} degrees">`];
  out.push(`<line x1="${X(x0)}" y1="${Y(0)}" x2="${X(x1)}" y2="${Y(0)}" stroke="#555" stroke-width="1"/>`);
  if (e.bottom === 'base') out.push(poly([[-baseB, 0], [Math.min(0, P(0, 0)[0]) + 6, 0], [Math.min(0, P(0, 0)[0]) + 6, -3], [-baseB, -3]], '#5b4d32', '#8b7a52'));
  out.push(poly(wall, '#3a3326', '#c9a45c'), poly(panel, '#4ea1ff', '#9fd0ff'));
  out.push('</svg>');
  return out.join('');
}

function describeSelection() {
  // cheap refresh during a drag: just the position numbers
  const sel = selected();
  if (sel.length !== 1) return;
  const b = bbox(sel[0]);
  const xs = document.querySelectorAll('#sel-body [data-pos]');
  xs.forEach((inp) => { if (document.activeElement !== inp) inp.value = show(inp.dataset.pos === 'x' ? b.x : inp.dataset.pos === 'y' ? b.y : inp.dataset.pos === 'w' ? b.w : b.h, units()); });
}

function renderSelection() {
  const body = $('sel-body');
  body.replaceChildren();
  const sel = selected();
  const u = units();
  if (!sel.length) {
    body.append(
      el('p', { class: 'small', text: 'Nothing selected. Click an item on the panel, or drag across empty space to pick several.' }),
      el('p', { class: 'small', text: 'Keys: arrows nudge (Shift = bigger), R turns, Del deletes, Ctrl+D duplicates, Ctrl+Z / Ctrl+Shift+Z undo and redo, Alt while dragging turns snapping off. During Demo run, click or scroll a gauge\'s knobs, buttons and switches to work them.' }));
    return;
  }
  if (sel.length > 1) {
    const al = (edge, text, title) => el('button', { type: 'button', title, on: { click: () => edit(() => alignItems(sel, edge)) } }, text);
    body.append(
      el('p', { class: 'small', text: `${sel.length} items selected. Drag any of them to move them together.` }),
      el('div', { class: 'row' }, al('left', 'Left', 'Align left edges'), al('hcenter', 'Center', 'Align centers across'), al('right', 'Right', 'Align right edges')),
      el('div', { class: 'row' }, al('top', 'Top', 'Align top edges'), al('vcenter', 'Middle', 'Align middles'), al('bottom', 'Bottom', 'Align bottom edges')),
      el('div', { class: 'row' },
        el('button', { type: 'button', disabled: sel.length < 3, on: { click: () => edit(() => distributeItems(sel, 'x')) } }, 'Space across'),
        el('button', { type: 'button', disabled: sel.length < 3, on: { click: () => edit(() => distributeItems(sel, 'y')) } }, 'Space down')),
      rotateButtons(sel), actionRow());
    return;
  }
  const it = sel[0];
  const b = bbox(it);
  const pos = (key, mm, set) => { const i = lengthInput(mm, set); i.dataset.pos = key; return i; };
  const xy = el('div', { class: 'pair' },
    pos('x', b.x, (v) => edit(() => moveItem(it, v - bbox(it).x, 0))),
    pos('y', b.y, (v) => edit(() => moveItem(it, 0, v - bbox(it).y))));

  if (it.kind === 'gauge') {
    const g = GAUGES[it.type];
    const typeSel = el('select', { on: { change: (e) => edit(() => {
      it.type = e.target.value; it.options = {};
      if (!it.profile || !bezelSizeMM(profiles.byId[it.profile] || {})) {        // take the new gauge's shape
        const odd = (it.rot || 0) % 180 !== 0;
        const box = gaugeBox(it.type, Math.max(it.w, it.h));
        const [bw, bh] = odd ? [box.h, box.w] : [box.w, box.h];
        Object.assign(it, { x: it.x + (it.w - bw) / 2, y: it.y + (it.h - bh) / 2, w: bw, h: bh });
      }
    }) } },
      gaugeList().map((q) => el('option', { value: q.type, selected: q.type === it.type }, `${q.title} (${q.category})`)));
    const profSel = el('select', { 'aria-label': 'Physical cutout', on: { change: (e) => edit(() => setProfile(it, e.target.value)) } },
      el('option', { value: '', selected: !it.profile }, 'None (screen only)'),
      profiles.list.map((p) => el('option', { value: p.id, selected: p.id === it.profile }, `${p.name}${g?.physical === p.id ? ' (suggested)' : ''}`)));
    const p = it.profile && profiles.byId[it.profile];
    body.append(
      el('div', { class: 'field' }, el('span', { text: 'Gauge' }), typeSel),
      el('div', { class: 'field' }, el('span', { text: `X, Y (${u})` }), xy),
      el('div', { class: 'field' }, el('span', { text: `Size (${u})` }),
        p && bezelSizeMM(p) ? el('span', { class: 'small', text: `${show(it.w, u)} x ${show(it.h, u)}, set by the cutout` })
          : pos('w', it.w, (v) => edit(() => {
            const cx = it.x + it.w / 2, cy = it.y + it.h / 2, k = it.h / it.w;   // width; height keeps the shape
            Object.assign(it, { w: v, h: v * k, x: cx - v / 2, y: cy - (v * k) / 2 });
          }))),
      el('div', { class: 'field' }, el('span', { text: 'Turn' }), rotateButtons([it])),
      el('div', { class: 'field' }, el('span', { text: 'Cutout' }), profSel),
      p ? el('p', { class: 'note', text: p.note || 'Verify against your part before cutting.' }) : el('p', { class: 'small', text: 'Screen only: no cutout in the laser file. Pick a cutout to make it a real instrument hole.' }));
    if (p && p.cutout.fromItem) {
      const c = it.cutout || {};
      const setC = (k) => (v) => edit(() => { it.cutout = { ...(it.cutout || {}), [k]: v }; });
      body.append(
        el('div', { class: 'field' }, el('span', { text: `W, H (${u})` }), el('div', { class: 'pair' },
          pos('w', it.w, (v) => edit(() => { it.w = v; })), pos('h', it.h, (v) => edit(() => { it.h = v; })))),
        el('div', { class: 'field' }, el('span', { text: `Inset (${u})` }), lengthInput(c.inset ?? 0, setC('inset'))),
        el('div', { class: 'field' }, el('span', { text: `Corner (${u})` }), lengthInput(c.radius ?? 0, setC('radius'))),
        el('div', { class: 'field' }, el('span', { text: `Screws (${u})` }), el('div', { class: 'pair' },
          lengthInput(c.holeDiameter ?? 0, setC('holeDiameter')), lengthInput(c.holeOffset ?? 4, setC('holeOffset')))),
        el('p', { class: 'small', text: 'Screws: hole diameter (0 = none), then distance in from each corner.' }));
    }
    if (g?.about) body.append(el('p', { class: 'about', text: g.about }));
    const ta = el('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'Gauge options JSON' });
    ta.value = JSON.stringify(it.options || {}, null, 1);
    body.append(el('details', {}, el('summary', { text: 'Options (JSON)' }),
      el('p', { class: 'small', text: `Over the defaults: ${JSON.stringify(g?.options || {})}` }), ta,
      el('div', { class: 'row' }, el('button', { type: 'button', on: { click: () => {
        try { const o = JSON.parse(ta.value || '{}'); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(); edit(() => { it.options = o; }); status('Options applied.'); }
        catch { status('Options must be a JSON object, like {"max": 200}.'); }
      } } }, 'Apply options'))));
  } else if (it.kind === 'device') {
    renderDeviceSelection(body, it, xy);
  } else if (it.kind === 'text') {
    body.append(
      el('div', { class: 'field' }, el('span', { text: 'Text' }), textInput(it.text, (v) => { it.text = v; fitText(it); }, { 'data-focus': true })),
      el('div', { class: 'field' }, el('span', { text: `Size (${u})` }), lengthInput(it.size, (v) => edit(() => { it.size = v; fitText(it); }), { min: 0.5 })),
      el('div', { class: 'field' }, el('span', { text: 'Align' }), seg([['left', 'Left'], ['center', 'Center'], ['right', 'Right']], it.align, (v) => edit(() => { it.align = v; }), 'Text alignment')),
      el('div', { class: 'field' }, el('span', { text: 'Font' }), el('select', { on: { change: (e) => edit(() => { it.font = e.target.value; fitText(it); }) } },
        [['sans-serif', 'Sans serif'], ['serif', 'Serif'], ['monospace', 'Monospace']].map(([v, t]) => el('option', { value: v, selected: it.font === v }, t)))),
      el('div', { class: 'field' }, el('span', { text: `X, Y (${u})` }), xy),
      el('div', { class: 'field' }, el('span', { text: `Box W (${u})` }), pos('w', it.w, (v) => edit(() => { it.w = v; }))),
      el('div', { class: 'field' }, el('span', { text: 'Turn' }), rotateButtons([it])),
      el('p', { class: 'small', text: 'Engraved. Laser software may swap fonts; convert text to paths there if it looks different.' }));
  } else if (it.kind === 'line') {
    const set = (k) => (v) => edit(() => { it[k] = v; });
    body.append(
      el('div', { class: 'field' }, el('span', { text: `Start (${u})` }), el('div', { class: 'pair' }, lengthInput(it.x1, set('x1')), lengthInput(it.y1, set('y1')))),
      el('div', { class: 'field' }, el('span', { text: `End (${u})` }), el('div', { class: 'pair' }, lengthInput(it.x2, set('x2')), lengthInput(it.y2, set('y2')))),
      el('div', { class: 'field' }, el('span', { text: `Width (${u})` }), lengthInput(it.width, set('width'), { min: 0.05 })),
      el('div', { class: 'field' }, el('span', { text: 'Turn' }), rotateButtons([it])),
      el('p', { class: 'small', text: 'Engraved line. Drag either end handle to move that end.' }));
  } else if (it.kind === 'rect') {
    body.append(
      el('div', { class: 'field' }, el('span', { text: `X, Y (${u})` }), xy),
      el('div', { class: 'field' }, el('span', { text: `W, H (${u})` }), el('div', { class: 'pair' },
        pos('w', it.w, (v) => edit(() => { it.w = v; })), pos('h', it.h, (v) => edit(() => { it.h = v; })))),
      el('div', { class: 'field' }, el('span', { text: 'Layer' }), seg([['engrave', 'Engrave'], ['cut', 'Cut']], it.layer, (v) => edit(() => { it.layer = v; }), 'Laser layer')),
      el('div', { class: 'field' }, el('span', { text: `Line (${u})` }), lengthInput(it.width, (v) => edit(() => { it.width = v; }), { min: 0.05 })),
      el('div', { class: 'field' }, el('span', { text: `Corner (${u})` }), lengthInput(it.radius || 0, (v) => edit(() => { it.radius = Math.max(0, v); }))),
      el('p', { class: 'small', text: it.layer === 'cut' ? 'Cut: the laser cuts this outline (a hole, for a switch or a display).' : 'Engrave: an outline drawn on the panel.' }));
  }
  body.append(actionRow());
}

const STATUS_TEXT = { measured: 'Measured by owner', published: 'From the maker\'s published data', estimate: 'Estimate: MEASURE BEFORE CUTTING' };
const badge = (st) => el('span', { class: `badge ${st}`, text: STATUS_TEXT[st] || st });
const sourceList = (srcs) => el('ul', { class: 'sources' }, srcs.map((q) => el('li', {},
  el('span', { class: `dot ${q.kind}`, title: KIND_LABEL[q.kind] || q.kind }), ' ',
  q.url ? el('a', { href: q.url, target: '_blank', rel: 'noopener', text: q.title }) : q.title)));

function renderDeviceSelection(body, it, xy) {
  const p = devices.byId[it.device];
  const u = units();
  if (!p) { body.append(el('p', { class: 'note', text: `Unknown device "${it.device}". Add its measured profile with Measure it (Your hardware, on the left).` })); return; }
  const g = deviceGeometry(it, p);
  const mounts = mountsOf(p);
  body.append(
    el('div', { class: 'field' }, el('span', { text: 'Device' }), el('strong', { text: p.name })),
    el('div', { class: 'field' }, el('span', { text: 'Sizes' }), badge(g.status)),
    g.unverified.length ? el('p', { class: 'note', text: `Not verified: ${g.unverified.join(', ')}. Measure your device and enter it with Measure it before cutting.` }) : '',
    mounts.length > 1 ? el('div', { class: 'field' }, el('span', { text: 'Fitted' }), el('select', { 'aria-label': 'How it is fitted', on: { change: (e) => edit(() => { it.mount = e.target.value; }) } },
      mounts.map((m) => el('option', { value: m, selected: m === it.mount }, MOUNT_LABEL[m])))) : el('p', { class: 'small', text: MOUNT_LABEL[mounts[0]] + (p.kind === 'slide-in' ? ': the slot is open at the panel\'s lower edge, so it stays on that edge.' : '.') }),
    g.mount === 'open' ? earControls(it, p) : '',
    ...g.problems.map((m2) => el('p', { class: 'note', text: m2 })),
    el('div', { class: 'field' }, el('span', { text: `X, Y (${u})` }), xy),
    el('div', { class: 'field' }, el('span', { text: `Size (${u})` }), el('span', { class: 'small', text: `${show(it.w, u)} x ${show(it.h, u)} (its real size)` })),
    p.kind === 'slide-in' && g.body ? el('p', { class: 'small', text: `Its housing slides in through the slot and sits behind and under the panel (${show(g.body.depthBehind, u)} ${u} deep). On the pilot's side its handle or levers stand ${show(g.body.h, u)} ${u} tall and reach ${show(g.body.depthFront, u)} ${u} out: that is the see-through shape over the panel, so keep gauges and devices out of it. The split is an estimate.` }) : '',
    p.kind === 'slide-in' ? '' : el('div', { class: 'field' }, el('span', { text: 'Turn' }), rotateButtons([it])),
    el('p', { class: 'small', text: `Cuts: ${g.cuts.length} opening${g.cuts.length === 1 ? '' : 's'}, ${g.holes.length} screw hole${g.holes.length === 1 ? '' : 's'}${p.holes?.screw ? ` (${p.holes.screw})` : ''}. Behind the panel it needs ${show(g.keepout?.w || 0, u)} x ${show(g.keepout?.h || 0, u)} ${u}, ${show(g.keepout?.depth || 0, u)} ${u} deep (dotted box).` }),
    el('details', {}, el('summary', { text: 'Where these numbers come from' }), sourceList(sourcesUsed(p, it.mount))),
    el('div', { class: 'row' }, el('button', { type: 'button', title: 'Open the Measure it form with this device\'s numbers, to correct them with your own measurements', on: { click: () => openMeasure(p) } }, 'Measure it...')));
}

// "Open face with screw ears" settings for one device: ear radius (auto = 2.5 x the hole radius, at least the
// hole radius plus the minimum web), the screw hole and the margin round the face.
function earControls(it, p) {
  const e = { ...EAR_DEFAULTS, ...(it.ears || {}) };
  const R = earRadius(e, layout.machine.web);
  const setE = (k) => (v) => edit(() => { it.ears = { ...(it.ears || {}), [k]: v }; });
  return el('div', { class: 'ear-box' },
    el('p', { class: 'small', text: 'One big opening shows the whole face; round ears reach in at each screw.' }),
    el('div', { class: 'field' }, el('span', { text: 'Ear radius (mm)' }), el('div', { class: 'pair' },
      numberInput(it.ears?.r || R, setE('r'), { step: 0.5, min: 1, label: 'Ear radius in mm' }),
      el('button', { type: 'button', title: 'Back to the automatic size', disabled: !it.ears?.r, on: { click: () => edit(() => { const n2 = { ...(it.ears || {}) }; delete n2.r; it.ears = n2; }) } }, 'Auto'))),
    el('div', { class: 'field' }, el('span', { text: 'Screw hole (mm)' }), numberInput(e.hole, setE('hole'), { step: 0.1, min: 1, label: 'Screw hole diameter in mm' })),
    el('div', { class: 'field' }, el('span', { text: 'Face margin (mm)' }), numberInput(e.margin, setE('margin'), { step: 0.5, min: 0, label: 'Margin round the face in mm' })),
    el('p', { class: 'small', text: `Ears ${R.toFixed(2)} mm: at least ${(R - e.hole / 2).toFixed(1)} mm of wood round each ${e.hole} mm hole (minimum web ${layout.machine.web} mm).${it.ears?.r && it.ears.r < e.hole / 2 + layout.machine.web ? ' Raised to keep the minimum web.' : ''}` }));
}

function renderPanelProps() {
  const body = $('panel-body');
  body.replaceChildren();
  const P = layout.panel, u = units();
  const check = (label, on, set, title) => el('label', { class: 'check', title }, el('input', { type: 'checkbox', checked: on, on: { change: (e) => set(e.target.checked) } }), label);
  const color = el('input', { type: 'color', value: P.color, 'aria-label': 'Panel color', style: 'width:56px;padding:2px;min-height:32px', on: { change: (e) => edit(() => { P.color = e.target.value; }) } });
  body.append(
    el('div', { class: 'field' }, el('span', { text: 'Name' }), textInput(layout.name, (v) => { layout.name = v; })),
    el('div', { class: 'field' }, el('span', { text: 'Units' }), seg([['in', 'inches'], ['mm', 'mm']], u, (v) => edit(() => { layout.units = v; }), 'Units shown')),
    el('div', { class: 'field' }, el('span', { text: `W, H (${u})` }), el('div', { class: 'pair' },
      lengthInput(P.width, (v) => edit(() => { const k = v / P.width; layout.wall.points.forEach((q) => { q.x = Math.round(q.x * k * 10) / 10; }); P.width = v; }), { min: 10 }), lengthInput(P.height, (v) => edit(() => { P.height = v; }), { min: 10 }))),
    el('div', { class: 'field' }, el('span', { text: `Corner (${u})` }), lengthInput(P.radius || 0, (v) => edit(() => { P.radius = Math.max(0, v); }))),
    el('div', { class: 'field' }, el('span', { text: 'Color' }), color),
    el('div', { class: 'field' }, el('span', { text: `Grid (${u})` }), lengthInput(layout.grid.pitch, (v) => edit(() => { layout.grid.pitch = v; }), { min: 0.5 })),
    el('div', { class: 'row' },
      check('Show grid', layout.grid.show, (v) => edit(() => { layout.grid.show = v; })),
      check('Snap to grid', layout.grid.snap, (v) => edit(() => { layout.grid.snap = v; }))),
    el('div', { class: 'row' },
      check('Snap to items', prefs.snapObjects, (v) => { prefs.snapObjects = v; savePrefs(); }, 'Edges, centers and equal spacing'),
      check('Show cut lines', prefs.cutLines, (v) => { prefs.cutLines = v; savePrefs(); view.render(); }, 'Bezel outline and screw holes of physical gauges')),
    el('p', { class: 'small', text: `Cutout profiles: ${profiles.list.length - extraProfiles.length} standard${extraProfiles.length ? ` + ${extraProfiles.length} of yours` : ''}.` }),
    profileProblems.length ? el('p', { class: 'note', text: `Skipped profiles: ${profileProblems.join(' | ')}` }) : '',
    el('div', { class: 'row' }, el('label', { class: 'file-btn', title: 'A JSON file like profiles/my-panels.json' }, 'Add measured profiles...',
      el('input', { type: 'file', accept: '.json,application/json', on: { change: (e) => loadProfileFile(e.target) } }))));
}

// ---- laser bed, tiles and joints
function numberInput(value, onSet, { step = 0.1, min = 0, label } = {}) {
  const inp = el('input', { type: 'number', step, min, value: Math.round(value * 1000) / 1000, 'aria-label': label });
  inp.addEventListener('change', () => { const v = Number(inp.value); if (!Number.isFinite(v) || v < min) { status(`Please type a number of at least ${min}.`); inp.value = value; return; } onSet(v); });
  return inp;
}

function splitToFit() {
  const ctx = { profiles, devices };
  const r = autoSeams(layout, { machine: layout.machine, joint: layout.tiling.joint, avoid: avoidBoxes(layout, ctx), cuts: collectCuts(layout, ctx) });
  edit(() => { layout.tiling.seamsX = r.seamsX; layout.tiling.seamsY = r.seamsY; });
  const n = (r.seamsX.length + 1) * (r.seamsY.length + 1);
  status(r.errors.length ? r.errors.join(' ') : n === 1 ? 'The panel fits the bed in one piece: no seams needed.' : `Split into ${n} tiles. Drag a blue seam to move it; red marks show anything too close to it.`);
}

function renderLaserProps() {
  const body = $('laser-body');
  body.replaceChildren();
  const m = layout.machine, u = units();
  const preset = MACHINE_PRESETS.find((q) => q.id === m.preset) || MACHINE_PRESETS.at(-1);
  const setM = (k) => (v) => edit(() => { m[k] = v; if (['materialW', 'materialH', 'cutW', 'cutH'].includes(k)) m.preset = 'custom'; });
  const us = usable(m);
  const cells = tileCells(layout, layout.tiling.seamsX, layout.tiling.seamsY);
  const big = oversizeTiles(layout, layout.tiling.seamsX, layout.tiling.seamsY, m, layout.tiling.joint);
  body.append(
    el('div', { class: 'field' }, el('span', { text: 'Laser' }), el('select', { 'aria-label': 'Laser cutter', on: { change: (e) => edit(() => { Object.assign(m, applyPreset(m, e.target.value)); }) } },
      MACHINE_PRESETS.map((q) => el('option', { value: q.id, selected: q.id === m.preset, title: q.long }, q.name)))),
    el('p', { class: 'small', text: preset.long }),
    el('label', { class: 'check', title: preset.passthroughAvailable ? 'Material feeds through a slot in the front: parts can be as long as you like' : 'This machine has no passthrough slot' },
      el('input', { type: 'checkbox', checked: passthroughOn(m), disabled: !preset.passthroughAvailable, on: { change: (e) => edit(() => { m.passthrough = e.target.checked; }) } }), 'Passthrough slot (long parts, up to 1/4 in thick)'),
    m.preset === 'custom' ? [
      el('div', { class: 'field' }, el('span', { text: `Sheet (${u})` }), el('div', { class: 'pair' }, lengthInput(m.materialW, setM('materialW'), { min: 20 }), lengthInput(m.materialH, setM('materialH'), { min: 20 }))),
      el('div', { class: 'field' }, el('span', { text: `Cut area (${u})` }), el('div', { class: 'pair' }, lengthInput(m.cutW, setM('cutW'), { min: 20 }), lengthInput(m.cutH, setM('cutH'), { min: 20 }))),
    ] : '',
    el('div', { class: 'field' }, el('span', { text: `Thickness (${u})` }), lengthInput(m.thickness, setM('thickness'), { min: 0.5 })),
    el('div', { class: 'field' }, el('span', { text: 'Kerf (mm)' }), numberInput(m.kerf, setM('kerf'), { step: 0.01, label: 'Kerf in mm' })),
    el('div', { class: 'field' }, el('span', { text: `Margin (${u})` }), lengthInput(m.margin, setM('margin'))),
    el('div', { class: 'field' }, el('span', { text: `Min web (${u})` }), lengthInput(m.web, setM('web'), { min: 1 })),
    el('p', { class: 'small', text: `Each part must fit ${show(us.w, u)} x ${Number.isFinite(us.h) ? show(us.h, u) : 'any length'} ${u} (cut area less the margin).` }),
    el('details', {}, el('summary', { text: 'Machine sources' }), sourceList((preset.src || []).map((k) => ({ kind: 'published', ...MACHINE_SOURCES[k] })))),
    el('h4', { text: 'Tiles' }),
    el('div', { class: 'field' }, el('span', { text: 'Joint' }), el('select', { 'aria-label': 'Joint style', on: { change: (e) => edit(() => { layout.tiling.joint = e.target.value; }) } },
      JOINTS.map((j) => el('option', { value: j.id, selected: j.id === layout.tiling.joint }, j.name)))),
    el('div', { class: 'field' }, el('span', { text: 'Fit (mm)' }), numberInput(layout.tiling.fit, (v) => edit(() => { layout.tiling.fit = v; }), { step: 0.01, label: 'Joint fit gap in mm' })),
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'primary', title: 'Place seams so every tile fits the bed and no seam runs through a cutout', on: { click: splitToFit } }, 'Split to fit bed'),
      el('button', { type: 'button', on: { click: () => edit(() => { layout.tiling.seamsX.push(Math.round(layout.panel.width / 2)); layout.tiling.seamsX.sort((a, b) => a - b); }) } }, '+ Seam |'),
      el('button', { type: 'button', on: { click: () => edit(() => { layout.tiling.seamsY.push(Math.round(layout.panel.height / 2)); layout.tiling.seamsY.sort((a, b) => a - b); }) } }, '+ Seam \u2014'),
      el('button', { type: 'button', disabled: !layout.tiling.seamsX.length && !layout.tiling.seamsY.length, on: { click: () => edit(() => { layout.tiling.seamsX = []; layout.tiling.seamsY = []; }) } }, 'No seams')),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: prefs.showTiles, on: { change: (e) => { prefs.showTiles = e.target.checked; savePrefs(); computeOverlay(); view.render(); } } }), 'Show seams on the panel'),
    el('p', { class: big.length ? 'note' : 'small', text: `${cells.length} tile${cells.length === 1 ? '' : 's'}${cells.length > 1 ? ` (${cells.map((c) => c.id).join(', ')})` : ''}: ${big.length ? `${big.map((b) => b.id).join(', ')} too big for the bed. Press Split to fit bed.` : 'every tile fits the bed.'}` }),
    el('p', { class: 'small', text: `On the bed (arrows on the panel): ${overlay.tiles.map((q) => `${q.id} ${q.fit === 'turned' ? '\u2194 turned' : q.fit ? '\u2195 as drawn' : 'too big'}${q.locked ? ' (locked)' : ''}`).join(', ')}.${passthroughOn(m) ? ' Passthrough: the arrow is the feed direction.' : ''}` }));
  const seamRows = [];
  for (const [axis, key, word] of [['x', 'seamsX', 'Across at'], ['y', 'seamsY', 'Down at']]) {
    layout.tiling[key].forEach((v, i) => seamRows.push(el('div', { class: 'field' }, el('span', { text: `${word}` }),
      el('div', { class: 'pair' }, lengthInput(v, (nv) => edit(() => { layout.tiling[key][i] = nv; layout.tiling[key].sort((a, b) => a - b); }), { min: 10 }),
        el('button', { type: 'button', class: 'danger', 'aria-label': `Remove seam at ${show(v, u)} ${u}`, on: { click: () => edit(() => { layout.tiling[key].splice(i, 1); }) } }, 'Remove')))));
    void axis;
  }
  if (seamRows.length) body.append(...seamRows);
  const w = overlay.warnings;
  body.append(el('h4', { text: `Web check (${w.length})` }),
    w.length ? el('ul', { class: 'warn-list' }, w.slice(0, 8).map((x) => el('li', { text: x.message })), w.length > 8 ? el('li', { text: `...and ${w.length - 8} more (all listed in Export).` }) : '')
      : el('p', { class: 'small', text: `Every hole has at least ${show(m.web, u)} ${u} of material around it.` }));
}

// ---- glareshield
function renderWallProps() {
  const body = $('wall-body');
  body.replaceChildren();
  const w = layout.wall, u = units(), W = layout.panel.width;
  const setW = (fn) => edit(fn);
  body.append(el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: w.enabled, on: { change: (e) => setW(() => { w.enabled = e.target.checked; }) } }), 'Glareshield over the panel top'));
  if (!w.enabled) { body.append(el('p', { class: 'small', text: 'A hood over the panel: a top plate, a front wall with straight or curved stretches, side pieces, and an optional LED strip shining down. Its parts are added to the laser export.' })); return; }
  const depthNow = Math.max(...w.points.map((q) => q.z));
  const shapeBtn = (k, t) => el('button', { type: 'button', on: { click: () => setW(() => { w.points = wallShape(k, W, depthNow); }) } }, t);
  const top = el('div', { class: 'wall-top' });
  top.innerHTML = wallTopSVG(w, W, { thickness: layout.machine.thickness, width: 260 });
  const stretch = Number(top.firstChild?.dataset?.stretch || 1);
  top.append(el('p', { class: 'small', text: `Seen from above${stretch > 1 ? ` (depth drawn ${stretch}x)` : ''}: blue = panel face, orange = kerf-bent curves, yellow = LED channel.` }));
  const res = wallParts(w, W, { thickness: layout.machine.thickness, kerf: layout.machine.kerf });
  body.append(
    top,
    el('div', { class: 'row' }, shapeBtn('curved', 'Curved'), shapeBtn('angled', 'Angled'), shapeBtn('arch', 'Arch'), shapeBtn('straight', 'Straight')),
    el('div', { class: 'field' }, el('span', { text: `Height (${u})` }), lengthInput(w.height, (v) => setW(() => { w.height = v; }), { min: 10 })),
    el('div', { class: 'field' }, el('span', { text: `Depth (${u})` }), lengthInput(depthNow, (v) => setW(() => { const k = v / depthNow; w.points = w.points.map((q) => ({ ...q, z: Math.round(q.z * k * 10) / 10 })); w.depth = v; }), { min: 10 })),
    el('div', { class: 'field' }, el('span', { text: 'Curves' }), seg([['kerf', 'Kerf-bent'], ['ribs', 'Stacked ribs']], w.curve, (v) => setW(() => { w.curve = v; }), 'How curves are made')),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !!w.led?.enabled, on: { change: (e) => setW(() => { w.led.enabled = e.target.checked; }) } }), 'LED strip channel under the plate'),
    w.led?.enabled ? el('div', { class: 'field' }, el('span', { text: 'LED (mm)' }), numberInput(w.led.width, (v) => setW(() => { w.led.width = v; }), { step: 0.5, min: 3, label: 'LED strip width in mm' })) : '',
    el('details', {}, el('summary', { text: `Outline points (${w.points.length})` }),
      el('p', { class: 'small', text: `Seen from above: across the panel from its left edge, and out from its face (${u}). A round point becomes a curve of that radius.` }),
      ...w.points.map((q, i) => el('div', { class: 'pt-row' },
        lengthInput(q.x, (v) => setW(() => { q.x = v; })), lengthInput(q.z, (v) => setW(() => { q.z = v; })),
        el('label', { class: 'check', title: 'Round this corner' }, el('input', { type: 'checkbox', checked: q.smooth, disabled: i === 0 || i === w.points.length - 1, on: { change: (e) => setW(() => { q.smooth = e.target.checked; if (q.smooth && !q.r) q.r = 90; }) } }), 'Round'),
        q.smooth ? lengthInput(q.r, (v) => setW(() => { q.r = v; }), { min: 5 }) : el('span'))),
      el('div', { class: 'row' },
        el('button', { type: 'button', on: { click: () => setW(() => { const a = w.points.at(-2), b = w.points.at(-1); w.points.splice(w.points.length - 1, 0, { x: Math.round((a.x + b.x) / 2), z: Math.round((a.z + b.z) / 2), smooth: false, r: 0 }); }) } }, '+ Point'),
        el('button', { type: 'button', disabled: w.points.length <= 2, on: { click: () => setW(() => { w.points.splice(w.points.length - 2, 1); }) } }, '\u2212 Point'))),
    el('p', { class: 'small', text: `${res.parts.length} parts: ${res.parts.map((q) => q.name).join(', ')}.` }),
    ...res.warnings.map((m2) => el('p', { class: 'note', text: m2 })),
    el('div', { class: 'row' }, el('button', { type: 'button', on: { click: open3D } }, '3D view...')));
}

function renderSaved() {
  const body = $('saved-body');
  body.replaceChildren();
  const where = { indexeddb: 'this browser (IndexedDB)', localstorage: 'this browser (localStorage; IndexedDB was not available)', memory: 'memory only: export to keep them' }[store?.backend] || 'opening storage...';
  body.append(el('p', { class: 'small', text: `Saved in ${where}. Export a backup to move them to another computer.` }));
  const list = el('ul', { class: 'saved-list', 'aria-label': 'Saved panels' });
  if (!savedList.length) list.append(el('li', {}, el('span', { class: 'small', text: 'No saved panels yet. Press Save.' })));
  for (const s of savedList) {
    const when = new Date(s.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    const del = pendingDelete === s.id
      ? [el('button', { type: 'button', class: 'danger', on: { click: () => removeSaved(s.id) } }, 'Really delete'), el('button', { type: 'button', on: { click: () => { pendingDelete = null; renderSaved(); } } }, 'Keep')]
      : [el('button', { type: 'button', class: 'danger', 'aria-label': `Delete ${s.name}`, on: { click: () => { pendingDelete = s.id; renderSaved(); } } }, 'Delete')];
    list.append(el('li', { class: s.id === savedId ? 'current' : '', 'data-id': s.id },
      el('div', {}, el('div', { class: 'name', text: s.name, title: s.name }), el('div', { class: 'meta', text: `${s.items} items, ${when}` })),
      el('div', { class: 'acts' }, el('button', { type: 'button', 'aria-label': `Load ${s.name}`, on: { click: () => loadSaved(s.id) } }, 'Load'), ...del)));
  }
  // the buttons go above the list, so a long list never pushes them out of sight
  body.append(
    el('div', { class: 'row' },
      el('button', { type: 'button', on: { click: () => save(true) }, title: 'Save as a new entry, keeping the old one' }, 'Save as copy'),
      el('button', { type: 'button', on: { click: backupAll } }, 'Back up all'),
      el('label', { class: 'file-btn' }, 'Restore backup...', el('input', { type: 'file', accept: '.json,application/json', on: { change: (e) => restoreBackup(e.target) } }))),
    list);
}

// ---------------- save, load, storage ----------------
async function refreshSaved() {
  if (!store) return;
  savedList = await store.list();
  renderSaved();
}

async function save(asCopy = false) {
  if (!store) { status('Storage is not ready yet.'); return; }
  try {
    savedId = await store.save(layout, asCopy ? undefined : savedId || undefined);
    savedSnap = JSON.stringify(layout);
    changed();
    await refreshSaved();
    status(`Saved "${layout.name}" in this browser.`);
  } catch (err) {
    status(`Could not save: ${err.message}`);
  }
}

async function loadSaved(id) {
  const data = await store.load(id);
  if (!data) { status('That panel is gone.'); await refreshSaved(); return; }
  try {
    const next = normalizeLayout(data, { aliases: TYPE_ALIASES });
    replaceLayout(next, { id, snap: JSON.stringify(next), message: `Loaded "${next.name}". Ctrl+Z goes back to the panel you had.` });
  } catch (err) { status(`Could not load: ${err.message}`); }
}

async function removeSaved(id) {
  pendingDelete = null;
  await store.remove(id);
  if (savedId === id) { savedId = null; savedSnap = null; changed(); }
  await refreshSaved();
  status('Deleted the saved panel. (The panel on screen stays until you change it.)');
}

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const fileName = (ext) => `${(layout.name || 'panel').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'panel'}${ext}`;

async function backupAll() {
  const text = await store.exportAll();
  download(`avioweave-cockpit-panels-${new Date().toISOString().slice(0, 10)}.json`, new Blob([text], { type: 'application/json' }));
  status('Downloaded a backup of every saved panel.');
}

async function restoreBackup(input) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const added = await store.importAll(await f.text());
    await refreshSaved();
    status(`Restored the backup: ${added} new change${added === 1 ? '' : 's'}.`);
  } catch (err) { status(`That file is not a saved-panels backup (${err.message}).`); }
}

async function loadProfileFile(input) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    const list = Array.isArray(obj) ? obj : obj.profiles;
    if (!Array.isArray(list)) throw new Error('expected a "profiles" list');
    const stored = ls.get(LS_PROFILES) || [];
    for (const p of list) { const i = stored.findIndex((q) => q.id === p.id); if (i >= 0) stored[i] = p; else stored.push(p); }
    ls.set(LS_PROFILES, stored);
    setProfiles(fileProfiles.concat(stored));
    status(`Added ${list.length} profile${list.length === 1 ? '' : 's'}${profileProblems.length ? `; ${profileProblems.length} skipped (see Panel)` : ''}.`);
  } catch (err) { status(`Could not read profiles: ${err.message}`); }
}

let fileProfiles = [];
function setProfiles(extra) {
  const built = buildProfiles(extra);
  profiles = built;
  profileProblems = built.problems;
  extraProfiles = built.list.filter((p) => !['round-80', 'round-57', 'rect-custom'].includes(p.id));
  renderProps();
  view.render();
}

// ---------------- export dialog ----------------
function laserOptions() {
  return { units: prefs.laserUnits, faceOutlines: prefs.faceOutlines, profiles, devices, isRound: (it) => !frameOf(it.type, it.options || {}) };
}

// ---------------- pilot view (vehicle cockpit config for AvioWeave Controls and the sim) ----------------
let lastPreset = null;
function fillPilot(p) {
  $('cockpit-fov').value = p.fov; $('cockpit-pitch').value = -p.pitch; $('cockpit-distance').value = p.distance;
  $('cockpit-up').value = p.up; $('cockpit-back').value = p.back;
}
function buildCockpit() {
  const num = (id, d) => { const v = Number($(id).value); return Number.isFinite(v) ? v : d; };
  const type = $('cockpit-vehicle').value;
  const d = pilotDefaults(type);
  const pilot = { vehicleType: type, fov: num('cockpit-fov', d.fov), pitch: -num('cockpit-pitch', -d.pitch), distance: num('cockpit-distance', d.distance),
    up: num('cockpit-up', 0), back: num('cockpit-back', 0) };
  layout.cockpit = { vehicleType: type, fov: pilot.fov, pitch: pilot.pitch, distance: pilot.distance, up: pilot.up, back: pilot.back };
  return cockpitConfig(layout, pilot, { titleOf: (t) => GAUGES[t]?.title, readsOf: (t) => GAUGES[t]?.reads, controlsOf },
    { app: `AvioWeave Cockpit Designer ${VERSION}`, preset: lastPreset });
}

function openExport() {
  const d = $('export-dialog');
  const type = guessVehicleType(layout, lastPreset);
  $('cockpit-vehicle').value = type;
  fillPilot({ ...pilotDefaults(type), ...(layout.cockpit && layout.cockpit.vehicleType === type ? layout.cockpit : {}) });
  document.querySelectorAll('[data-laser-units]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.laserUnits === prefs.laserUnits)));
  $('face-outlines').checked = prefs.faceOutlines;
  $('json-text').value = '';
  $('export-msg').textContent = '';
  updateLaserWarnings();
  renderPartsExport();
  d.showModal();
}

function updateLaserWarnings() {
  const { warnings, counts, unverified } = laserSVG(layout, laserOptions());
  const box = $('laser-warnings');
  box.replaceChildren();
  const cutGauges = layout.items.filter((it) => it.kind === 'gauge' && it.profile && profiles.byId[it.profile]).length;
  const pl = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  box.append(el('p', { class: 'small', text: `${pl(cutGauges, 'gauge')} with cutouts, ${pl(counts.cut, 'cut shape')}, ${pl(counts.engrave, 'engraved shape')}.` }));
  if (warnings.length) {
    const one = warnings.length === 1;
    box.append(el('p', { text: `${warnings.length} gauge${one ? ' has' : 's have'} no physical profile and ${one ? 'gets' : 'get'} NO cutout${prefs.faceOutlines ? ` (${one ? 'its' : 'their'} outline is engraved)` : ''}:` }),
      el('ul', {}, warnings.map((w) => el('li', { text: `${GAUGES[w.type]?.title || w.type} (${w.id}): ${w.reason}` }))),
      el('p', { text: 'Pick a cutout for a gauge under Selection to cut its hole.' }));
  }
  if (unverified.length) {
    box.append(el('p', { class: 'bad', text: `MEASURE BEFORE CUTTING: ${unverified.length} device${unverified.length === 1 ? ' rests' : 's rest'} on estimated sizes:` }),
      el('ul', {}, unverified.map((v) => el('li', { text: `${v.name} (${v.id}): ${v.what.join(', ')}` }))));
  }
}

// ---- tiles, parts and the assembly guide
function project() { return buildProject(layout, { profiles, devices, machine: layout.machine }); }
const unverifiedNote = (proj) => proj.unverified.map((u) => `MEASURE BEFORE CUTTING: ${u.id} ${u.name} (${u.what.join(', ')}) rests on estimates.`);

function renderPartsExport() {
  const box = $('parts-export');
  box.replaceChildren();
  const proj = project();
  const { sheets } = nestedSVG(proj.parts, layout.machine, { units: prefs.laserUnits });
  const count = proj.parts.reduce((n, q) => n + (q.qty || 1), 0);
  const tooBig = proj.parts.filter((q) => !q.fit);
  box.append(el('p', { class: 'small', text: `${proj.cells.length} tile${proj.cells.length === 1 ? '' : 's'}, ${count} part${count === 1 ? '' : 's'} in all${layout.wall.enabled ? ' (with the glareshield)' : ''}, on ${sheets.length} sheet${sheets.length === 1 ? '' : 's'} of the laser (${MACHINE_PRESETS.find((q) => q.id === layout.machine.preset)?.long || 'custom'}).` }));
  const unv = proj.warnings.filter((w) => w.kind === 'unverified');
  const rest = proj.warnings.filter((w) => w.kind !== 'unverified');
  if (unv.length) box.append(el('div', { class: 'bad' }, el('p', { text: 'MEASURE BEFORE CUTTING:' }), el('ul', {}, unv.map((w) => el('li', { text: w.message })))));
  if (rest.length) box.append(el('div', { class: 'warn' }, el('p', { text: `${rest.length} warning${rest.length === 1 ? '' : 's'}:` }), el('ul', {}, rest.map((w) => el('li', { text: w.message })))));
  if (tooBig.length) box.append(el('p', { class: 'bad', text: `Too big for the bed: ${tooBig.map((q) => q.id).join(', ')}. Use Split to fit bed (Laser and tiles).` }));
  const errs = proj.issues.filter((q) => q.level === 'error');
  const blocked = errs.length > 0 && !exportOverride;
  if (errs.length) {
    box.append(el('div', { class: 'bad' }, el('p', { text: `${errs.length} collision${errs.length === 1 ? '' : 's'}: the laser files are blocked until you fix ${errs.length === 1 ? 'it' : 'them'} (see Issues):` }),
      el('ul', {}, errs.map((q) => el('li', { text: q.message }))),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', id: 'export-override', checked: exportOverride, on: { change: (e) => { exportOverride = e.target.checked; renderPartsExport(); updateLaserWarnings(); } } }), 'Export anyway (I checked these)')));
  }
  $('laser-btn').disabled = blocked;
  const u = prefs.laserUnits;
  const one = (part) => download(fileName(`-${part.id}-${u}.svg`), new Blob([partSVG(part, layout.machine, { units: u, warn: unverifiedNote(proj) })], { type: 'image/svg+xml' }));
  box.append(el('div', { class: 'row' },
    el('button', { type: 'button', id: 'nested-btn', class: 'primary', disabled: blocked, on: { click: () => {
      download(fileName(`-sheets-${u}.svg`), new Blob([nestedSVG(proj.parts, layout.machine, { units: u }).svg], { type: 'image/svg+xml' }));
      $('export-msg').textContent = `Downloaded the nested sheets (${sheets.length}).`;
    } } }, 'Download nested sheets SVG'),
    el('button', { type: 'button', id: 'guide-btn', on: { click: () => {
      download(fileName('-assembly-guide.svg'), new Blob([assemblyGuideSVG(layout, proj, layout.machine)], { type: 'image/svg+xml' }));
      $('export-msg').textContent = 'Downloaded the assembly guide.';
    } } }, 'Download assembly guide SVG'),
    el('button', { type: 'button', id: 'print-guide-btn', title: 'Opens the guide in a new tab and asks to print it (choose Save as PDF for a PDF)', on: { click: () => printGuide(proj) } }, 'Print guide / PDF...'),
    el('button', { type: 'button', id: 'all-parts-btn', disabled: blocked, on: { click: async () => {
      for (const part of proj.parts) { one(part); await new Promise((r) => setTimeout(r, 350)); }
      $('export-msg').textContent = `Downloaded ${proj.parts.length} part files (your browser may ask to allow several downloads).`;
    } } }, `Download each part (${proj.parts.length})`)));
  const toggleLock = (pid, on) => {
    edit(() => { const s2 = new Set(layout.tiling.locked || []); if (on) s2.add(pid); else s2.delete(pid); layout.tiling.locked = [...s2]; }, { props: true });
    renderPartsExport();
  };
  box.append(el('details', { open: true, id: 'parts-one-by-one' }, el('summary', { text: 'Parts one by one (lock a part to keep it as drawn: grain direction or engraving)' }),
    el('ul', { class: 'parts-list' }, proj.parts.map((q) => el('li', {},
      el('span', { text: `${q.id} ${q.name}${q.qty > 1 ? ` x${q.qty}` : ''}, ${Math.round(q.size.w)} x ${Math.round(q.size.h)} mm, ${!q.fit ? 'TOO BIG' : q.fit === 'turned' ? 'turned 90' : 'as drawn'}` }),
      el('label', { class: 'check', title: 'Lock rotation: never turn this part on the bed' }, el('input', { type: 'checkbox', 'data-lock': q.id, checked: !!q.locked, on: { change: (e) => toggleLock(q.id, e.target.checked) } }), 'lock'),
      el('button', { type: 'button', disabled: blocked, on: { click: () => one(q) } }, 'SVG'))))));
}

function printGuide(proj) {
  const svg = assemblyGuideSVG(layout, proj, layout.machine);
  const win = window.open('', '_blank');
  if (!win) { $('export-msg').textContent = 'Your browser blocked the new tab: use Download assembly guide SVG and print that.'; return; }
  win.document.write(`<!doctype html><title>${(layout.name || 'Panel').replace(/</g, '')}: assembly guide</title><style>@page{size:letter;margin:0.4in}body{margin:0}svg{width:100%;height:auto}</style>${svg.replace(/^<\?xml[^>]*>/, '')}<script>onload=()=>print()<\/script>`);
  win.document.close();
}

// ---- Measure it: your own device profile
let measureBase = null;
function openMeasure(from = null) {
  const d = $('measure-dialog');
  const f = d.querySelector('form');
  f.reset();
  measureBase = from;
  const set = (n, v) => { if (f.elements[n] && v !== undefined && v !== null) f.elements[n].value = v; };
  if (from) {
    set('name', `${from.name} (measured)`);
    set('kind', from.kind);
    if (from.kind === 'slide-in') { set('width', from.keepout?.w); set('height', from.keepout?.h); set('slotWidth', from.slot.width); set('slotDepth', from.slot.depth); }
    else {
      set('width', from.outline.w); set('height', from.outline.h); set('radius', from.outline.r);
      set('holeDiameter', from.holes?.d); set('holes', (from.holes?.positions || []).map(([x, y]) => `${x}, ${y}`).join('\n'));
      const mount = Object.keys(from.mounts || {})[0] || 'front';
      set('mount', mount);
      set('openings', (from.mounts?.[mount]?.openings || []).map((o) => (o.shape === 'circle' ? `circle ${o.cx} ${o.cy} ${o.d}` : `rect ${o.x} ${o.y} ${o.w} ${o.h}`) + (o.label ? ` ${o.label}` : '')).join('\n'));
    }
    set('keepDepth', from.keepout?.depth);
  }
  set('when', new Date().toISOString().slice(0, 10));
  $('measure-msg').textContent = from ? 'Started from the current numbers: replace each one with your own measurement.' : '';
  measureKind();
  measurePreview();
  d.showModal();
}

function readMeasureForm() {
  const f = $('measure-dialog').querySelector('form');
  const v = (n) => f.elements[n].value.trim();
  const nums = (line) => line.split(/[\s,]+/).filter(Boolean);
  const holes = v('holes').split('\n').map(nums).filter((a) => a.length >= 2).map(([x, y]) => [Number(x), Number(y)]);
  const openings = v('openings').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [shape, ...r] = l.split(/[\s,]+/);
    if (shape === 'circle') return { shape: 'circle', cx: r[0], cy: r[1], d: r[2], label: r.slice(3).join(' ') };
    return { shape: 'rect', x: r[0], y: r[1], w: r[2], h: r[3], label: r.slice(4).join(' ') };
  });
  return profileFromForm({ name: v('name'), kind: v('kind'), width: v('width'), height: v('height'), radius: v('radius'), holeDiameter: v('holeDiameter'), holes, openings,
    mount: v('mount'), slotWidth: v('slotWidth'), slotDepth: v('slotDepth'), keepDepth: v('keepDepth'), who: v('who'), when: v('when'), screw: v('screw') });
}

function measureKind() {
  const slide = $('measure-dialog').querySelector('[name=kind]').value === 'slide-in';
  document.querySelectorAll('#measure-dialog .only-face').forEach((e) => { e.hidden = slide; });
  document.querySelectorAll('#measure-dialog .only-slide').forEach((e) => { e.hidden = !slide; });
}

function measurePreview() {
  const c = $('measure-preview'), ctx = c.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  const p = readMeasureForm();
  const bad = p.outline.w > 0 && p.outline.h > 0 ? null : 'Type the overall width and height.';
  const probs = bad ? [bad] : deviceProblems(p);
  $('measure-problems').textContent = probs.join(' ');
  if (bad) return;
  const { w, h } = deviceSize(p);
  const k = Math.min((c.width - 20) / w, (c.height - 20) / h);
  ctx.save(); ctx.translate((c.width - w * k) / 2, (c.height - h * k) / 2);
  const it = { x: 0, y: 0, w, h, rot: 0, mount: defaultMount(p) };
  drawDevice(ctx, it, p, k, { cutLines: true });
  ctx.restore();
}

function saveMeasured() {
  const p = readMeasureForm();
  const probs = deviceProblems(p);
  if (probs.length) { $('measure-msg').textContent = `Not saved: ${probs.join('; ')}.`; return; }
  const stored = ls.get(LS_DEVICES) || [];
  const i = stored.findIndex((q) => q.id === p.id);
  if (i >= 0) stored[i] = p; else stored.push(p);
  ls.set(LS_DEVICES, stored);
  setDevices(fileDevices.concat(stored));
  $('measure-msg').textContent = `Saved "${p.name}" in this browser. It is in Your hardware now. Download my-panels.json to keep it in the repository.`;
  status(`Saved your measured device "${p.name}".`);
}

function myPanelsJSON() {
  const stored = ls.get(LS_DEVICES) || [];
  const merged = [...fileDevices.filter((q) => !stored.some((s2) => s2.id === q.id)), ...stored];
  return JSON.stringify({ about: MY_PANELS_ABOUT, profiles: (fileProfilesRaw?.profiles || []), devices: merged }, null, 2) + '\n';
}
const MY_PANELS_ABOUT = 'Measured profiles for your own hardware. Real measurements only, never guesses. "profiles" = round or rectangular instrument cutouts (app/profiles.js); "devices" = whole devices (app/hardware.js) as made by the Measure it form. See README, "Your own profiles".';
let fileProfilesRaw = null;

async function importMeasured(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const obj = JSON.parse(await file.text());
    const list = Array.isArray(obj) ? obj : obj.devices;
    if (!Array.isArray(list)) throw new Error('expected a "devices" list');
    const stored = ls.get(LS_DEVICES) || [];
    for (const q of list) { const i = stored.findIndex((s2) => s2.id === q.id); if (i >= 0) stored[i] = q; else stored.push(q); }
    ls.set(LS_DEVICES, stored);
    setDevices(fileDevices.concat(stored));
    $('measure-msg').textContent = `Imported ${list.length} device${list.length === 1 ? '' : 's'}${devices.problems.length ? `; skipped: ${devices.problems.join(' | ')}` : ''}.`;
  } catch (err) { $('measure-msg').textContent = `Could not read it: ${err.message}`; }
}

function setDevices(extra) {
  devices = buildDevices(extra);
  renderPalette();
  changed();
}

// ---- 3D view (three.js loads only now)
let preview = null;
async function open3D() {
  const d = $('view3d-dialog');
  d.showModal();
  $('view3d-msg').textContent = 'Loading 3D...';
  try {
    const { openPreview } = await import('./preview3d.js');
    preview?.dispose();
    preview = await openPreview($('view3d'), layout, { profiles, devices, state: gaugeState });
    $('view3d-msg').textContent = 'Drag to turn, scroll to zoom. Grey: room behind the panel (device bodies, slide-in housings). Blue: slide-in handles and levers on the pilot\'s side.';
  } catch (err) { $('view3d-msg').textContent = `Could not show 3D: ${err.message}`; }
}

async function copyJSON() {
  const text = JSON.stringify(layout, null, 2);
  try { await navigator.clipboard.writeText(text); $('export-msg').textContent = 'Copied the layout JSON.'; }
  catch {
    const ta = $('json-text'); ta.value = text; ta.select();
    $('export-msg').textContent = 'Your browser blocked copying: the JSON is selected in the box, press Ctrl+C.';
  }
}

function importLayoutText(text, source) {
  try {
    const obj = JSON.parse(text);
    if (obj && Array.isArray(obj.changes) && obj.appId) { $('export-msg').textContent = 'That is a saved-panels backup: use Restore backup under Saved panels.'; return; }
    const next = normalizeLayout(obj, { knownTypes: gaugeTypes(), aliases: TYPE_ALIASES });
    replaceLayout(next, { message: `Loaded "${next.name}" from ${source}. Ctrl+Z goes back.` });
    $('export-dialog').close();
  } catch (err) {
    $('export-msg').textContent = err instanceof LayoutError ? err.message : `Could not read it: ${err.message}`;
  }
}

// ---------------- palette ----------------
const PALETTE_STATUS = { measured: 'measured', published: 'maker\'s template', estimate: 'measure first' };
function renderHardware(list, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = devices.list.filter((p) => words.every((w) => `${p.name} hardware device ${p.kind}`.toLowerCase().includes(w)));
  if (!hits.length && words.length) return 0;
  list.append(el('h2', { text: 'Your hardware' }));
  for (const p of hits) {
    const st = statusOf(p, defaultMount(p));
    const c = el('canvas', { width: 96, height: 68, 'aria-hidden': 'true' });
    const ctx = c.getContext('2d');
    const { w, h } = deviceSize(p);
    const k = Math.min(94 / w, 64 / h);
    ctx.save(); ctx.translate((96 - w * k) / 2, (68 - h * k) / 2);
    drawDevice(ctx, { x: 0, y: 0, w, h, rot: 0, mount: defaultMount(p) }, p, k, {});
    ctx.restore();
    const btn = el('button', { type: 'button', class: 'gauge-item device-item', draggable: 'true', 'data-device': p.id, title: `${p.name}: ${MOUNT_LABEL[defaultMount(p)]}. ${STATUS_TEXT[st]}.` },
      c, el('span', {}, p.name, el('br'), el('small', { class: st, text: PALETTE_STATUS[st] })));
    btn.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/x-avioweave-device', p.id);
      e.dataTransfer.effectAllowed = 'copy';
    });
    btn.addEventListener('click', () => addDevice(p.id));
    list.append(btn);
  }
  list.append(el('div', { class: 'row' }, el('button', { type: 'button', id: 'measure-btn', title: 'Enter the sizes of a device you measured', on: { click: () => openMeasure() } }, 'Measure it...')));
  if (devices.problems.length) list.append(el('p', { class: 'note', text: `Skipped devices: ${devices.problems.join(' | ')}` }));
  return hits.length;
}

function renderPalette() {
  const list = $('gauge-list');
  list.replaceChildren();
  const q = $('search').value;
  const hw = renderHardware(list, q);
  const items = searchGauges(q);
  if (!items.length) { if (!hw) list.append(el('p', { class: 'small', text: `Nothing matches "${q}".` })); return; }
  let cat = null;
  const st = { ...DEFAULT_STATE, ...levelState(0.55, Object.values(GAUGES)) };
  for (const g of items) {
    if (g.category !== cat) { cat = g.category; list.append(el('h2', { text: cat })); }
    const c = el('canvas', { width: 68, height: 68, 'aria-hidden': 'true' });
    drawGauge(c.getContext('2d'), 68, 68, g.type, st, {});
    const btn = el('button', { type: 'button', class: 'gauge-item', draggable: 'true', 'data-type': g.type, title: g.about },
      c, el('span', {}, g.title, el('br'), el('small', { text: g.library ? 'cockpit library' : 'designer' })));
    btn.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/x-avioweave-gauge', g.type);
      e.dataTransfer.setData('text/plain', g.type);
      e.dataTransfer.effectAllowed = 'copy';
    });
    btn.addEventListener('click', () => addGauge(g.type));
    list.append(btn);
  }
}

// ---------------- keyboard ----------------
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (document.querySelector('dialog[open]')) return;
  if (t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key;
  if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
  if (mod && (k === 's' || k === 'S')) { e.preventDefault(); save(); return; }
  if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); app.select(layout.items.map((it) => it.id)); return; }
  if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); duplicateItems(selected()); return; }
  if (mod && (k === 'c' || k === 'C')) { if (selection.size) { clipboard = clone(selected()); status(`Copied ${clipboard.length} item${clipboard.length > 1 ? 's' : ''}.`); } return; }
  if (mod && (k === 'v' || k === 'V')) { if (clipboard) duplicateItems(clipboard); return; }
  if (mod) return;
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
  if (k.startsWith('Arrow')) {
    if (!selection.size) return;
    e.preventDefault();
    const step = nudgeStep(units(), e.shiftKey);
    nudge(k === 'ArrowLeft' ? -step : k === 'ArrowRight' ? step : 0, k === 'ArrowUp' ? -step : k === 'ArrowDown' ? step : 0);
    return;
  }
  if (k === 'Escape') { if (tool !== 'select') setTool('select'); else app.select([]); status(''); return; }
  if (k === 'r' || k === 'R') { if (selection.size) edit(() => selected().filter(turnable).forEach((it) => rotateItem(it, e.shiftKey ? 3 : 1))); return; }
  const tools = { v: 'select', t: 'text', l: 'line', b: 'rect' };
  if (tools[k.toLowerCase()]) setTool(tools[k.toLowerCase()]);
});

function undo() {
  const prev = history.undo(layout);
  if (!prev) { status('Nothing to undo.'); return; }
  layout = prev;
  changed();
  status('Undone.');
}
function redo() {
  const next = history.redo(layout);
  if (!next) { status('Nothing to redo.'); return; }
  layout = next;
  changed();
  status('Redone.');
}

// ---------------- knobs, buttons and switches ----------------
function operateControl(item, control, input) {
  const changes = applyControl(item.type, control, gaugeState, input, item.options || {});
  if (!Object.keys(changes).length) return;
  Object.assign(controlState, changes);
  gaugeState = mergeState(gaugeState, changes);
  view.render();
  const shown = Object.entries(changes).map(([k, v]) => `${k} ${typeof v === 'number' ? Math.round(v * 100) / 100 : v}`).join(', ');
  status(`${GAUGES[item.type]?.title || item.type}: ${control.label || control.id} -> ${shown}`);
  // the key springs back from START to BOTH once the engine has started, as in the cockpit demo
  if (changes.magnetos === 4) setTimeout(() => { if (controlState.magnetos === 4) { controlState.magnetos = 3; } }, 1000);
}

// ---------------- demo run ----------------
let lastFrame = performance.now(), lastDraw = 0;
function frame(now) {
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  const gauges = [...new Set(layout.items.filter((it) => it.kind === 'gauge').map((it) => it.type))].map((t) => GAUGES[t]).filter(Boolean);
  const clockNow = (() => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); })();
  if (prefs.demo) {
    simT += dt;
    gaugeState = mergeState({ ...DEFAULT_STATE, ...demoState(simT, gauges, clockNow - simT) }, controlState);
    if (now - lastDraw > 33 && !view.drag) { view.render(); lastDraw = now; }
  } else {
    const next = mergeState({ ...DEFAULT_STATE, ...levelState(prefs.level, gauges, clockNow) }, controlState);
    if (JSON.stringify(next) !== JSON.stringify(gaugeState)) { gaugeState = next; view.render(); }
  }
  requestAnimationFrame(frame);
}

function setDemo(on) {
  prefs.demo = on;
  savePrefs();
  $('demo-btn').setAttribute('aria-pressed', String(on));
  $('panel').title = '';
}

// ---------------- wiring ----------------
function wire() {
  $('preset-select').append(el('optgroup', { label: 'Vehicles' }, VEHICLES.map((v) => el('option', { value: v.id, title: v.about }, v.name))),
    el('optgroup', { label: 'Built from your hardware' }, SAMPLES.map((q) => el('option', { value: `sample:${q.id}`, title: q.about }, q.name))));
  $('preset-select').addEventListener('change', (e) => {
    const id = e.target.value;
    e.target.value = '';
    if (!id) return;
    if (id.startsWith('sample:')) {
      const q = SAMPLES.find((x) => `sample:${x.id}` === id);
      replaceLayout(q.build({ devices, profiles }), { message: `${q.name}: ${q.about} (Ctrl+Z goes back.)` });
      return;
    }
    const v = VEHICLES.find((x) => x.id === id);
    lastPreset = id;
    replaceLayout(vehicleLayout(id), { message: `${v.name}: ${v.about} (Ctrl+Z goes back to your previous panel.)` });
  });
  $('new-btn').addEventListener('click', () => replaceLayout((lastPreset = null, createLayout()), { message: 'New empty panel. Drag gauges in from the left. (Ctrl+Z goes back.)' }));
  $('undo-btn').addEventListener('click', undo);
  $('redo-btn').addEventListener('click', redo);
  $('save-btn').addEventListener('click', () => save());
  $('export-btn').addEventListener('click', openExport);
  $('demo-btn').addEventListener('click', () => {
    setDemo(!prefs.demo);
    status(prefs.demo ? 'Demo run: click or scroll a knob, button or switch to work it (Shift = big steps). Clicks anywhere else still select and drag.'
      : 'Demo run off: the slider sets every gauge; knobs and buttons rest until Demo run is on again.');
  });
  $('level').value = prefs.level;
  $('level').addEventListener('input', (e) => { prefs.level = Number(e.target.value); setDemo(false); });
  document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('search').addEventListener('input', renderPalette);
  // export dialog
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('[data-laser-units]').forEach((b) => b.addEventListener('click', () => {
    prefs.laserUnits = b.dataset.laserUnits; savePrefs();
    document.querySelectorAll('[data-laser-units]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  $('face-outlines').addEventListener('change', (e) => { prefs.faceOutlines = e.target.checked; savePrefs(); updateLaserWarnings(); });
  document.querySelectorAll('[data-laser-units]').forEach((b) => b.addEventListener('click', renderPartsExport));
  $('view3d-btn').addEventListener('click', open3D);
  $('view3d-dialog').addEventListener('close', () => { preview?.dispose(); preview = null; });
  const mf = $('measure-dialog').querySelector('form');
  mf.addEventListener('input', () => { measureKind(); measurePreview(); });
  mf.addEventListener('submit', (e) => { e.preventDefault(); saveMeasured(); });
  $('measure-download').addEventListener('click', () => { download('my-panels.json', new Blob([myPanelsJSON()], { type: 'application/json' })); $('measure-msg').textContent = 'Downloaded my-panels.json: put it in the profiles folder to keep your devices with the site.'; });
  $('measure-import').addEventListener('change', (e) => importMeasured(e.target));
  $('laser-btn').addEventListener('click', () => {
    if (overlay.issues.some((q) => q.level === 'error') && !exportOverride) { $('export-msg').textContent = 'Blocked: fix the collisions first (Issues), or tick "Export anyway".'; return; }
    const { svg, warnings } = laserSVG(layout, laserOptions());
    download(fileName(`-laser-${prefs.laserUnits}.svg`), new Blob([svg], { type: 'image/svg+xml' }));
    $('export-msg').textContent = `Downloaded the laser SVG (${prefs.laserUnits})${warnings.length ? `; ${warnings.length} gauge(s) without a cutout` : ''}.`;
  });
  $('png-btn').addEventListener('click', async () => {
    download(fileName('.png'), await panelPNG(layout, { state: gaugeState, profiles, devices }));
    $('export-msg').textContent = 'Downloaded the PNG picture.';
  });
  $('picture-svg-btn').addEventListener('click', () => {
    download(fileName('-picture.svg'), new Blob([panelSVG(layout, { state: gaugeState, devices })], { type: 'image/svg+xml' }));
    $('export-msg').textContent = 'Downloaded the picture SVG.';
  });
  $('cockpit-vehicle').append(...VEHICLE_TYPES.map((v) => el('option', { value: v.id }, v.name)));
  $('cockpit-vehicle').addEventListener('change', () => fillPilot(pilotDefaults($('cockpit-vehicle').value)));
  $('cockpit-btn').addEventListener('click', () => {
    download(fileName('.cockpit.json'), new Blob([JSON.stringify(buildCockpit(), null, 2) + '\n'], { type: 'application/json' }));
    $('export-msg').textContent = 'Downloaded the cockpit config. Import it in AvioWeave Controls, Cockpit tab.';
  });
  $('copy-cockpit-btn').addEventListener('click', async () => {
    const text = JSON.stringify(buildCockpit(), null, 2);
    try { await navigator.clipboard.writeText(text); $('export-msg').textContent = 'Copied the cockpit config.'; }
    catch { const ta = $('json-text'); ta.value = text; ta.select(); $('export-msg').textContent = 'Your browser blocked copying: the cockpit config is selected in the box, press Ctrl+C.'; }
  });
  $('json-btn').addEventListener('click', () => {
    download(fileName('.json'), new Blob([JSON.stringify(layout, null, 2) + '\n'], { type: 'application/json' }));
    $('export-msg').textContent = 'Downloaded the layout JSON.';
  });
  $('copy-json-btn').addEventListener('click', copyJSON);
  $('paste-json-btn').addEventListener('click', () => importLayoutText($('json-text').value, 'the pasted JSON'));
  $('import-input').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) importLayoutText(await f.text(), f.name);
  });
  // no password-manager icons on plain fields
  const tag = (root) => root.querySelectorAll?.('input:not([data-1p-ignore])').forEach((i) => {
    i.setAttribute('autocomplete', 'off'); i.setAttribute('data-1p-ignore', ''); i.setAttribute('data-lpignore', 'true');
    i.setAttribute('data-bwignore', 'true'); i.setAttribute('data-form-type', 'other');
  });
  tag(document);
  new MutationObserver(() => tag(document)).observe(document.body, { childList: true, subtree: true });
}

async function start() {
  document.querySelector('.bar h1').title = `AvioWeave Cockpit Designer ${VERSION}`;
  wire();
  setDemo(prefs.demo);
  const draft = ls.get(LS_DRAFT);
  if (draft?.layout) {
    try { layout = normalizeLayout(draft.layout, { aliases: TYPE_ALIASES }); savedId = draft.savedId || null; savedSnap = draft.savedSnap || null; }
    catch { /* a damaged draft: keep the starter panel */ }
  }
  setProfiles(ls.get(LS_PROFILES) || []);
  renderPalette();
  changed();
  status('Drag gauges from the left onto the panel. Pick a vehicle preset to start from a ready-made dashboard.');
  requestAnimationFrame(frame);
  try {
    store = await openPanelStore({ open: openStore });
    await refreshSaved();
  } catch (err) {
    status(`Saving is unavailable in this browser: ${err.message}. Export JSON keeps your work.`);
  }
  setDevices(ls.get(LS_DEVICES) || []);
  try {
    const res = await fetch('profiles/my-panels.json', { cache: 'no-cache' });
    if (res.ok) {
      fileProfilesRaw = await res.json();
      fileProfiles = fileProfilesRaw.profiles || [];
      fileDevices = fileProfilesRaw.devices || [];
      setProfiles(fileProfiles.concat(ls.get(LS_PROFILES) || []));
      setDevices(fileDevices.concat(ls.get(LS_DEVICES) || []));
    }
  } catch { /* file:// or offline: the standard profiles still work */ }
}

window.designer = {
  version: VERSION,
  get layout() { return layout; }, set layout(v) { layout = v; changed(); },
  get selection() { return selection; }, get store() { return store; }, get savedId() { return savedId; },
  get profiles() { return profiles; }, get devices() { return devices; }, get overlay() { return overlay; }, project, addDevice, splitToFit, open3D, get preview() { return preview; },
  get state() { return gaugeState; }, controlsOf: (t, o) => controlsOf(t, o), view, history, laser: () => laserSVG(layout, laserOptions()), refreshSaved,
  ready: start(),
};
