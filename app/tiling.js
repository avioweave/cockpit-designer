// tiling.js - splitting a panel bigger than the laser's bed into tiles, choosing seams that keep clear of every
// cutout, and drawing each tile's outline with its joints. Pure, unit tested.
//
// Seams are full-length straight lines: seamsX = vertical seams (x positions), seamsY = horizontal ones (y). Tiles
// are the cells between them, named by column letter and row number: A1 is the top-left tile, B1 to its right,
// A2 under it.

import { usable, fitOnBed } from './machine.js';
import { jointDepth, seamEdges, featureSpots, toPanel, SIZES } from './joints.js';
import { lineGap, rectOf, cleanPoly, arcPts, polyBounds } from './geom.js';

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
// themselves (the fallback when no faces-only seam exists). Returns { seamsX, seamsY, errors }.
// Tries 1..6 rows; for each, rows sit near even spacing on clear lines, then columns are placed greedily (each tile
// as wide as the bed allows, seam on the farthest clear line) and rebalanced to even widths when that stays clear.
// Fewest tiles wins; on a tie, fewer rows (a full-width panel splits mainly across its width).
export function autoSeams(layout, { machine, joint = 'backer', avoid = [], cuts = [] }) {
  const W = layout.panel.width, H = layout.panel.height, web = machine.web, p = reach(joint);
  if (fitOnBed(machine, W, H)) return { seamsX: [], seamsY: [], errors: [] };
  const u = usable(machine);
  if (!(u.w > 2 * p + MIN_TILE)) return { seamsX: [], seamsY: [], errors: ['The usable cut area is too small for any tile.'] };
  const clearAt = (axis, s) => seamClear(axis, s, avoid, web) || seamClear(axis, s, cuts, web);
  const strict = (axis, s) => seamClear(axis, s, avoid, web);
  // widest tile allowed for a row height h (either way round on the bed)
  const maxWFor = (h) => Math.max(h <= u.h + 1e-6 ? u.w : 0, h <= u.w + 1e-6 ? u.h : 0);
  const evenSeams = (count, size, axis, fits) => {
    const seams = [];
    for (let i = 1; i < count; i++) {
      const target = (size * i) / count, prev = seams.at(-1) ?? 0;
      let found = null;
      for (const ok of [strict, clearAt]) {
        for (let d = 0; d <= size / count / 2 && found === null; d += 0.5) {
          for (const s of d ? [target - d, target + d] : [target]) {
            if (s <= prev + MIN_TILE || s >= size - MIN_TILE || !ok(axis, s)) continue;
            found = Math.round(s * 10) / 10; break;
          }
        }
        if (found !== null) break;
      }
      if (found === null) return null;
      seams.push(found);
    }
    return fits(seams) ? seams : null;
  };
  const greedy = (size, axis, maxLen) => {
    const seams = [];
    let x0 = 0;
    while (size - x0 + (x0 > 0 ? p : 0) > maxLen + 1e-6) {
      const reachTo = x0 + maxLen - (x0 > 0 ? p : 0) - p;
      let found = null;
      for (const ok of [strict, clearAt]) {
        for (let s = Math.floor(reachTo * 2) / 2; s > x0 + MIN_TILE && found === null; s -= 0.5) if (ok(axis, s)) found = s;
        if (found !== null) break;
      }
      if (found === null) return { seams, error: `No clear place for a seam ${axis === 'x' ? 'across the width' : 'down the height'} between ${Math.round(x0)} and ${Math.round(reachTo)} mm: move a device, turn on passthrough, or pick another machine.` };
      seams.push(found); x0 = found;
    }
    return { seams };
  };
  const widths = (seams, size) => { const b = [0, ...seams, size]; return b.slice(1).map((v, i) => v - b[i] + (i > 0 ? p : 0) + (i < b.length - 2 ? p : 0)); };
  let best = null;
  for (let m = 1; m <= 6; m++) {
    let seamsY = [];
    if (m > 1) {
      seamsY = evenSeams(m, H, 'y', () => true);
      if (!seamsY) continue;
    }
    const rowH = Math.max(...widths(seamsY, H));
    const maxW = maxWFor(rowH);
    if (!(maxW > MIN_TILE)) continue;
    const g = greedy(W, 'x', maxW);
    if (g.error) { if (!best || best.error) best = { seamsX: g.seams, seamsY, error: g.error, tiles: Infinity }; continue; }
    const n = g.seams.length + 1;
    const even = evenSeams(n, W, 'x', (sx) => widths(sx, W).every((w) => w <= maxW + 1e-6));
    const seamsX = even || g.seams;
    const tiles = n * m;
    if (!best || best.error || tiles < best.tiles) best = { seamsX, seamsY, tiles };
  }
  if (!best) return { seamsX: [], seamsY: [], errors: ['No row height fits this bed.'] };
  return { seamsX: best.seamsX, seamsY: best.seamsY, errors: best.error ? [best.error] : [] };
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

// The closed outline of one tile, clockwise (y down), with joints on its seam sides, the panel's rounded corners
// and slide-in slots (open notches) along the panel's lower edge.
export function tileOutline(layout, tile, segments, slots = []) {
  const W = layout.panel.width, H = layout.panel.height;
  const seg = (axis, A, B) => segments.find((g) => g.axis === axis && g.A === A && g.B === B);
  const left = tiles(tile, -1, 0), right = tiles(tile, 1, 0), up = tiles(tile, 0, -1), down = tiles(tile, 0, 1);
  const pts = [];
  // top: left -> right
  if (up) pts.push(...seg('y', up, tile.id).edgeB);
  else pts.push([tile.x0, tile.y0], [tile.x1, tile.y0]);
  // right: top -> bottom
  if (right) pts.push(...seg('x', tile.id, right).edgeA);
  else pts.push([tile.x1, tile.y0], [tile.x1, tile.y1]);
  // bottom: right -> left
  if (down) pts.push(...[...seg('y', tile.id, down).edgeA].reverse());
  else {
    pts.push([tile.x1, tile.y1]);
    if (tile.y1 >= H - 1e-6) {
      for (const s of [...slots].sort((a, b) => b.x - a.x)) {
        const sx0 = Math.max(s.x, tile.x0), sx1 = Math.min(s.x + s.w, tile.x1);
        if (sx1 - sx0 < 1e-6) continue;
        pts.push([sx1, H], [sx1, H - s.depth], [sx0, H - s.depth], [sx0, H]);
      }
    }
    pts.push([tile.x0, tile.y1]);
  }
  // left: bottom -> top
  if (left) pts.push(...[...seg('x', left, tile.id).edgeB].reverse());
  else pts.push([tile.x0, tile.y1], [tile.x0, tile.y0]);
  let poly = cleanPoly(pts);
  const r = layout.panel.radius || 0;
  poly = roundCorner(poly, 0, 0, r, 'tl'); poly = roundCorner(poly, W, 0, r, 'tr');
  poly = roundCorner(poly, W, H, r, 'br'); poly = roundCorner(poly, 0, H, r, 'bl');
  return poly;
}
function tiles(t, dc, dr) {
  const c = t.col + dc, r = t.row + dr;
  if (c < 0 || r < 0 || c >= t.cols || r >= t.rows) return null;
  return tileName(c, r);
}

export const outlineSize = (poly) => { const b = polyBounds(poly); return { w: b.w, h: b.h, b }; };
