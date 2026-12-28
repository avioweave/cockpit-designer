// wall.js - the glareshield: a hood over the top of the panel. Seen from above it is a flat TOP PLATE that sticks
// out from the panel's face; its front edge follows an outline you shape with control points (hard corners or
// smooth curves). A FASCIA wall of the chosen height hangs under that edge; SIDE pieces close the ends. An optional
// LED channel under the plate shines down onto the panel. Pure geometry, unit tested.
//
// Top-view coordinates: x along the panel (0 = its left edge), z out from the panel's face toward you.
//   wall = { enabled, height, depth, points: [{ x, z, smooth, r }], curve: 'kerf' | 'ribs', corner: 'finger' | 'tabs',
//            led: { enabled, width, ledge, holeX, holeD } }
//
// Curved stretches are cut as kerf-bent strips (living hinges): rows of staggered slits let flat sheet bend. The
// slit zone must be as long as the curve measured along the sheet's middle (its neutral axis): L = angle x radius,
// with the path itself taken as the sheet's middle. Or, as stacked ribs: arc-shaped rings glued in a stack.

import { arcPts, cleanPoly } from './geom.js';
import { offsetPolyline } from './joints.js';

export const WALL_SIZES = { tab: 15, tabStep: 90, tabEnd: 20, bridge: 3, edge: 4, ribWidth: 12, splice: 40 };
export const MIN_BEND_RATIO = 6;     // a radius under 6 x thickness risks cracking plywood (see README sources)

export function defaultWall(W, depth = 110) {
  return {
    enabled: false, height: 50, depth,
    points: [
      { x: 0, z: Math.round(depth * 0.3), smooth: false, r: 0 },
      { x: Math.round(W * 0.12), z: depth, smooth: true, r: 90 },
      { x: Math.round(W * 0.88), z: depth, smooth: true, r: 90 },
      { x: Math.round(W), z: Math.round(depth * 0.3), smooth: false, r: 0 },
    ],
    curve: 'kerf', corner: 'tabs',
    led: { enabled: true, width: 10, ledge: 14, holeX: 30, holeD: 8 },
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };

// The outline as segments: [{ type: 'line', a, b, len } | { type: 'arc', c, r, a0, a1, len, sweep }], with each
// smooth point replaced by a round of radius r (smaller if its neighbors are too close). Ends are always corners.
export function buildPath(points) {
  const P = points.map((p) => [p.x, p.z]);
  const n = P.length;
  if (n < 2) return [];
  // tangent points for each interior smooth vertex
  const round = P.map(() => null);
  for (let i = 1; i < n - 1; i++) {
    if (!points[i].smooth || !(points[i].r > 0)) continue;
    const B = P[i], u1 = norm(sub(P[i - 1], B)), u2 = norm(sub(P[i + 1], B));
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
    const theta = Math.acos(cos);                         // inside angle at the corner
    if (theta > Math.PI - 1e-6 || theta < 1e-6) continue;  // straight through or folded back: no round
    const maxT = 0.5 * Math.min(len(sub(P[i - 1], B)), len(sub(P[i + 1], B)));
    let t = points[i].r / Math.tan(theta / 2);
    t = Math.min(t, maxT);
    const r = t * Math.tan(theta / 2);
    const T1 = [B[0] + u1[0] * t, B[1] + u1[1] * t], T2 = [B[0] + u2[0] * t, B[1] + u2[1] * t];
    const bis = norm([u1[0] + u2[0], u1[1] + u2[1]]);
    const d = r / Math.sin(theta / 2);
    const c = [B[0] + bis[0] * d, B[1] + bis[1] * d];
    let a0 = Math.atan2(T1[1] - c[1], T1[0] - c[0]), a1 = Math.atan2(T2[1] - c[1], T2[0] - c[0]);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    round[i] = { T1, T2, c, r, a0, a1: a0 + sweep, sweep };
  }
  const segs = [];
  let cur = P[0];
  for (let i = 1; i < n; i++) {
    const rd = round[i];
    const end = rd ? rd.T1 : P[i];
    if (len(sub(end, cur)) > 1e-9) segs.push({ type: 'line', a: cur, b: end, len: len(sub(end, cur)) });
    if (rd) { segs.push({ type: 'arc', c: rd.c, r: rd.r, a0: rd.a0, a1: rd.a1, sweep: Math.abs(rd.sweep), len: rd.r * Math.abs(rd.sweep), vertex: i }); cur = rd.T2; } else cur = P[i];
  }
  return segs;
}

export const pathLength = (segs) => segs.reduce((s, g) => s + g.len, 0);

export function flatten(segs, step = 2) {
  const pts = [];
  for (const g of segs) {
    const add = g.type === 'line' ? [g.a, g.b] : arcPts(g.c[0], g.c[1], g.r, g.a0, g.a1, step);
    for (const p of add) { const q = pts.at(-1); if (!q || len(sub(p, q)) > 1e-7) pts.push(p); }
  }
  return pts;
}

// A point and direction at distance u along the path.
export function pointAt(segs, u) {
  let acc = 0;
  for (const g of segs) {
    if (u <= acc + g.len + 1e-9) {
      const f = g.len ? (u - acc) / g.len : 0;
      if (g.type === 'line') return { p: [g.a[0] + (g.b[0] - g.a[0]) * f, g.a[1] + (g.b[1] - g.a[1]) * f], dir: norm(sub(g.b, g.a)) };
      const a = g.a0 + (g.a1 - g.a0) * f, s = Math.sign(g.a1 - g.a0) || 1;
      return { p: [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)], dir: [-Math.sin(a) * s, Math.cos(a) * s] };
    }
    acc += g.len;
  }
  const g = segs.at(-1);
  return g.type === 'line' ? { p: g.b, dir: norm(sub(g.b, g.a)) } : pointAt(segs, acc - 1e-9);
}

// The kerf-bending slit pattern for a zone `length` long on a strip `height` tall.
// Rows of slits across the strip every `pitch`; odd rows are split in the middle, even rows leave a bridge at each
// edge, so the slits stagger. Returns { pitch, rows, lines: [[[u, v], [u, v]], ...], length }.
export function kerfPattern(length, height, { thickness = 3, radius = 100 } = {}) {
  const { bridge, edge } = WALL_SIZES;
  // tighter bends need slits closer together: about radius / 30, between 1.5 mm and twice the thickness
  const pitch = Math.max(1.5, Math.min(2 * thickness, radius / 30));
  const rows = Math.max(2, Math.ceil(length / pitch) + 1);
  const step = length / (rows - 1);
  const lines = [];
  for (let i = 0; i < rows; i++) {
    const u = i * step;
    if (i % 2) {
      lines.push([[u, -1], [u, height / 2 - bridge / 2]], [[u, height / 2 + bridge / 2], [u, height + 1]]);   // open at both edges
    } else {
      lines.push([[u, edge], [u, height - edge]]);                                                                  // closed, one long slit
    }
  }
  return { pitch: step, rows, lines, length };
}

// Tab and slot sizes for a tab of nominal width w in material of thickness t, as drawn for cutting.
// Each part is drawn kerf/2 outward of its finished edge; `fit` is the gap you want after cutting.
export function tabSlotSizes(w, t, kerf = 0, fit = 0) {
  return { tab: { w: w + kerf - fit / 2, h: t + kerf / 2 }, slot: { w: w - kerf + fit / 2, h: t - kerf + fit / 2 } };
}

// Positions (along a strip of length L) for top-edge tabs.
export function tabSpots(L) {
  const { tabStep, tabEnd } = WALL_SIZES;
  if (L < 2 * tabEnd + WALL_SIZES.tab) return L > WALL_SIZES.tab + 4 ? [L / 2] : [];
  const n = Math.max(2, Math.round((L - 2 * tabEnd) / tabStep) + 1);
  return Array.from({ length: n }, (_, i) => tabEnd + ((L - 2 * tabEnd) * i) / (n - 1));
}

// Split the path into runs at hard corners (and, in ribs mode, around every curve).
export function fasciaRuns(segs, curve = 'kerf') {
  const runs = [];
  let cur = [];
  for (const g of segs) {
    if (g.type === 'arc' && curve === 'ribs') { if (cur.length) runs.push(cur); runs.push([g]); cur = []; continue; }
    if (g.type === 'line' && cur.length && cur.at(-1).type === 'line') { runs.push(cur); cur = []; }   // two lines meet at a hard corner
    cur.push(g);
  }
  if (cur.length) runs.push(cur);
  return runs;
}

// All the wall's parts, flat, ready to tile and cut. Coordinates are part-local (mm).
//   [{ id, kind, name, outline, holes, cutLines, labels, joinsTo, bend }]  plus warnings
export function wallParts(wall, panelW, { thickness = 3.175, kerf = 0, fit = 0 } = {}) {
  const warnings = [];
  const t = thickness;
  const parts = [];
  const segs = buildPath(wall.points);
  if (!segs.length) return { parts, warnings: ['The wall needs at least two outline points.'] };
  const H = wall.height;
  const ts = tabSlotSizes(WALL_SIZES.tab, t, kerf, fit);
  const slots = [];          // in top view, for the top plate: [{ p, dir }]
  let n = 1;
  const runs = fasciaRuns(segs, wall.curve);
  let uStart = 0;
  const rotate = (dir) => Math.atan2(dir[1], dir[0]);
  for (const run of runs) {
    const L = pathLength(run);
    if (run.length === 1 && run[0].type === 'arc' && wall.curve === 'ribs') {
      const g = run[0], layers = Math.max(1, Math.ceil(H / t));
      const ri = Math.max(1, g.r - WALL_SIZES.ribWidth / 2), ro = g.r + WALL_SIZES.ribWidth / 2;
      const outer = arcPts(0, 0, ro, 0, g.sweep, 2), inner = arcPts(0, 0, ri, g.sweep, 0, 2);
      parts.push({ id: `W${n++}`, kind: 'wall-rib', name: `Curved rib (stack ${layers})`, qty: layers, outline: cleanPoly([...outer, ...inner]), holes: [], cutLines: [], labels: [], bend: { radius: g.r, sweep: g.sweep, arc: L } });
      uStart += L;
      continue;
    }
    // a fascia strip: L long, H tall, with tabs along its top (v < 0) into slots in the top plate
    // no tabs inside a bending zone (the slits would cut them off)
    const zones = [];
    { let a = 0; for (const g of run) { if (g.type === 'arc') zones.push([a - WALL_SIZES.tab, a + g.len + WALL_SIZES.tab]); a += g.len; } }
    const spots = tabSpots(L).filter((u) => !zones.some(([a, b]) => u > a && u < b));
    const top = [[0, 0]];
    for (const u of spots) { const w = ts.tab.w; top.push([u - w / 2, 0], [u - w / 2, -ts.tab.h], [u + w / 2, -ts.tab.h], [u + w / 2, 0]); slots.push(pointAt(segs, uStart + u)); }
    top.push([L, 0]);
    const outline = cleanPoly([...top, [L, H], [0, H]]);
    const cutLines = [];
    let bend = null;
    const bends = [];
    let acc = 0;
    for (const g of run) {
      if (g.type === 'arc') {
        const kp = kerfPattern(g.len, H, { thickness: t, radius: g.r });
        for (const [a, b] of kp.lines) cutLines.push([[acc + a[0], a[1]], [acc + b[0], b[1]]]);
        bend = { radius: g.r, sweep: g.sweep, arc: g.len, zone: [acc, acc + g.len], pitch: kp.pitch, rows: kp.rows };
        bends.push(bend);
        if (g.r < MIN_BEND_RATIO * t) warnings.push(`A curve has a ${Math.round(g.r)} mm radius: under ${MIN_BEND_RATIO} x the material thickness it may crack. Use a larger radius, thinner material, or ribs.`);
      }
      acc += g.len;
    }
    parts.push({ id: `W${n++}`, kind: 'wall-fascia', name: bend ? 'Fascia strip (kerf-bent)' : 'Fascia panel', qty: 1, outline, holes: [], cutLines, labels: [], bend, bends, length: L, height: H });
    uStart += L;
  }
  if (runs.length > 1 && wall.corner === 'finger') warnings.push('Hard corners: the fascia pieces are cut with top tabs into the plate; finger joints at the corners are not generated for angled corners in this version (glue the corners).');
  // side pieces from the panel face to each end of the outline
  for (const [end, side] of [[wall.points[0], 1], [wall.points.at(-1), -1]]) {
    const L = Math.abs(end.z);
    const sx = end.x + side * (t / 2 + WALL_SIZES.edge);   // stands just inside the plate's end, its slot fully enclosed
    if (L < 5) continue;
    const spots = tabSpots(L);
    const top = [[0, 0]];
    for (const u of spots) { const w = ts.tab.w; top.push([u - w / 2, 0], [u - w / 2, -ts.tab.h], [u + w / 2, -ts.tab.h], [u + w / 2, 0]); slots.push({ p: [sx, (u / L) * end.z], dir: [0, 1] }); }
    top.push([L, 0]);
    parts.push({ id: `W${n++}`, kind: 'wall-side', name: 'Side piece', qty: 1, outline: cleanPoly([...top, [L, H], [0, H]]), holes: [], cutLines: [], labels: [], length: L, height: H });
  }
  // LED ledge: a low strip under the plate, parallel to the panel, hiding the light strip from your eyes
  const xs = wall.points.map((p) => p.x);
  const x0 = Math.min(...xs) + t, x1 = Math.max(...xs) - t;
  const holes = [];
  if (wall.led?.enabled) {
    const lz = wall.led.width + t / 2;
    const L = x1 - x0;
    const spots = tabSpots(L);
    const top = [[0, 0]];
    for (const u of spots) { const w = ts.tab.w; top.push([u - w / 2, 0], [u - w / 2, -ts.tab.h], [u + w / 2, -ts.tab.h], [u + w / 2, 0]); slots.push({ p: [x0 + u, lz], dir: [1, 0] }); }
    top.push([L, 0]);
    parts.push({ id: `W${n++}`, kind: 'wall-ledge', name: 'LED ledge', qty: 1, outline: cleanPoly([...top, [L, wall.led.ledge], [0, wall.led.ledge]]), holes: [], cutLines: [], labels: [], length: L, height: wall.led.ledge });
    holes.push({ type: 'circle', cx: wall.led.holeX, cy: wall.led.width / 2, r: wall.led.holeD / 2, label: 'LED wire pass-through' });
  }
  // the top plate: back edge along the panel face (z = 0), front edge = the outline grown by half a thickness
  // overhangs the fascia by an edge margin, so the fascia's tab slots are holes, not open notches
  const front = offsetPolyline(flatten(segs), t / 2 + WALL_SIZES.edge);   // left of travel (x grows) = +z
  const outline = cleanPoly([[wall.points[0].x, 0], ...front, [wall.points.at(-1).x, 0]]);
  for (const s of slots) {
    const a = rotate(s.dir), w = ts.slot.w, h = ts.slot.h;
    const c = Math.cos(a), si = Math.sin(a);
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v]) => [s.p[0] + u * c - v * si, s.p[1] + u * si + v * c]);
    holes.push({ type: 'poly', pts, label: 'tab slot' });
  }
  parts.unshift({ id: 'W0', kind: 'wall-plate', name: 'Top plate', qty: 1, outline, holes, cutLines: [], labels: [], topView: true });
  return { parts, warnings, segs };
}

// A small top view of the glareshield for the side pane: the panel face (bottom line), the top plate, the fascia
// along its front edge (kerf-bent stretches in orange), and the LED channel (yellow) behind the ledge. SVG text.
export function wallTopSVG(wall, panelW, { thickness = 3.175, width = 260 } = {}) {
  const segs = buildPath(wall.points);
  if (!segs.length) return '';
  const zMax = Math.max(...wall.points.map((p) => p.z), 10);
  const pad = 6, k = (width - 2 * pad) / Math.max(panelW, 1);
  const kz = Math.max(k, 64 / zMax);                    // depth drawn larger when the panel is long (see `stretch`)
  const h = zMax * kz + 2 * pad + 6;
  const X = (x) => pad + x * k, Y = (z) => h - pad - 4 - z * kz;
  const f = (v) => Math.round(v * 10) / 10;
  const line = flatten(segs, 2);
  const plate = [[wall.points[0].x, 0], ...line, [wall.points.at(-1).x, 0]].map(([x, z]) => `${f(X(x))},${f(Y(z))}`).join(' ');
  const stretch = Math.round((kz / k) * 10) / 10;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${f(h)}" width="${width}" height="${f(h)}" role="img" aria-label="Glareshield seen from above${stretch > 1 ? `, depth drawn ${stretch} times larger` : ''}" data-stretch="${stretch}">`];
  out.push(`<polygon points="${plate}" fill="#2c3238" stroke="#8a96a3" stroke-width="1"/>`);
  if (wall.led?.enabled) {
    const xs = wall.points.map((p) => p.x);
    out.push(`<rect x="${f(X(Math.min(...xs) + thickness))}" y="${f(Y(wall.led.width + thickness))}" width="${f((Math.max(...xs) - Math.min(...xs) - 2 * thickness) * k)}" height="${f(Math.max(1.5, wall.led.width * kz))}" fill="#ffd166"/>`);
  }
  for (const g of segs) {
    const pts = flatten([g], 2).map(([x, z]) => `${f(X(x))},${f(Y(z))}`).join(' ');
    out.push(`<polyline points="${pts}" fill="none" stroke="${g.type === 'arc' ? '#ff9f43' : '#d7dde3'}" stroke-width="${g.type === 'arc' ? 3 : 2}" stroke-linecap="round"/>`);
  }
  for (const p of wall.points) out.push(`<circle cx="${f(X(p.x))}" cy="${f(Y(p.z))}" r="2.5" fill="${p.smooth ? '#ff9f43' : '#d7dde3'}"/>`);
  out.push(`<line x1="${f(X(0))}" y1="${f(Y(0))}" x2="${f(X(panelW))}" y2="${f(Y(0))}" stroke="#4ea1ff" stroke-width="3"/>`);
  out.push('</svg>');
  return out.join('');
}

// Ready-made outlines for the pane's shape buttons.
export function wallShape(kind, W, depth) {
  const d = Math.round(depth), e = Math.round(depth * 0.3);
  if (kind === 'straight') return [{ x: 0, z: d, smooth: false, r: 0 }, { x: Math.round(W), z: d, smooth: false, r: 0 }];
  if (kind === 'angled') return [{ x: 0, z: e, smooth: false, r: 0 }, { x: Math.round(W * 0.12), z: d, smooth: false, r: 0 }, { x: Math.round(W * 0.88), z: d, smooth: false, r: 0 }, { x: Math.round(W), z: e, smooth: false, r: 0 }];
  if (kind === 'arch') return [{ x: 0, z: e, smooth: false, r: 0 }, { x: Math.round(W / 2), z: d, smooth: true, r: Math.round(W * 0.6) }, { x: Math.round(W), z: e, smooth: false, r: 0 }];
  return defaultWall(W, depth).points;                  // 'curved': rounded corners
}
