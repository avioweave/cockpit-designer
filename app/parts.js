// parts.js - everything the laser cuts for a panel project, as a list of flat parts with numbers: the panel tiles
// (with their holes, engraving and joint edges), backer strips, bowtie keys, and the glareshield's pieces (split to
// fit the bed when needed). Plus the fastener list and every warning. Pure, unit tested.
//
// A part: { id, kind, name, qty, outline: [[x, y]], holes: [shape | { type: 'poly', pts }], cutLines: [[[x, y]...]],
//           engrave: [...], labels: [{ text, x, y, size }], size: { w, h }, fit: 'as-is' | 'turned' | null, from }
// Part coordinates are local: the outline's bounding box starts at (0, 0).

import { collectCuts, avoidBoxes, checkClearance } from './cuts.js';
import { tileCells, seamSegments, tileOutline, oversizeTiles } from './tiling.js';
import { SIZES } from './joints.js';
import { fitOnBed, usable, machineProblems } from './machine.js';
import { deviceGeometry, statusOf } from './hardware.js';
import { wallParts } from './wall.js';
import { enclosureParts } from './enclosure.js';
import { collisions, placeRibs } from './collide.js';
import { tileOrientation } from './tiling.js';
import { polyBounds, movePts, moveShape, rectOf, shapeGap, pointInPoly, cleanPoly } from './geom.js';

const ARROW = { right: '\u2192', left: '\u2190', up: '\u2191', down: '\u2193' };

// Clip a segment to a rectangle (Liang-Barsky). Returns [x1, y1, x2, y2] or null.
export function clipSegment(x1, y1, x2, y2, r) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - r.x], [dx, r.x + r.w - x1], [-dy, y1 - r.y], [dy, r.y + r.h - y1]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

// A spot for a label of `text` at font `size` inside a part: the whole label box inside the outline and at least
// 1.5 mm clear of every hole and slit. Tries the candidates in order; null when none fits (the caller adds more).
export function freeSpot(outline, holes, candidates, size = 4, text = 'XX', cutLines = []) {
  const w = Math.max(size * 2, String(text).length * size * 0.6), h = size * 1.3;
  const blocks = [...holes.map((q) => (q.type === 'poly' ? { type: 'rect', ...polyBounds(q.pts) } : q)),
    ...cutLines.map((l) => ({ type: 'rect', ...polyBounds(l) }))];
  for (const [x, y] of candidates) {
    const box = { type: 'rect', x: x - w / 2, y: y - h / 2, w, h };
    const corners = [[box.x, box.y], [box.x + w, box.y], [box.x + w, box.y + h], [box.x, box.y + h], [x, y]];
    if (!corners.every(([cx, cy]) => pointInPoly(cx, cy, outline))) continue;
    if (polyEdgeGap(outline, box) < 1.5) continue;
    if (blocks.every((b) => shapeGap(b, box) > 1.5)) return { x, y };
  }
  return null;
}

// Distance from a box to the nearest outline edge (the box is inside the outline).
function polyEdgeGap(pts, box) {
  let best = Infinity;
  const cs = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    for (const [px, py] of cs) {
      const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0;
      best = Math.min(best, Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)));
    }
  }
  return best;
}

// A grid of candidate spots over a box, nearest to (px, py) first.
function gridSpots(b, px, py, step = 6) {
  const out = [];
  for (let y = b.y + step / 2; y < b.y + b.h; y += step) for (let x = b.x + step / 2; x < b.x + b.w; x += step) out.push([x, y]);
  return out.sort((p, q) => Math.hypot(p[0] - px, p[1] - py) - Math.hypot(q[0] - px, q[1] - py));
}
const spotOr = (outline, holes, cands, size, text, cutLines = []) => {
  const b = polyBounds(outline);
  return freeSpot(outline, holes, cands, size, text, cutLines) || freeSpot(outline, holes, gridSpots(b, cands[0][0], cands[0][1], 3), size, text, cutLines) || { x: cands[0][0], y: cands[0][1] };
};

function localize(part) {
  const b = polyBounds(part.outline);
  const dx = -b.x, dy = -b.y;
  part.outline = movePts(part.outline, dx, dy);
  part.holes = (part.holes || []).map((h) => moveShape(h, dx, dy));
  part.cutLines = (part.cutLines || []).map((l) => movePts(l, dx, dy));
  part.engrave = (part.engrave || []).map((e) => (e.type === 'text' ? { ...e, x: e.x + dx, y: e.y + dy } : { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy }));
  part.labels = (part.labels || []).map((l) => ({ ...l, x: l.x + dx, y: l.y + dy }));
  part.origin = [b.x, b.y];               // where (0, 0) of the part sits in its source drawing
  part.size = { w: b.w, h: b.h };
  return part;
}

// Split a straight strip part (outline from u = 0 to L, height h, top tabs at v < 0) into pieces no longer than
// `max`, cutting only at u positions clear of tabs, slits and ends. Each cut gets a splice plate.
function splitStrip(part, max, gap = 12) {
  const L = part.length;
  if (!(L > max)) return { pieces: [part], splices: [] };
  const busy = [];
  for (const [x, y] of part.outline) if (y < -1e-6) busy.push(x);
  for (const l of part.cutLines) for (const [x] of l) busy.push(x);
  const ok = (u) => busy.every((b) => Math.abs(b - u) > gap) && u > gap && u < L - gap;
  const cuts = [];
  let start = 0;
  while (L - start > max) {
    let u = start + max - 1;
    while (u > start + gap && !ok(u)) u -= 1;
    if (u <= start + gap) return { pieces: [part], splices: [], error: `${part.id} (${part.name}) is ${Math.round(L)} mm long and has no clear place to split; shorten it or turn on passthrough.` };
    cuts.push(u); start = u;
  }
  const bounds = [0, ...cuts, L];
  const pieces = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i], b = bounds[i + 1];
    const out = [];
    for (const [x, y] of part.outline) { if (x >= a - 1e-6 && x <= b + 1e-6) out.push([x, y]); }
    // rebuild a clean outline: top edge (with tabs) from a to b, then the bottom corners
    const top = part.outline.filter(([x, y]) => y <= 1e-6 && x >= a - 1e-6 && x <= b + 1e-6);
    const H = Math.max(...part.outline.map(([, y]) => y));
    const outline = cleanPoly([[a, 0], ...top.filter(([x]) => x > a + 1e-6 && x < b - 1e-6), [b, 0], [b, H], [a, H]]);
    pieces.push({ ...part, id: `${part.id}.${i + 1}`, name: `${part.name}, piece ${i + 1} of ${bounds.length - 1}`, outline, length: b - a,
      cutLines: part.cutLines.filter((l) => l.every(([x]) => x >= a && x <= b)), joinsTo: [i > 0 ? `${part.id}.${i}` : null, i < bounds.length - 2 ? `${part.id}.${i + 2}` : null].filter(Boolean) });
  }
  const H = part.height || 40;
  const splices = cuts.map((u, i) => ({ id: `${part.id}.S${i + 1}`, kind: 'splice', name: `Splice plate behind ${part.id}.${i + 1} / ${part.id}.${i + 2}`, qty: 1,
    outline: [[0, 0], [SIZES.strip.width, 0], [SIZES.strip.width, Math.max(10, H - 8)], [0, Math.max(10, H - 8)]], holes: [], cutLines: [], labels: [] }));
  return { pieces, splices };
}

// Split any long flat part across its length (x) into pieces that fit the bed (either way round unless locked),
// cutting only where no hole, slit or end joint is near. Each cut gets a glued splice plate. Returns
// { pieces, splices, error }. Parts are in their own coordinates (bounding box from 0).
export function splitLong(raw, machine, { locked = false, gap = 10 } = {}) {
  const b = polyBounds(raw.outline);
  const u = usable(machine);
  const h = b.h;
  const maxLen = Math.max(h <= u.h + 1e-6 ? u.w : 0, !locked && h <= u.w + 1e-6 ? u.h : 0) - 2;
  if (!(maxLen > 30)) return { pieces: [raw], splices: [], error: `${raw.id} (${raw.name}) is ${Math.round(h)} mm wide: wider than the bed either way round.` };
  if (b.w <= maxLen) return { pieces: [raw], splices: [] };
  const busy = [];
  for (const q of raw.holes || []) { const r = q.type === 'poly' ? polyBounds(q.pts) : rectOf(q); busy.push([r.x - gap, r.x + r.w + gap]); }
  for (const l of raw.cutLines || []) { const r = polyBounds(l); busy.push([r.x - gap, r.x + r.w + gap]); }
  // keep away from shaped ends (fingers, slants, tabs): the first and last 30 mm
  busy.push([b.x - 1, b.x + 30], [b.x + b.w - 30, b.x + b.w + 1]);
  const ok = (x) => busy.every(([p, q]) => x < p || x > q);
  // as few pieces as fit, cut near even spacing; else cut greedily as far along as each piece allows
  let cuts = null;
  for (let n = Math.ceil(b.w / maxLen); n <= Math.ceil(b.w / maxLen) + 2 && !cuts; n++) {
    const tryCuts = [];
    let prev = b.x, good = true;
    for (let k = 1; k < n && good; k++) {
      const target = b.x + (b.w * k) / n;
      let found = null;
      for (let d = 0; d <= b.w / n / 2 && found === null; d += 1) for (const x of [target - d, target + d]) if (found === null && ok(x) && x - prev <= maxLen && x - prev > 40) found = x;
      if (found === null) good = false; else { tryCuts.push(found); prev = found; }
    }
    if (good && b.x + b.w - prev <= maxLen) cuts = tryCuts;
  }
  if (!cuts) {
    cuts = [];
    let start = b.x;
    while (b.x + b.w - start > maxLen) {
      let x = start + maxLen;
      while (x > start + 40 && !ok(x)) x -= 1;
      if (x <= start + 40) return { pieces: [raw], splices: [], error: `${raw.id} (${raw.name}) is ${Math.round(b.w)} mm long and has no clear place to split; turn on passthrough or change it.` };
      cuts.push(x); start = x;
    }
  }
  const bounds = [b.x, ...cuts, b.x + b.w];
  const pieces = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const x0 = bounds[i], x1 = bounds[i + 1];
    const inside = (r) => { const cx = r.x + r.w / 2; return cx >= x0 && cx < x1; };
    pieces.push({ ...raw, id: `${raw.id}.${i + 1}`, name: `${raw.name}, piece ${i + 1} of ${bounds.length - 1}`, outline: clipPolyX(raw.outline, x0, x1),
      holes: (raw.holes || []).filter((q) => inside(q.type === 'poly' ? polyBounds(q.pts) : rectOf(q))),
      cutLines: (raw.cutLines || []).filter((l) => inside(polyBounds(l))),
      bends: (raw.bends || []).filter((bd) => bd.zone[0] >= x0 && bd.zone[1] <= x1).map((bd) => ({ ...bd, zone: [bd.zone[0] - x0, bd.zone[1] - x0] })),
      labels: [], joinsTo: [i > 0 ? `${raw.id}.${i}` : null, i < bounds.length - 2 ? `${raw.id}.${i + 2}` : null].filter(Boolean) });
  }
  const splices = cuts.map((x, i) => {
    const ys = clipPolyX(raw.outline, x - 1, x + 1).map(([, y]) => y);
    const len = Math.max(10, Math.max(...ys) - Math.min(...ys) - 8);
    return { id: `${raw.id}.S${i + 1}`, kind: 'splice', name: `Splice plate behind ${raw.id}.${i + 1} / ${raw.id}.${i + 2}`, qty: 1,
      outline: [[0, 0], [SIZES.strip.width, 0], [SIZES.strip.width, len], [0, len]], holes: [], cutLines: [], labels: [] };
  });
  return { pieces, splices };
}

// Everything. ctx = { profiles, devices, machine, faceOutlines, isRound }
export function buildProject(layout, ctx) {
  const { profiles, devices, machine } = ctx;
  const tiling = layout.tiling || { joint: 'backer', seamsX: [], seamsY: [], fit: 0 };
  const joint = tiling.joint || 'backer';
  const seamsX = [...(tiling.seamsX || [])].sort((a, b) => a - b), seamsY = [...(tiling.seamsY || [])].sort((a, b) => a - b);
  const warnings = [];
  const fasteners = new Map();
  // supplies (glue, LED strip) are listed once, with what they are for; screws and washers are counted
  const addF = (name, n, why, supply = false) => { if (!n) return; const f = fasteners.get(name) || { name, count: 0, why: new Set(), supply }; f.count = supply ? 1 : f.count + n; f.why.add(why); fasteners.set(name, f); };

  for (const p of machineProblems(machine)) warnings.push({ kind: 'machine', message: `Machine: ${p}.` });
  const locked = new Set(tiling.locked || []);
  const cuts = collectCuts(layout, { profiles, devices });
  const clearance = checkClearance(layout, cuts, { web: machine.web, seamsX, seamsY });
  for (const c of clearance) warnings.push({ kind: c.kind, message: c.message, line: c.line });

  // unverified hardware: drawn hatched; the laser file must say so
  const unverified = [];
  for (const it of layout.items) {
    if (it.kind !== 'device') continue;
    const p = devices?.byId[it.device];
    if (!p) { warnings.push({ kind: 'device', message: `${it.id}: unknown device "${it.device}".` }); continue; }
    const g = deviceGeometry(it, p, { web: machine.web });
    for (const pr of g.problems) warnings.push({ kind: 'device', message: `${it.id} (${p.name}): ${pr}.` });
    if (g.status === 'estimate') unverified.push({ id: it.id, name: p.name, what: [...new Set(g.unverified)] });
    if (p.holes?.positions?.length) {
      const screw = (p.holes.screw || 'M4 pan head').split(',')[0].trim();
      addF(/screw|bolt/i.test(screw) ? screw : `${screw} screw`, p.holes.positions.length, p.name);
      if (/washer/i.test(p.holes.screw || '')) addF('Plastic washer', p.holes.positions.length, p.name);
    }
  }
  for (const u of unverified) warnings.push({ kind: 'unverified', message: `${u.id} (${u.name}): ${u.what.join(', ')} not verified. MEASURE BEFORE CUTTING.` });
  for (const it of layout.items) {
    if (it.kind === 'gauge' && it.profile && profiles?.byId[it.profile]?.holes?.positions?.length) addF('#6 or M3.5 instrument screw', profiles.byId[it.profile].holes.positions.length, '3 1/8 and 2 1/4 in instruments');
  }

  // ---- the enclosure first: its tabs shape the panel's outer edges
  const slots = cuts.filter((c) => c.kind === 'slot').map((c) => {
    const it = c.item, p = devices?.byId[it.device];
    return { x: rectOf(c.shape).x, w: rectOf(c.shape).w, depth: rectOf(c.shape).h, depthBehind: p?.body?.depthBehind ?? 80 };
  });
  const encOn = !!layout.enclosure?.enabled;
  const ribs = encOn && layout.enclosure.back === 'ribs' ? placeRibs(layout, { profiles, devices, web: machine.web, thickness: machine.thickness }) : { xs: [], skipped: [] };
  for (const s of ribs.skipped) warnings.push({ kind: 'enclosure', message: `No clear place for a rib near ${Math.round(s)} mm (device bodies behind the panel): left out.` });
  const enc = encOn ? enclosureParts(layout, { thickness: machine.thickness, kerf: machine.kerf, fit: tiling.fit || 0, slots, ribXs: ribs.xs, seamsX, seamsY }) : { parts: [], warnings: [], tabs: [], ribs: [] };
  for (const m of enc.warnings) warnings.push({ kind: 'enclosure', message: `Enclosure: ${m}` });
  const issues = collisions(layout, { profiles, devices, web: machine.web, thickness: machine.thickness, ribs: enc.ribs });

  // ---- tiles
  const segments = seamSegments(layout, seamsX, seamsY, { joint, cuts, kerf: machine.kerf, fit: tiling.fit || 0, web: machine.web });
  const cells = tileCells(layout, seamsX, seamsY);
  const multi = cells.length > 1;
  for (const o of oversizeTiles(layout, seamsX, seamsY, machine, joint)) warnings.push({ kind: 'fit', message: `Tile ${o.id} needs ${Math.round(o.need.w)} x ${Math.round(o.need.h)} mm: larger than the bed. Add a seam or move one.` });
  const parts = [];
  const engraveItems = layout.items.filter((it) => it.kind === 'text' || it.kind === 'line' || (it.kind === 'rect' && it.layer !== 'cut'));
  for (const t of cells) {
    const cell = { x: t.x0, y: t.y0, w: t.x1 - t.x0, h: t.y1 - t.y0 };
    const inCell = (x, y) => x >= t.x0 - 1e-6 && x < t.x1 + (t.col === t.cols - 1 ? 1e-6 : 0) && y >= t.y0 - 1e-6 && y < t.y1 + (t.row === t.rows - 1 ? 1e-6 : 0);
    const outline = tileOutline(layout, t, segments, slots, enc.tabs);
    const holes = [];
    for (const c of cuts) {
      if (c.kind === 'slot') continue;
      const r = rectOf(c.shape);
      if (inCell(r.x + r.w / 2, r.y + r.h / 2)) holes.push({ ...c.shape, from: c.id, label: c.label });
    }
    for (const seg of segments) if (seg.A === t.id || seg.B === t.id) {
      // bowtie keys: their halves are notches in the tile edges already; nothing to add
    }
    const engrave = [];
    for (const it of engraveItems) {
      if (it.kind === 'text') {
        if (inCell(it.x + it.w / 2, it.y + it.h / 2)) {
          engrave.push({ type: 'text', from: it.id, text: it.text, x: it.align === 'left' ? it.x : it.align === 'right' ? it.x + it.w : it.x + it.w / 2, y: it.y + it.h / 2, size: it.size, align: it.align, font: it.font, rot: it.rot || 0, cx: it.x + it.w / 2, cy: it.y + it.h / 2 });
          if (it.x < t.x0 || it.x + it.w > t.x1 || it.y < t.y0 || it.y + it.h > t.y1) warnings.push({ kind: 'text-seam', message: `Text ${it.id} ("${it.text}") crosses a seam; it is engraved on tile ${t.id} only.` });
        }
      } else {
        const segs = it.kind === 'line' ? [[it.x1, it.y1, it.x2, it.y2, it.width]]
          : [[it.x, it.y, it.x + it.w, it.y], [it.x + it.w, it.y, it.x + it.w, it.y + it.h], [it.x + it.w, it.y + it.h, it.x, it.y + it.h], [it.x, it.y + it.h, it.x, it.y]].map((s) => [...s, it.width]);
        for (const [x1, y1, x2, y2, w] of segs) {
          const c = clipSegment(x1, y1, x2, y2, cell);
          if (c && Math.hypot(c[2] - c[0], c[3] - c[1]) > 1e-6) engrave.push({ type: 'line', from: it.id, x1: c[0], y1: c[1], x2: c[2], y2: c[3], width: w });
        }
      }
    }
    // part number and "joins" arrows, clear of the holes
    const labels = [];
    if (multi) {
      const m = 12;
      const main = spotOr(outline, holes, [[t.x0 + m + 8, t.y0 + m], [t.x1 - m - 8, t.y0 + m], [t.x0 + m + 8, t.y1 - m], [t.x1 - m - 8, t.y1 - m], [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2]], 6, t.id);
      labels.push({ text: t.id, x: main.x, y: main.y, size: 6 });
      for (const seg of segments) {
        if (seg.A !== t.id && seg.B !== t.id) continue;
        const other = seg.A === t.id ? seg.B : seg.A;
        const dir = seg.axis === 'x' ? (seg.A === t.id ? 'right' : 'left') : (seg.A === t.id ? 'down' : 'up');
        const off = 14 + (joint === 'puzzle' || joint === 'finger' ? 0 : 0);
        const mid = (seg.a + seg.b) / 2;
        const cand = [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => {
          const u = seg.a + (seg.b - seg.a) * f;
          return seg.axis === 'x' ? [seg.s + (dir === 'right' ? -off - 10 : off + 10), u] : [u, seg.s + (dir === 'down' ? -off : off)];
        });
        const text = `${t.id} ${ARROW[dir]} joins ${other}`;
        const spot = spotOr(outline, [...holes, ...labels.map((l) => ({ type: 'rect', x: l.x - l.text.length * l.size * 0.3, y: l.y - l.size * 0.65, w: l.text.length * l.size * 0.6, h: l.size * 1.3 }))], cand, 3.5, text);
        labels.push({ text, x: spot.x, y: spot.y, size: 3.5, mid });
      }
    }
    const part = localize({ id: multi ? t.id : 'P1', kind: 'tile', name: multi ? `Panel tile ${t.id}` : 'Panel', qty: 1, outline, holes, cutLines: [], engrave, labels, cell });
    part.fit = fitOnBed(machine, part.size.w, part.size.h);
    parts.push(part);
  }
  // backer strips and bowtie keys
  let si = 1, ki = 1;
  for (const seg of segments) {
    for (const s of seg.strips) {
      const len = s.axis === 'x' ? s.h : s.w, wid = SIZES.strip.width;
      const holes = [];
      for (let u = SIZES.strip.holeIn + 5; u <= len - SIZES.strip.holeIn - 5 + 1e-6; u += SIZES.strip.holeStep) {
        for (const v of [wid / 2 - SIZES.strip.holeIn, wid / 2 + SIZES.strip.holeIn]) holes.push({ type: 'circle', cx: v, cy: u, r: SIZES.strip.holeD / 2 });
      }
      const id = `S${si++}`;
      const strip = localize({ id, kind: 'strip', name: `Backer strip behind ${seg.A} | ${seg.B}`, qty: 1, outline: [[0, 0], [wid, 0], [wid, len], [0, len]], holes, cutLines: [], engrave: [],
        labels: [{ text: `${id}: ${seg.A} | ${seg.B}`, x: wid / 2, y: Math.min(len / 2, 30), size: 3.5, rot: 90 }], placed: s });
      strip.fit = fitOnBed(machine, strip.size.w, strip.size.h);
      parts.push(strip);
      addF('#4 x 3/8 in wood screw (or glue)', holes.length, 'backer strips');
      // a strip behind the panel must not hit a device body
      for (const it of layout.items) {
        if (it.kind !== 'device' || !devices?.byId[it.device]) continue;
        const k = deviceGeometry(it, devices.byId[it.device]).keepout;
        if (k && shapeGap({ type: 'rect', ...s }, k) <= 0) warnings.push({ kind: 'keepout', message: `${id} runs behind ${it.id}'s body: move the seam or the device.` });
      }
    }
    for (const k of seg.keys) {
      const id = `K${ki++}`;
      const key = localize({ id, kind: 'key', name: `Bowtie key for ${seg.A} | ${seg.B}`, qty: 1, outline: k, holes: [], cutLines: [], engrave: [], labels: [] });
      key.fit = 'as-is';
      parts.push(key);
    }
  }
  if (segments.some((s) => s.keys.length)) addF('Wood glue', 1, 'bowtie keys', true);
  for (const seg of segments) {
    if (joint !== 'backer' && !seg.spots.length) warnings.push({ kind: 'joint', message: `Seam ${seg.A} | ${seg.B} has no room for a ${joint} joint (too close to cutouts): it is a plain butt joint. Add a backer strip by hand or move the seam.` });
  }

  // ---- enclosure parts: split what is longer than the bed, number everything
  if (encOn) {
    for (const raw0 of enc.parts) {
      const raw = localize({ ...raw0, engrave: [] });
      const { pieces, splices, error } = splitLong(raw, machine, { locked: locked.has(raw.id) });
      if (error) warnings.push({ kind: 'fit', message: error });
      for (const pc of [...pieces, ...splices]) parts.push(localize({ ...pc, engrave: [] }));
      if (splices.length) addF('Wood glue', 1, 'frame splices', true);
    }
    addF('Wood glue', 1, 'enclosure joints', true);
    if (enc.tabs.length) addF('Wood glue', 1, 'panel tabs in the walls', true);
  }

  // ---- glareshield wall
  if (layout.wall?.enabled) {
    const w = wallParts(layout.wall, layout.panel.width, { thickness: machine.thickness, kerf: machine.kerf, fit: tiling.fit || 0 });
    for (const m of w.warnings) warnings.push({ kind: 'wall', message: `Wall: ${m}` });
    const u = usable(machine);
    for (const raw of w.parts) {
      const p0 = localize({ ...raw, engrave: [] });
      if (p0.kind === 'wall-plate' && !fitOnBed(machine, p0.size.w, p0.size.h)) {
        for (const piece of splitPlate(raw, machine, joint, tiling.fit || 0)) parts.push(piece);
        continue;
      }
      if ((p0.kind === 'wall-fascia' || p0.kind === 'wall-ledge' || p0.kind === 'wall-side') && !fitOnBed(machine, p0.size.w, p0.size.h)) {
        const max = Math.max(u.w, Number.isFinite(u.h) ? u.h : 0) - 2;
        const { pieces, splices, error } = splitStrip(raw, max);
        if (error) warnings.push({ kind: 'fit', message: error });
        for (const pc of [...pieces, ...splices]) { const q = localize({ ...pc, engrave: [] }); q.fit = fitOnBed(machine, q.size.w, q.size.h); parts.push(q); }
        if (splices.length) addF('Wood glue', 1, 'wall splices', true);
        continue;
      }
      p0.fit = fitOnBed(machine, p0.size.w, p0.size.h);
      parts.push(p0);
    }
    addF('Wood glue', 1, 'glareshield', true);
    if (layout.wall.led?.enabled) addF(`LED strip, ${layout.wall.led.width} mm wide, about ${Math.round(layout.panel.width / 10) / 100} m`, 1, 'glareshield light', true);
    // part labels on wall pieces
  }
  // part numbers on everything that has none yet
  for (const p of parts) {
    if (p.labels.length || p.kind === 'tile' || p.kind === 'key') continue;
    const size = Math.max(2, Math.min(4, p.size.h / 3, p.size.w / (p.id.length * 0.7)));
    const spot = spotOr(p.outline, p.holes, [[Math.min(p.size.w / 2, 30), p.size.h / 2], [p.size.w / 2, p.size.h / 2]], size, p.id, p.cutLines);
    p.labels.push({ text: p.id, x: spot.x, y: spot.y, size });
  }
  // how each part lies on the bed: as drawn, or a quarter turn; locked parts never turn
  const pass = Number.isFinite(usable(machine).h) ? '' : ' (passthrough)';
  for (const p of parts) {
    p.locked = locked.has(p.id);
    p.fit = tileOrientation({ w: p.size.w, h: p.size.h }, machine, { locked: p.locked });
    if (!p.fit) warnings.push({ kind: 'fit', message: `${p.id} (${p.name}, ${Math.round(p.size.w)} x ${Math.round(p.size.h)} mm) does not fit the bed${p.locked ? ' with its rotation locked' : ''}.` });
    // the feed arrow: which way the part goes into the machine (the bed's depth); turned parts feed sideways
    if ((p.kind === 'tile' || p.kind === 'frame-strip' || p.kind === 'frame-base') && p.fit && p.size.w > 50 && p.size.h > 30) {
      const text = p.fit === 'turned' ? `\u2194 feed${pass}` : `\u2195 feed${pass}`;
      const spot = freeSpot(p.outline, p.holes, gridSpots({ x: 0, y: 0, w: p.size.w, h: p.size.h }, p.size.w * 0.5, p.size.h * 0.75, 4)
        .filter(([x, y]) => p.labels.every((l) => Math.abs(l.y - y) > 6 || Math.abs(l.x - x) > (l.text.length + text.length) * 1.2)), 3, text, p.cutLines);
      if (spot) p.labels.push({ text, x: spot.x, y: spot.y, size: 3, feed: true });
    }
  }
  const bodies = layout.items.filter((it) => it.kind === 'device' && devices?.byId[it.device]?.kind === 'slide-in').map((it) => ({ id: it.id, rect: deviceGeometry(it, devices.byId[it.device], { web: machine.web }).body })).filter((b) => b.rect);
  return { parts, segments, cells, issues, bodies, enclosure: enc, ribs: ribs.xs, warnings, fasteners: [...fasteners.values()].map((f) => ({ name: f.name, count: f.count, why: [...f.why].join(', '), supply: f.supply })), cuts, unverified, clearance };
}

// Split the wall's top plate across its width (vertical seams), joined with the panel's joint style.
function splitPlate(raw, machine, joint, fit) {
  const b = polyBounds(raw.outline);
  const u = usable(machine);
  const n = Math.ceil(b.w / (u.w - 2 * (SIZES.dovetail.depth + 2)));
  const xs = Array.from({ length: n - 1 }, (_, i) => b.x + (b.w * (i + 1)) / n);
  // keep seams away from holes (slots, wire hole)
  const clear = (x) => raw.holes.every((h) => { const r = h.type === 'poly' ? polyBounds(h.pts) : rectOf(h); return x < r.x - machine.web || x > r.x + r.w + machine.web; });
  const seams = xs.map((x) => { for (let d = 0; d < 80; d++) for (const s of [x - d, x + d]) if (clear(s)) return s; return x; });
  const bounds = [b.x, ...seams, b.x + b.w];
  const pieces = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const x0 = bounds[i], x1 = bounds[i + 1];
    // clip the plate polygon to [x0, x1] (it is x-monotone along its front edge, back edge at z = 0)
    const clipped = clipPolyX(raw.outline, x0, x1);
    // replace the straight cut edges with joints (local seam from z = 0 to the front edge)
    const pts = clipped;
    pieces.push(localize({ ...raw, id: `W0.${i + 1}`, name: `Top plate, piece ${i + 1} of ${bounds.length - 1}`, outline: pts,
      holes: raw.holes.filter((h) => { const r = h.type === 'poly' ? polyBounds(h.pts) : rectOf(h); const cx = r.x + r.w / 2; return cx >= x0 && cx < x1; }), cutLines: [], engrave: [], labels: [] }));
  }
  // a splice plate under each plate seam (glued), as deep as the plate is there, less 10 mm
  seams.forEach((x, i) => {
    const depth = Math.max(...clipPolyX(raw.outline, x - 1, x + 1).map(([, z]) => z)) - 10;
    if (depth > 10) pieces.push(localize({ id: `W0.S${i + 1}`, kind: 'splice', name: `Splice plate under W0.${i + 1} / W0.${i + 2}`, qty: 1, outline: [[0, 0], [SIZES.strip.width, 0], [SIZES.strip.width, depth], [0, depth]], holes: [], cutLines: [], engrave: [], labels: [] }));
  });
  return pieces;
}

// Sutherland-Hodgman clip of a polygon to x0 <= x <= x1.
export function clipPolyX(pts, x0, x1) {
  const clip = (poly, keep, xAt) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ia = keep(a), ib = keep(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (xAt - a[0]) / (b[0] - a[0]); out.push([xAt, a[1] + t * (b[1] - a[1])]); }
    }
    return out;
  };
  return cleanPoly(clip(clip(pts, (p) => p[0] >= x0 - 1e-9, x0), (p) => p[0] <= x1 + 1e-9, x1));
}

export const partLabels = (project) => project.parts.map((p) => p.id);
