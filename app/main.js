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
import { demoState, levelState } from './sim.js';
import { PanelView } from './view.js';
import { panelPNG, panelSVG } from './picture.js';
import { toMM, show, nudgeStep, MM_PER_IN } from './units.js';
import { VERSION } from './version.js';

const KEY = 'avioweave-cockpit-designer';
const LS_DRAFT = `${KEY}:draft`, LS_PREFS = `${KEY}:prefs`, LS_PROFILES = `${KEY}:profiles`;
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
let store = null;
let savedId = null, savedSnap = null;
let savedList = [];
let pendingDelete = null;
let clipboard = null;
let lastNudge = 0;
const prefs = { snapObjects: true, cutLines: true, demo: true, level: 0.5, laserUnits: 'mm', faceOutlines: false, ...(ls.get(LS_PREFS) || {}) };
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
  changedLive() { describeSelection(); },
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

function changed({ props = true } = {}) {
  for (const id of [...selection]) if (!layout.items.some((it) => it.id === id)) selection.delete(id);
  for (const it of layout.items) for (const k of GEOMETRY) if (typeof it[k] === 'number') it[k] = tidy(it[k]);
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
    el('button', { type: 'button', title: 'Turn a quarter left (Shift+R)', on: { click: () => edit(() => items.forEach((it) => rotateItem(it, 3))) } }, '\u21BA 90\u00b0'),
    el('button', { type: 'button', title: 'Turn a quarter right (R)', on: { click: () => edit(() => items.forEach((it) => rotateItem(it, 1))) } }, '\u21BB 90\u00b0'),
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
  renderSelection();
  renderPanelProps();
  renderSaved();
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
      lengthInput(P.width, (v) => edit(() => { P.width = v; }), { min: 10 }), lengthInput(P.height, (v) => edit(() => { P.height = v; }), { min: 10 }))),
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
  return { units: prefs.laserUnits, faceOutlines: prefs.faceOutlines, profiles, isRound: (it) => !frameOf(it.type, it.options || {}) };
}

function openExport() {
  const d = $('export-dialog');
  document.querySelectorAll('[data-laser-units]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.laserUnits === prefs.laserUnits)));
  $('face-outlines').checked = prefs.faceOutlines;
  $('json-text').value = '';
  $('export-msg').textContent = '';
  updateLaserWarnings();
  d.showModal();
}

function updateLaserWarnings() {
  const { warnings, counts } = laserSVG(layout, laserOptions());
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
function renderPalette() {
  const list = $('gauge-list');
  list.replaceChildren();
  const q = $('search').value;
  const items = searchGauges(q);
  if (!items.length) { list.append(el('p', { class: 'small', text: `No gauge matches "${q}".` })); return; }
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
  if (k === 'r' || k === 'R') { if (selection.size) edit(() => selected().forEach((it) => rotateItem(it, e.shiftKey ? 3 : 1))); return; }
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
  for (const v of VEHICLES) $('preset-select').append(el('option', { value: v.id, title: v.about }, v.name));
  $('preset-select').addEventListener('change', (e) => {
    const id = e.target.value;
    e.target.value = '';
    if (!id) return;
    const v = VEHICLES.find((x) => x.id === id);
    replaceLayout(vehicleLayout(id), { message: `${v.name}: ${v.about} (Ctrl+Z goes back to your previous panel.)` });
  });
  $('new-btn').addEventListener('click', () => replaceLayout(createLayout(), { message: 'New empty panel. Drag gauges in from the left. (Ctrl+Z goes back.)' }));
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
  $('laser-btn').addEventListener('click', () => {
    const { svg, warnings } = laserSVG(layout, laserOptions());
    download(fileName(`-laser-${prefs.laserUnits}.svg`), new Blob([svg], { type: 'image/svg+xml' }));
    $('export-msg').textContent = `Downloaded the laser SVG (${prefs.laserUnits})${warnings.length ? `; ${warnings.length} gauge(s) without a cutout` : ''}.`;
  });
  $('png-btn').addEventListener('click', async () => {
    download(fileName('.png'), await panelPNG(layout, { state: gaugeState, profiles }));
    $('export-msg').textContent = 'Downloaded the PNG picture.';
  });
  $('picture-svg-btn').addEventListener('click', () => {
    download(fileName('-picture.svg'), new Blob([panelSVG(layout, { state: gaugeState })], { type: 'image/svg+xml' }));
    $('export-msg').textContent = 'Downloaded the picture SVG.';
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
  try {
    const res = await fetch('profiles/my-panels.json', { cache: 'no-cache' });
    if (res.ok) { fileProfiles = (await res.json()).profiles || []; setProfiles(fileProfiles.concat(ls.get(LS_PROFILES) || [])); }
  } catch { /* file:// or offline: the standard profiles still work */ }
}

window.designer = {
  version: VERSION,
  get layout() { return layout; }, set layout(v) { layout = v; changed(); },
  get selection() { return selection; }, get store() { return store; }, get savedId() { return savedId; },
  get profiles() { return profiles; }, get state() { return gaugeState; }, controlsOf: (t, o) => controlsOf(t, o), view, history, laser: () => laserSVG(layout, laserOptions()), refreshSaved,
  ready: start(),
};
