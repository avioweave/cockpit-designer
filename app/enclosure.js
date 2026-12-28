// enclosure.js - a box around the whole dashboard: a frame wall all round the panel's edge (sides, plus optional
// top and bottom lips), a base the panel and walls stand on, a back brace or ribs for stiffness, and a tilt so the
// panel leans back. Pure geometry, unit tested.
//
// Seen from the front, the frame follows the panel's outline: straight runs along its edges, and at each corner
// either a HARD corner (the two wall pieces meet with a finger joint) or a ROUND corner of radius r (one wall strip
// bends round it: a kerf-bent living hinge, or a stack of glued rings). The panel's own corners take the same radii.
//
//   enclosure = { enabled, depth, setback, top, bottom: 'none' | 'lip' | 'base', baseDepth, tilt,
//                 corners: [{ style: 'hard' | 'round', r }] x 4 (top-left, top-right, bottom-right, bottom-left),
//                 curve: 'kerf' | 'ribs', back: 'none' | 'brace' | 'ribs', braceH }
//   depth   = how far the walls reach back, measured square to the panel, from their front edge
//   setback = how far the walls' front edge stands in front of the panel's face (a rim)
//   tilt    = degrees the panel leans back; the base stays flat, so the walls' lower ends are cut on a slant
//
// Joints: hard corners = finger joints (kerf compensated); panel-to-wall and wall/panel/rib-to-base = tabs and
// slots. Wall strips are developed flat: u runs along the wall (its middle, the bending axis), v across it from the
// front edge (0) to the back edge (depth).

import { arcPts, cleanPoly, r3 } from './geom.js';
import { offsetPolyline } from './joints.js';
import { kerfPattern, MIN_BEND_RATIO } from './wall.js';

export const ENCLOSURE_SIZES = { tab: 20, tabStep: 110, tabEnd: 25, finger: 12, edge: 6, ribWidth: 12 };
export const CORNER_NAMES = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

export function defaultEnclosure() {
  return {
    enabled: false, depth: 100, setback: 6, top: true, bottom: 'base', baseDepth: 220, tilt: 0,
    corners: [{ style: 'round', r: 40 }, { style: 'round', r: 40 }, { style: 'hard', r: 0 }, { style: 'hard', r: 0 }],
    curve: 'kerf', back: 'brace', braceH: 60,
  };
}

const rad = (deg) => (deg * Math.PI) / 180;

// Which walls exist.
export const wallsOf = (enc) => ({ left: true, top: !!enc.top, right: true, bottom: enc.bottom === 'lip' });

// The four corners as they will be built: { exists (both walls there), style, r (the panel corner's radius) }.
// A corner can only be round where both of its walls exist.
export function enclosureCorners(layout) {
  const enc = layout.enclosure, W = layout.panel.width, H = layout.panel.height;
  const w = wallsOf(enc);
  const pairs = [[w.left, w.top], [w.top, w.right], [w.right, w.bottom], [w.bottom, w.left]];
  const maxR = Math.max(0, Math.min(W, H) / 2 - 5);
  return pairs.map(([a, b], i) => {
    const c = enc.corners?.[i] || { style: 'hard', r: 0 };
    const exists = a && b;
    const round = exists && c.style === 'round' && c.r > 0;
    return { exists, style: round ? 'round' : 'hard', r: round ? Math.min(c.r, maxR) : 0 };
  });
}

// The panel's corner radii [tl, tr, br, bl]: from the enclosure when it is on, else the panel's own radius.
export function cornerRadii(layout) {
  if (layout.enclosure?.enabled) return enclosureCorners(layout).map((c) => c.r);
  const r = layout.panel.radius || 0;
  return [r, r, r, r];
}

// Tab and slot sizes (as drawn) for a nominal tab w wide in material t thick.
export function tabSlot(w, t, kerf = 0, fit = 0) {
  return { tabW: w + kerf - fit, tabH: t + kerf / 2, slotW: w - kerf + fit, slotH: t - kerf + fit };
}

// Even spots along a straight stretch [a, b], keeping `end` from each end, skipping anything in `avoid` ([lo, hi]).
function spotsAlong(a, b, { end = ENCLOSURE_SIZES.tabEnd, step = ENCLOSURE_SIZES.tabStep, avoid = [], w = ENCLOSURE_SIZES.tab } = {}) {
  const lo = a + end, hi = b - end;
  if (hi < lo) return (b - a) > w + 8 ? [(a + b) / 2].filter((u) => !avoid.some(([p, q]) => u + w / 2 > p && u - w / 2 < q)) : [];
  const n = Math.max(2, Math.round((hi - lo) / step) + 1);
  const raw = Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
  const out = [];
  for (let u of raw) {
    // nudge a blocked spot to the nearest free place nearby
    let ok = null;
    for (let d = 0; d <= step / 2 && ok === null; d += 2) for (const v of [u - d, u + d]) {
      if (ok !== null || v < lo - 1e-9 || v > hi + 1e-9) continue;
      if (!avoid.some(([p, q]) => v + w / 2 > p && v - w / 2 < q) && out.every((o) => Math.abs(o - v) > w * 2)) ok = v;
    }
    if (ok !== null) out.push(ok);
  }
  return out;
}

// Tabs on the panel's edges that go into the walls (and the base). Panel coordinates.
//   [{ edge: 'top' | 'right' | 'bottom' | 'left', u (x for top/bottom, y for left/right), w, h }]  (as drawn)
//   slots: slide-in slots [{ x, w }]; seamsX/Y keep tabs away from tile seams.
export function panelTabs(layout, { thickness = 3.175, kerf = 0, fit = 0, slots = [], seamsX = [], seamsY = [] } = {}) {
  const enc = layout.enclosure;
  if (!enc?.enabled) return [];
  const W = layout.panel.width, H = layout.panel.height, t = thickness;
  const [rtl, rtr, rbr, rbl] = cornerRadii(layout);
  const w = wallsOf(enc), ts = tabSlot(ENCLOSURE_SIZES.tab, t, kerf, fit);
  const seamAv = (list) => list.map((s) => [s - 15, s + 15]);
  const out = [];
  const add = (edge, us) => us.forEach((u) => out.push({ edge, u: r3(u), w: ts.tabW, h: ts.tabH }));
  if (w.top) add('top', spotsAlong(rtl, W - rtr, { avoid: seamAv(seamsX) }));
  add('right', spotsAlong(rtr, H - rbr, { avoid: seamAv(seamsY) }));
  add('left', spotsAlong(rtl, H - rbl, { avoid: seamAv(seamsY) }));
  if (w.bottom || enc.bottom === 'base') add('bottom', spotsAlong(rbl, W - rbr, { avoid: [...seamAv(seamsX), ...slots.map((s) => [s.x - 12, s.x + s.w + 12])] }));
  return out;
}

// The frame's middle line (seen from the front), walked clockwise from the bottom of the left side:
//   [{ type: 'line', edge, from, to, len } | { type: 'arc', corner, c, r, a0, a1, len } | { type: 'break', corner, kind }]
// Lines and arcs are offset t/2 outside the panel's edge. Breaks: 'hard' (finger joint), 'open' (no wall beyond).
export function framePath(layout, thickness = 3.175) {
  const W = layout.panel.width, H = layout.panel.height, t = thickness, h = t / 2;
  const enc = layout.enclosure, w = wallsOf(enc), C = enclosureCorners(layout);
  const [rtl, rtr, rbr, rbl] = C.map((c) => c.r);
  const edges = [
    { edge: 'left', on: w.left, from: [-h, H - rbl], to: [-h, rtl] },
    { edge: 'top', on: w.top, from: [rtl, -h], to: [W - rtr, -h] },
    { edge: 'right', on: w.right, from: [W + h, rtr], to: [W + h, H - rbr] },
    { edge: 'bottom', on: w.bottom, from: [W - rbr, H + h], to: [rbl, H + h] },
  ];
  // corner after each edge: tl, tr, br, bl; arc centers at the panel's corner arc centers
  const centers = [[rtl, rtl], [W - rtr, rtr], [W - rbr, H - rbr], [rbl, H - rbl]];
  const startA = [Math.PI, 1.5 * Math.PI, 0, 0.5 * Math.PI];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const e = edges[i];
    if (e.on) out.push({ type: 'line', edge: e.edge, from: e.from, to: e.to, len: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) });
    const c = C[i];
    if (c.exists && c.style === 'round') {
      const r = c.r + h;
      out.push({ type: 'arc', corner: i, c: centers[i], r, a0: startA[i], a1: startA[i] + Math.PI / 2, len: (r * Math.PI) / 2, panelR: c.r });
    } else out.push({ type: 'break', corner: i, kind: c.exists ? 'hard' : 'open', between: [e.edge, edges[(i + 1) % 4].edge] });
  }
  return out;
}

// The walls as strips: runs of the path between breaks. [{ segs, start: break | null, end: break | null }]
export function frameRuns(path) {
  const n = path.length;
  const firstBreak = path.findIndex((g) => g.type === 'break');
  if (firstBreak < 0) return [{ segs: path.slice(), start: null, end: null, loop: true }];
  const runs = [];
  let cur = { segs: [], start: path[firstBreak], end: null };
  for (let k = 1; k <= n; k++) {
    const g = path[(firstBreak + k) % n];
    if (g.type === 'break') {
      if (cur && cur.segs.length) { cur.end = g; runs.push(cur); }
      cur = { segs: [], start: g, end: null };
    } else cur.segs.push(g);
  }
  return runs;
}

// Finger profile for a strip end: points along v from 0 to D. side 'end' (material at u < uE) or 'start'
// (material at u > uE); own = which segments stick out (even or odd); comp = kerf/2 - fit/2 outward.
export function fingerProfile(uE, D, t, { side = 'end', own = 'even', comp = 0, fingers } = {}) {
  const n = fingers || Math.max(3, 2 * Math.round((D / ENCLOSURE_SIZES.finger - 1) / 2) + 1);
  const fw = D / n, dir = side === 'end' ? -1 : 1;           // recess direction (into the material)
  const pts = [];
  for (let i = 0; i < n; i++) {
    const mine = (i % 2 === 0) === (own === 'even');
    const u = mine ? uE : uE + dir * t;
    pts.push([u, i * fw], [u, (i + 1) * fw]);
  }
  const nominal = cleanPoly(pts);
  // offsetPolyline shifts to -u for travel +v: outward is +u at an end, -u at a start
  const drawn = comp ? offsetPolyline(nominal, side === 'end' ? -comp : comp) : nominal.map((p) => [...p]);
  return { nominal, drawn, fingers: n, width: fw };
}

// The side walls' slanted lower end when the panel leans back: u (along the wall, up from the panel's lower edge)
// where the wall meets the flat surface, for a point v across the wall.
export const slantU = (v, setback, tilt) => (v - setback) * Math.tan(rad(tilt));

// All the enclosure's parts, flat. ctx = { thickness, kerf, fit, slots: [{ x, w, depthBehind }], ribXs: [x], seamsX }
// Returns { parts, warnings, path, runs, tabs, ribs: [x], frontView }.
export function enclosureParts(layout, ctx = {}) {
  const enc = layout.enclosure;
  const warnings = [];
  if (!enc?.enabled) return { parts: [], warnings, path: [], runs: [], tabs: [], ribs: [] };
  const t = ctx.thickness || 3.175, kerf = ctx.kerf || 0, fit = ctx.fit || 0;
  const W = layout.panel.width, H = layout.panel.height, D = enc.depth, sb = enc.setback || 0, tilt = enc.tilt || 0;
  const tan = Math.tan(rad(tilt)), cos = Math.cos(rad(tilt));
  const comp = kerf / 2 - fit / 2;
  const ts = tabSlot(ENCLOSURE_SIZES.tab, t, kerf, fit);
  const walls = wallsOf(enc);
  const base = enc.bottom === 'base';
  const tabs = panelTabs(layout, { thickness: t, kerf, fit, slots: ctx.slots || [], seamsX: ctx.seamsX || [], seamsY: ctx.seamsY || [] });
  if (enc.bottom === 'lip' && (ctx.slots || []).length) warnings.push('A bottom lip would close the slide-in slots: choose "base" or "none" for the bottom.');
  if (enc.bottom === 'lip' && tilt > 0) warnings.push('With the panel tilted, the bottom lip would dig into the table: choose "base" or "none" for the bottom.');
  const path = framePath(layout, t);
  const runs = frameRuns(path);
  const parts = [];
  const slotV = sb + t / 2;                               // panel tabs enter the walls here (across the wall)
  const braceV = D - ENCLOSURE_SIZES.edge - t / 2;        // the back brace sits just inside the walls' back edge
  const braceY0 = 10, braceH = Math.max(20, Math.min(enc.braceH || 60, H - 30));
  let n = 1;
  const ribXs = (enc.back === 'ribs' ? (ctx.ribXs || []) : []).filter((x) => x > 30 && x < W - 30);
  const baseSlots = [];                                    // plan view (x, z) for the base
  const rotRect = (cx, cy, w, h) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  for (const run of runs) {
    if (enc.curve === 'ribs') {
      // stacked rings at round corners; straight strips butt against them
      const pieces = [];
      let cur = [];
      for (const g of run.segs) { if (g.type === 'arc') { if (cur.length) pieces.push({ segs: cur }); pieces.push({ ring: g }); cur = []; } else cur.push(g); }
      if (cur.length) pieces.push({ segs: cur });
      pieces.forEach((pc, i) => {
        if (pc.ring) {
          const g = pc.ring, ri = g.panelR, ro = g.panelR + t + ENCLOSURE_SIZES.ribWidth, layers = Math.max(1, Math.ceil(D / t));
          const outline = cleanPoly([...arcPts(0, 0, ro, 0, Math.PI / 2, 2), ...arcPts(0, 0, ri, Math.PI / 2, 0, 2)]);
          parts.push({ id: `E${n++}`, kind: 'frame-ring', name: `Corner ring stack, ${CORNER_NAMES[g.corner]} (glue ${layers} layers)`, qty: layers, outline, holes: [], cutLines: [], labels: [], corner: g.corner });
          return;
        }
        parts.push(stripPart(`E${n++}`, pc.segs, i === 0 ? run.start : { kind: 'ring' }, i === pieces.length - 1 ? run.end : { kind: 'ring' }));
      });
      continue;
    }
    parts.push(stripPart(`E${n++}`, run.segs, run.start, run.end));
  }

  // one wall strip: outline, slits on its bends, slots for the panel's tabs, brace and ribs, ends by type
  function stripPart(id, segs, start, end) {
    // u along the strip: the run's segments, plus a corner square (t) at hard corners
    const startHard = start?.kind === 'hard', endHard = end?.kind === 'hard';
    let u = startHard ? t : 0;
    const marks = [];                                        // where each segment starts on the strip
    for (const g of segs) { marks.push({ g, u0: u, u1: u + g.len }); u += g.len; }
    const bodyEnd = u, L = u + (endHard ? t : 0);
    const holes = [], cutLines = [], bends = [];
    for (const m of marks) {
      if (m.g.type === 'arc') {
        const kp = kerfPattern(m.g.len, D, { thickness: t, radius: m.g.r });
        for (const [a, b] of kp.lines) cutLines.push([[m.u0 + a[0], a[1]], [m.u0 + b[0], b[1]]]);
        bends.push({ radius: m.g.r, sweep: Math.PI / 2, arc: m.g.len, zone: [m.u0, m.u1], pitch: kp.pitch, rows: kp.rows, corner: m.g.corner });
        if (m.g.r < MIN_BEND_RATIO * t) warnings.push(`The ${CORNER_NAMES[m.g.corner]} corner bends at ${Math.round(m.g.r)} mm: under ${MIN_BEND_RATIO} x the thickness it may crack. Use a larger radius or stacked rings.`);
        continue;
      }
      // panel tabs on this edge -> slots; position along the edge -> u
      const along = (p) => (m.g.edge === 'left' || m.g.edge === 'right' ? p[1] : p[0]);
      const a0 = along(m.g.from), a1 = along(m.g.to), sgn = Math.sign(a1 - a0) || 1;
      const toU = (pos) => m.u0 + (pos - a0) * sgn;
      for (const tb of tabs.filter((q) => q.edge === m.g.edge)) {
        const uu = toU(tb.u);
        if (uu < m.u0 - 1e-6 || uu > m.u1 + 1e-6) continue;
        holes.push({ type: 'poly', pts: rotRect(uu, slotV, ts.slotW, ts.slotH), label: 'panel tab slot' });
      }
      if (enc.back === 'brace' && (m.g.edge === 'left' || m.g.edge === 'right')) {
        for (const y of [braceY0 + braceH * 0.25, braceY0 + braceH * 0.75]) holes.push({ type: 'poly', pts: rotRect(toU(y), braceV, ts.slotW, ts.slotH), label: 'brace tab slot' });
      }
      if (m.g.edge === 'top') {
        for (const x of ribXs) for (const v of ribTabVs()) holes.push({ type: 'poly', pts: rotRect(toU(x), v, ts.slotH, ts.slotW), label: 'rib tab slot' });
      }
    }
    // the outline: front edge (v = 0) start -> end, end profile, back edge, start profile
    const side = segs[0]?.edge === 'left' ? 'left' : segs.at(-1)?.edge === 'right' ? 'right' : null;
    const endProfile = (which) => {
      const b = which === 'start' ? start : end;
      const uE = which === 'start' ? 0 : L;
      if (b?.kind === 'hard') {
        // the run arriving at a corner owns the even fingers, the one leaving owns the odd
        return fingerProfile(uE, D, t, { side: which, own: which === 'end' ? 'even' : 'odd', comp }).drawn;
      }
      // a lower end (no bottom wall): slanted when tilted, with tabs into the base
      const lower = b?.kind === 'open' && b.between?.includes('bottom') && ((which === 'start' && segs[0].edge === 'left') || (which === 'end' && segs.at(-1).edge === 'right'));
      if (lower) {
        const s = which === 'start' ? 1 : -1;
        const uAt = (v) => uE + s * slantU(v, sb, tilt);
        const pts = [[uAt(0), 0]];
        if (base) {
          for (const vc of wallBaseTabVs()) {
            const a = vc - ts.tabW / 2, c = vc + ts.tabW / 2;
            // down into the base, square to the table: in wall coordinates down = (-cos, +sin) for u upward
            const dn = [-s * cos * ts.tabH, Math.sin(rad(tilt)) * ts.tabH];
            pts.push([uAt(a), a], [uAt(a) + dn[0], a + dn[1]], [uAt(c) + dn[0], c + dn[1]], [uAt(c), c]);
            const z = (vc - sb) / cos;                    // where it lands on the base, behind the panel's lower edge
            baseSlots.push({ x: side === 'left' ? -t / 2 : W + t / 2, z, w: ts.slotH, h: ts.slotW / cos, label: 'wall tab slot' });
          }
        }
        pts.push([uAt(D), D]);
        return pts;
      }
      return [[uE, 0], [uE, D]];
    };
    let ps = endProfile('start'), pe = endProfile('end');
    // shift so the strip starts at u >= 0 (slanted ends reach below the panel's lower edge)
    const minU = Math.min(0, ...ps.map((p) => p[0]));
    const sh = (pts) => pts.map(([x, y]) => [x - minU, y]);
    ps = sh(ps); pe = sh(pe);
    // end profile (v 0 -> D), back edge, start profile reversed (v D -> 0); the closing edge is the front edge
    const outline = cleanPoly([...pe, ...ps.slice().reverse()]);
    const off = -minU;
    const move = (pts) => pts.map(([x, y]) => [x + off, y]);
    const edgesOn = [...new Set(segs.filter((g) => g.type === 'line').map((g) => g.edge))];
    const name = bends.length ? `Frame strip (kerf-bent, ${edgesOn.join(' + ')})` : `Frame wall, ${edgesOn.join(' + ')}`;
    return {
      id, kind: 'frame-strip', name, qty: 1, outline: cleanPoly(outline),
      holes: holes.map((h) => ({ ...h, pts: move(h.pts) })), cutLines: cutLines.map(move), labels: [],
      bends: bends.map((b) => ({ ...b, zone: [b.zone[0] + off, b.zone[1] + off] })), length: Math.max(...outline.map((p) => p[0])), height: D,
      edges: edgesOn, startKind: start?.kind || 'loop', endKind: end?.kind || 'loop', bodyEnd: bodyEnd + off,
    };
  }
  function wallBaseTabVs() { return [sb + Math.max(t + 8, D * 0.3), D * 0.78].filter((v) => v + ts.tabW / 2 < D - 4 && v - ts.tabW / 2 > 4); }
  function ribTabVs() { const a = sb + t + 12, b = D - ENCLOSURE_SIZES.edge - 12; return b - a > 30 ? [a + 8, b - 8] : [(a + b) / 2]; }

  // ---- the base: flat under everything; plan view x across, z back from the panel's lower front edge
  if (base) {
    const E = ENCLOSURE_SIZES.edge;
    const zF = -(sb / cos) - E, zB = Math.max(enc.baseDepth || 0, (D - sb) / cos + D * tan * 0 + E + 10);
    const x0 = -t - E, x1 = W + t + E;
    const holes = [];
    for (const s of baseSlots) holes.push({ type: 'poly', pts: rotRect(s.x, s.z, s.w, s.h), label: s.label });
    // the panel's own lower tabs
    const slotZ = t / cos + t * tan;
    for (const tb of tabs.filter((q) => q.edge === 'bottom')) holes.push({ type: 'poly', pts: rotRect(tb.u, slotZ / 2, ts.slotW, slotZ - kerf + fit), label: 'panel tab slot' });
    for (const x of ribXs) for (const v of [sb + t + 20, D - E - 20]) if (v > sb + t + 10) holes.push({ type: 'poly', pts: rotRect(x, (v - sb) / cos, ts.slotH, ts.slotW / cos), label: 'rib tab slot' });
    // notches at the front for slide-in devices, so they stand on the table
    const front = [[x0, zF]];
    const notches = (ctx.slots || []).map((s) => ({ a: s.x - 2, b: s.x + s.w + 2, depth: Math.min(zB - 25, (s.depthBehind || 80) + 10) })).sort((p, q) => p.a - q.a);
    for (const nt of notches) {
      if (nt.depth >= zB - 25) warnings.push(`A slide-in device reaches ${Math.round((nt.depth))} mm behind the panel: make the base deeper than ${Math.round(nt.depth + 40)} mm.`);
      front.push([nt.a, zF], [nt.a, nt.depth], [nt.b, nt.depth], [nt.b, zF]);
    }
    front.push([x1, zF]);
    const outline = cleanPoly([...front, [x1, zB], [x0, zB]]);
    const kept = holes.filter((h) => !notches.some((nt) => h.pts.some(([x, z]) => x > nt.a - 3 && x < nt.b + 3 && z < nt.depth + 3)));
    parts.push({ id: 'EB', kind: 'frame-base', name: 'Base', qty: 1, outline, holes: kept, cutLines: [], labels: [], planView: true, zFront: zF });
  }

  // ---- back brace: a bar between the side walls near the top, at the back
  if (enc.back === 'brace') {
    const len = W, hgt = braceH;
    const top = [[0, 0], [len, 0]];
    // tabs at both ends through the side walls
    const end = (x, s) => [hgt * 0.25, hgt * 0.75].flatMap((y) => [[x, y - ts.tabW / 2], [x + s * ts.tabH, y - ts.tabW / 2], [x + s * ts.tabH, y + ts.tabW / 2], [x, y + ts.tabW / 2]]);
    const outline = cleanPoly([...top, ...end(len, 1), [len, hgt], [0, hgt], ...end(0, -1).reverse()]);
    parts.push({ id: 'EX', kind: 'frame-brace', name: 'Back brace', qty: 1, outline, holes: [], cutLines: [], labels: [], length: len, height: hgt });
  }

  // ---- ribs: square to the panel, glued to its back, tabs into the top lip and the base
  ribXs.forEach((x, i) => {
    const v0 = sb + t, v1 = D - ENCLOSURE_SIZES.edge;
    const bot = (v) => slantU(v, sb, tilt);
    const pts = [[bot(v0), v0]];
    if (base) for (const v of [v0 + 20, v1 - 20]) if (v > v0 + 10 && v < v1 - 10) {
      const a = v - ts.tabW / 2 / cos, c = v + ts.tabW / 2 / cos;
      pts.push([bot(a), a], [bot(a) - ts.tabH, a], [bot(c) - ts.tabH, c], [bot(c), c]);
    }
    pts.push([bot(v1), v1], [H, v1]);
    if (walls.top) for (const v of ribTabVs().slice().reverse()) pts.push([H, v + ts.tabW / 2], [H + ts.tabH, v + ts.tabW / 2], [H + ts.tabH, v - ts.tabW / 2], [H, v - ts.tabW / 2]);
    pts.push([H, v0]);
    // lay it flat: u (up the panel) -> x, v -> y; then shift to start at 0
    const minX = Math.min(...pts.map((p) => p[0]));
    parts.push({ id: `ER${i + 1}`, kind: 'frame-rib', name: `Rib at ${Math.round(x)} mm`, qty: 1, outline: cleanPoly(pts.map(([u, v]) => [u - minX, v - v0])), holes: [], cutLines: [], labels: [], x });
  });

  return { parts, warnings, path, runs, tabs, ribs: ribXs };
}

// Frame wall strips' total length along the panel's outline (middle line), for the parts list.
export const frameLength = (path) => path.filter((g) => g.type !== 'break').reduce((s, g) => s + g.len, 0);

// What the frame occupies seen from the front: its outer rectangle and the walls' band (for collisions).
export function frameBounds(layout, thickness = 3.175) {
  if (!layout.enclosure?.enabled) return null;
  const t = thickness, W = layout.panel.width, H = layout.panel.height, w = wallsOf(layout.enclosure);
  return {
    outer: { x: -t, y: w.top ? -t : 0, w: W + 2 * t, h: H + (w.top ? t : 0) + (w.bottom ? t : 0) },
    inner: { x: 0, y: 0, w: W, h: H },
    depth: layout.enclosure.depth - (layout.enclosure.setback || 0),
  };
}
