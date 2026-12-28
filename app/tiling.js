// tiling.js - splitting a panel bigger than the laser's bed into tiles, choosing seams that keep clear of every
// cutout, and drawing each tile's outline with its joints. Pure, unit tested.
//
// Seams are full-length straight lines: seamsX = vertical seams (x positions), seamsY = horizontal ones (y). Tiles
// are the cells between them, named by column letter and row number: A1 is the top-left tile, B1 to its right,
// A2 under it.

import { usable, fitOnBed } from './machine.js';
import { jointDepth, seamEdges, featureSpots, toPanel, SIZES } from './joints.js';
import { lineGap, rectOf, cleanPoly, arcPts, polyBounds } from './geom.js';
import { cornerRadii } from './enclosure.js';

export const colName = (i) => (i < 26 ? String.fromCharCode(65 + i) : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
export const tileName = (col, row) => `${colName(col)}${row + 1}`;
const MIN_TILE = 40;

// How far a joint reaches past the seam into the next tile (tabs), for sizing tiles on the bed.
const reach = (joint) => jointDepth(joint) + 1;

export function tileCells(layout, seamsX, seamsY) {
  const xs = [0, ...[...seamsX].sort((a, b) => a - b), layout.panel.width];
  const ys = [0, ...[...seamsY].sort((a, b) => a - b), layout.panel.height];
  const tiles = [];
  for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) {
    tiles.push({ id: tileName(c, r), col: c, row: r, x0: xs[c], x1: xs[c + 1], y0: ys[r], y1: ys[r + 1], cols: xs.length - 1, rows: ys.length - 1 });
  }
  return tiles;
}

// The bed size a tile needs: its cell plus the tabs that stick out on its interior sides.
export function tileNeed(t, joint) {
  const p = reach(joint);
  const w = t.x1 - t.x0 + (t.col > 0 ? p : 0) + (t.col < t.cols - 1 ? p : 0);
  const h = t.y1 - t.y0 + (t.row > 0 ? p : 0) + (t.row < t.rows - 1 ? p : 0);
  return { w, h };
}

const seamClear = (axis, s, shapes, web) => shapes.every((sh) => lineGap(sh.shape || sh, axis, s) >= web - 1e-6);

// Pick seams automatically. avoid = shapes a seam should keep `web` from (physical items' faces); cuts = the holes
// themselves (the fallback when no faces-only seam exists). Returns { seamsX, seamsY, errors, tiles, seamLength }.
// Each tile may lie on the bed either way round (allowRotate, default true): a tile taller than the bed's depth
// can still fit turned a quarter, when its height is under the bed's width. Two families of layouts are tried:
// rows first (1..6 even rows, then as few columns as fit) and columns first (1..12 even columns, then as few rows).
// The winner has the fewest tiles, then the shortest total seam length (less to join), then fewer rows.
// outerReach = how far tabs stick out of the panel's outer edges (enclosure tabs), so edge tiles still fit.
export function autoSeams(layout, { machine, joint = 'backer', avoid = [], cuts = [], allowRotate = true, outerReach = layout.enclosure?.enabled ? machine.thickness + machine.kerf : 0 }) {
  const W = layout.panel.width, H = layout.panel.height, web = machine.web, p = reach(joint);
  const u0 = usable(machine), o = 2 * outerReach;
  const u = { w: u0.w - o, h: Number.isFinite(u0.h) ? u0.h - o : Infinity };
  const fits = (w, h) => (w <= u.w + 1e-6 && h <= u.h + 1e-6) || (allowRotate && h <= u.w + 1e-6 && w <= u.h + 1e-6);
  if (fits(W, H)) return { seamsX: [], seamsY: [], errors: [], tiles: 1, seamLength: 0 };
  if (!(u.w > 2 * p + MIN_TILE)) return { seamsX: [], seamsY: [], errors: ['The usable cut area is too small for any tile.'] };
  const clearAt = (axis, s) => seamClear(axis, s, avoid, web) || seamClear(axis, s, cuts, web);
  const strict = (axis, s) => seamClear(axis, s, avoid, web);
  // the longest tile side allowed along one axis when the other side is `across` (either way round on the bed)
  const maxAlong = (across) => Math.max(across <= u.h + 1e-6 ? u.w : 0, allowRotate && across <= u.w + 1e-6 ? u.h : 0);
  const evenSeams = (count, size, axis) => {
    const seams = [];
    for (let i = 1; i < count; i++) {
      const target = (size * i) / count, prev = seams.at(-1) ?? 0;
      let found = null;
      for (const ok of [strict, clearAt]) {
        for (let d = 0; d <= size / count / 2 && found === null; d += 0.5) {
          for (const sv of d ? [target - d, target + d] : [target]) {
            if (sv <= prev + MIN_TILE || sv >= size - MIN_TILE || !ok(axis, sv)) continue;
            found = Math.round(sv * 10) / 10; break;
          }
        }
        if (found !== null) break;
      }
      if (found === null) return null;
      seams.push(found);
    }
    return seams;
  };
  const greedy = (size, axis, maxLen) => {
    const seams = [];
    let x0 = 0;
    while (size - x0 + (x0 > 0 ? p : 0) > maxLen + 1e-6) {
      const reachTo = x0 + maxLen - (x0 > 0 ? p : 0) - p;
      let found = null;
      for (const ok of [strict, clearAt]) {
        for (let sv = Math.floor(reachTo * 2) / 2; sv > x0 + MIN_TILE && found === null; sv -= 0.5) if (ok(axis, sv)) found = sv;
        if (found !== null) break;
      }
      if (found === null) return { seams, error: `No clear place for a seam ${axis === 'x' ? 'across the width' : 'down the height'} between ${Math.round(x0)} and ${Math.round(reachTo)} mm: move a device, turn on passthrough, or pick another machine.` };
      seams.push(found); x0 = found;
    }
    return { seams };
  };
  const spans = (seams, size) => { const b = [0, ...seams, size]; return b.slice(1).map((v, i) => v - b[i] + (i > 0 ? p : 0) + (i < b.length - 2 ? p : 0)); };
  const cands = [];
  let firstError = null;
  // rows first: m even rows, then columns as wide as the bed allows for that row height
  for (let m = 1; m <= 6; m++) {
    const seamsY = m > 1 ? evenSeams(m, H, 'y') : [];
    if (!seamsY) continue;
    const maxW = maxAlong(Math.max(...spans(seamsY, H)));
    if (!(maxW > MIN_TILE)) continue;
    const g = greedy(W, 'x', maxW);
    if (g.error) { firstError ||= g.error; continue; }
    const n = g.seams.length + 1;
    const even = n > 1 ? evenSeams(n, W, 'x') : [];
    const seamsX = even && spans(even, W).every((w) => w <= maxW + 1e-6) ? even : g.seams;
    cands.push({ seamsX, seamsY });
  }
  // columns first: n even columns, then rows as tall as the bed allows for that column width
  for (let n = 1; n <= 12; n++) {
    const seamsX = n > 1 ? evenSeams(n, W, 'x') : [];
    if (!seamsX) continue;
    const maxH = maxAlong(Math.max(...spans(seamsX, W)));
    if (!(maxH > MIN_TILE)) continue;
    const g = greedy(H, 'y', maxH);
    if (g.error) { firstError ||= g.error; continue; }
    const m = g.seams.length + 1;
    const even = m > 1 ? evenSeams(m, H, 'y') : [];
    const seamsY = even && spans(even, H).every((h) => h <= maxH + 1e-6) ? even : g.seams;
    cands.push({ seamsX, seamsY });
  }
  const score = (c) => {
    const cells = tileCells(layout, c.seamsX, c.seamsY);
    const ok = cells.every((t) => { const need = tileNeed(t, joint); return fits(need.w, need.h); });
    return { ...c, ok, tiles: cells.length, seamLength: c.seamsX.length * H + c.seamsY.length * W };
  };
  const scored = cands.map(score).filter((c) => c.ok).sort((a, b) => a.tiles - b.tiles || a.seamLength - b.seamLength || a.seamsY.length - b.seamsY.length);
  if (!scored.length) return { seamsX: [], seamsY: [], errors: [firstError || 'No tile layout fits this bed.'] };
  const best = scored[0];
  return { seamsX: best.seamsX, seamsY: best.seamsY, errors: [], tiles: best.tiles, seamLength: best.seamLength };
}

// How each tile lies on the bed: 'as-is' (the panel's up = away from you on the bed, the feed direction) or
// 'turned' (a quarter turn), or null when it doesn't fit. Prefers as-is; `locked` forbids turning.
export function tileOrientation(need, machine, { locked = false } = {}) {
  const f = fitOnBed(machine, need.w, need.h);
  if (locked) return f === 'as-is' ? 'as-is' : null;
  return f;
}

// Tiles that don't fit the bed. [{ id, need: { w, h } }]
export function oversizeTiles(layout, seamsX, seamsY, machine, joint) {
  return tileCells(layout, seamsX, seamsY).map((t) => ({ id: t.id, need: tileNeed(t, joint) })).filter((t) => !fitOnBed(machine, t.need.w, t.need.h));
}

// Stretches of a seam segment where tabs / keys can go. A tab reaches `far` into the side it points to (dir: +1 =
// B's side, beyond s; -1 = A's side) and needs only `near` (the web) on the other side.
function allowedStretches(axis, s, a, b, cuts, far, near, dir = 1) {
  let blocked = [];
  for (const c of cuts) {
    const r = rectOf(c.shape);
    const g = lineGap(c.shape, axis, s);
    const mid = axis === 'x' ? r.x + r.w / 2 : r.y + r.h / 2;
    const need = (mid > s ? 1 : -1) === dir ? far : near;
    if (g >= need) continue;
    const lo = axis === 'x' ? r.y : r.x, hi = axis === 'x' ? r.y + r.h : r.x + r.w;
    blocked.push([lo - a - SIZES.dovetail.head, hi - a + SIZES.dovetail.head]);
  }
  blocked = blocked.sort((p, q) => p[0] - q[0]);
  const out = [];
  let cur = 0;
  for (const [lo, hi] of blocked) { if (lo > cur) out.push([cur, Math.min(lo, b - a)]); cur = Math.max(cur, hi); }
  if (cur < b - a) out.push([cur, b - a]);
  // keep away from the tile corners too (the panel edge, or the crossing seam)
  return out.map(([p, q]) => [p === 0 ? far : p, q === b - a ? q - far : q]).filter(([p, q]) => q - p > 1);
}

// Tab spots along one seam: first pointing into B, then (where B's side is too crowded) pointing into A.
function jointSpots(joint, axis, s, a, b, cuts, depth, web) {
  if (joint === 'backer') return [];
  const room = Math.max(SIZES.dovetail.head, SIZES.bowtie.end) / 2 + 2;
  if (joint === 'bowtie') return featureSpots(allowedStretches(axis, s, a, b, cuts, depth + web, depth + web), room);
  const plus = featureSpots(allowedStretches(axis, s, a, b, cuts, depth + web, web, 1), room).map((u) => ({ u, dir: 1 }));
  const clear = SIZES.dovetail.head + 2 * web;
  const minus = featureSpots(allowedStretches(axis, s, a, b, cuts, depth + web, web, -1), room)
    .filter((u) => plus.every((p) => Math.abs(p.u - u) >= clear)).map((u) => ({ u, dir: -1 }));
  return [...plus, ...minus].sort((p, q) => p.u - q.u);
}

// Every seam segment (one per pair of neighboring tiles) with its joint geometry, in panel coordinates.
//   [{ id, axis, s, a, b, A: tileId, B: tileId, edgeA: [[x, y]], edgeB: [[x, y]], keys: [poly], strips: [rect] }]
export function seamSegments(layout, seamsX, seamsY, { joint = 'backer', cuts = [], kerf = 0, fit = 0, web = 6 } = {}) {
  const tiles = tileCells(layout, seamsX, seamsY);
  const at = (c, r) => tiles.find((t) => t.col === c && t.row === r);
  const out = [];
  const depth = joint === 'bowtie' ? SIZES.bowtie.half : jointDepth(joint);
  for (const t of tiles) {
    for (const [axis, nb] of [['x', at(t.col + 1, t.row)], ['y', at(t.col, t.row + 1)]]) {
      if (!nb) continue;
      const s = axis === 'x' ? t.x1 : t.y1, a = axis === 'x' ? t.y0 : t.x0, b = axis === 'x' ? t.y1 : t.x1;
      const len = b - a;
      const spots = jointSpots(joint, axis, s, a, b, cuts, depth, web);
      const e = seamEdges(joint, len, { spots, kerf, fit });
      const P = toPanel(axis, s, a);
      out.push({
        id: `${t.id}|${nb.id}`, axis, s, a, b, A: t.id, B: nb.id, spots,
        edgeA: e.A.map(P), edgeB: e.B.map(P), keys: e.keys.map((k) => k.map(P)),
        strips: e.strips.map(({ u0, u1, width }) => {
          const [x0, y0] = P([u0, -width / 2]), [x1, y1] = P([u1, width / 2]);
          return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), axis };
        }),
      });
    }
  }
  return out;
}

// Round a polygon's vertex at a panel corner.
function roundCorner(pts, cx, cy, r, quadrant) {
  const i = pts.findIndex(([x, y]) => Math.abs(x - cx) < 1e-6 && Math.abs(y - cy) < 1e-6);
  if (i < 0 || !(r > 0)) return pts;
  const P = Math.PI;
  const arcs = {
    tl: arcPts(cx + r, cy + r, r, P, 1.5 * P), tr: arcPts(cx - r, cy + r, r, 1.5 * P, 2 * P),
    br: arcPts(cx - r, cy - r, r, 0, 0.5 * P), bl: arcPts(cx + r, cy - r, r, 0.5 * P, P),
  };
  return [...pts.slice(0, i), ...arcs[quadrant], ...pts.slice(i + 1)];
}

// The closed outline of one tile, clockwise (y down), with joints on its seam sides, the panel's rounded corners,
// slide-in slots (open notches) along the panel's lower edge, and enclosure tabs on its outer edges.
//   edgeTabs: [{ edge: 'top' | 'right' | 'bottom' | 'left', u, w, h }] (panelTabs in enclosure.js)
export function tileOutline(layout, tile, segments, slots = [], edgeTabs = []) {
  const W = layout.panel.width, H = layout.panel.height;
  const seg = (axis, A, B) => segments.find((g) => g.axis === axis && g.A === A && g.B === B);
  const left = tiles(tile, -1, 0), right = tiles(tile, 1, 0), up = tiles(tile, 0, -1), down = tiles(tile, 0, 1);
  const tabsOn = (edge, lo, hi) => edgeTabs.filter((q) => q.edge === edge && q.u - q.w / 2 > lo + 1e-6 && q.u + q.w / 2 < hi - 1e-6);
  const pts = [];
  // top: left -> right
  if (up) pts.push(...seg('y', up, tile.id).edgeB);
  else {
    pts.push([tile.x0, tile.y0]);
    for (const q of tabsOn('top', tile.x0, tile.x1).sort((a, b) => a.u - b.u)) pts.push([q.u - q.w / 2, 0], [q.u - q.w / 2, -q.h], [q.u + q.w / 2, -q.h], [q.u + q.w / 2, 0]);
    pts.push([tile.x1, tile.y0]);
  }
  // right: top -> bottom
  if (right) pts.push(...seg('x', tile.id, right).edgeA);
  else {
    pts.push([tile.x1, tile.y0]);
    for (const q of tabsOn('right', tile.y0, tile.y1).sort((a, b) => a.u - b.u)) pts.push([W, q.u - q.w / 2], [W + q.h, q.u - q.w / 2], [W + q.h, q.u + q.w / 2], [W, q.u + q.w / 2]);
    pts.push([tile.x1, tile.y1]);
  }
  // bottom: right -> left
  if (down) pts.push(...[...seg('y', tile.id, down).edgeA].reverse());
  else {
    pts.push([tile.x1, tile.y1]);
    if (tile.y1 >= H - 1e-6) {
      const feats = [
        ...slots.map((s) => ({ x: Math.min(s.x + s.w, tile.x1), slot: s })).filter((f) => Math.min(f.slot.x + f.slot.w, tile.x1) - Math.max(f.slot.x, tile.x0) > 1e-6),
        ...tabsOn('bottom', tile.x0, tile.x1).map((q) => ({ x: q.u + q.w / 2, tab: q })),
      ].sort((a, b) => b.x - a.x);
      for (const f of feats) {
        if (f.slot) { const sx0 = Math.max(f.slot.x, tile.x0), sx1 = Math.min(f.slot.x + f.slot.w, tile.x1); pts.push([sx1, H], [sx1, H - f.slot.depth], [sx0, H - f.slot.depth], [sx0, H]); }
        else { const q = f.tab; pts.push([q.u + q.w / 2, H], [q.u + q.w / 2, H + q.h], [q.u - q.w / 2, H + q.h], [q.u - q.w / 2, H]); }
      }
    }
    pts.push([tile.x0, tile.y1]);
  }
  // left: bottom -> top
  if (left) pts.push(...[...seg('x', left, tile.id).edgeB].reverse());
  else {
    pts.push([tile.x0, tile.y1]);
    for (const q of tabsOn('left', tile.y0, tile.y1).sort((a, b) => b.u - a.u)) pts.push([0, q.u + q.w / 2], [-q.h, q.u + q.w / 2], [-q.h, q.u - q.w / 2], [0, q.u - q.w / 2]);
    pts.push([tile.x0, tile.y0]);
  }
  let poly = cleanPoly(pts);
  const [rtl, rtr, rbr, rbl] = cornerRadii(layout);
  poly = roundCorner(poly, 0, 0, rtl, 'tl'); poly = roundCorner(poly, W, 0, rtr, 'tr');
  poly = roundCorner(poly, W, H, rbr, 'br'); poly = roundCorner(poly, 0, H, rbl, 'bl');
  return poly;
}
function tiles(t, dc, dr) {
  const c = t.col + dc, r = t.row + dr;
  if (c < 0 || r < 0 || c >= t.cols || r >= t.rows) return null;
  return tileName(c, r);
}

export const outlineSize = (poly) => { const b = polyBounds(poly); return { w: b.w, h: b.h, b }; };
