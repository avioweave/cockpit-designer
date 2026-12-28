// geom.js - small 2D geometry helpers in millimeters: shapes, distances, polygons, arcs. Pure, unit tested.
//
// Shapes used for cut checking:
//   { type: 'rect', x, y, w, h, r }      r = corner radius (ignored for distances: conservative)
//   { type: 'circle', cx, cy, r }
//   { type: 'poly', pts: [[x, y], ...] }   a closed outline (gaps use its bounding box: conservative)

export const EPS = 1e-9;
export const r3 = (v) => Math.round(v * 1000) / 1000;

export const rectOf = (s) => (s.type === 'circle' ? { x: s.cx - s.r, y: s.cy - s.r, w: 2 * s.r, h: 2 * s.r } : s.type === 'poly' ? polyBounds(s.pts) : { x: s.x, y: s.y, w: s.w, h: s.h });

// Distance from a point to a segment, and to a closed polygon's outline.
export function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
export function polyEdgeDist(pts, x, y) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; best = Math.min(best, segDist(x, y, x1, y1, x2, y2)); }
  return best;
}
// Overlap of two rectangles { x, y, w, h } as a rectangle, or null.
export function rectOverlap(a, b) {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 - x0 > 1e-6 && y1 - y0 > 1e-6 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

// Gap between two shapes (0 when they touch or overlap).
export function shapeGap(a, b) {
  if (a.type === 'circle' && b.type === 'circle') return Math.max(0, Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r);
  if (a.type === 'circle' || b.type === 'circle') {
    const c = a.type === 'circle' ? a : b, r = a.type === 'circle' ? rectOf(b) : rectOf(a);
    const dx = Math.max(r.x - c.cx, 0, c.cx - (r.x + r.w)), dy = Math.max(r.y - c.cy, 0, c.cy - (r.y + r.h));
    return Math.max(0, Math.hypot(dx, dy) - c.r);
  }
  const p = rectOf(a), q = rectOf(b);
  const dx = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w), 0), dy = Math.max(q.y - (p.y + p.h), p.y - (q.y + q.h), 0);
  return Math.hypot(dx, dy);
}

// Closest points between two shapes' boxes (for drawing a warning line), approximate.
export function gapLine(a, b) {
  const p = rectOf(a), q = rectOf(b);
  const cx = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ax = cx((q.x + q.x + q.w) / 2, p.x, p.x + p.w), ay = cx((q.y + q.y + q.h) / 2, p.y, p.y + p.h);
  const bx = cx(ax, q.x, q.x + q.w), by = cx(ay, q.y, q.y + q.h);
  return [ax, ay, bx, by];
}

// Gap from a shape to the vertical line x = s (axis 'x') or horizontal line y = s (axis 'y'); negative = crosses.
export function lineGap(shape, axis, s) {
  const r = rectOf(shape);
  const lo = axis === 'x' ? r.x : r.y, hi = axis === 'x' ? r.x + r.w : r.y + r.h;
  if (s < lo) return lo - s;
  if (s > hi) return s - hi;
  return -Math.min(s - lo, hi - s);
}

// Inside gap from a shape to a rectangle's edges (how much material is left to the border); negative = sticks out.
export function edgeGap(shape, box) {
  const r = rectOf(shape);
  return Math.min(r.x - box.x, r.y - box.y, box.x + box.w - (r.x + r.w), box.y + box.h - (r.y + r.h));
}

export function polyBounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
}

// Is a point inside a polygon (even-odd)?
export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Drop repeated points (and a closing point equal to the first).
export function cleanPoly(pts) {
  const out = [];
  for (const p of pts) { const q = out.at(-1); if (!q || Math.abs(q[0] - p[0]) > 1e-7 || Math.abs(q[1] - p[1]) > 1e-7) out.push(p); }
  if (out.length > 1 && Math.abs(out[0][0] - out.at(-1)[0]) < 1e-7 && Math.abs(out[0][1] - out.at(-1)[1]) < 1e-7) out.pop();
  return out;
}

export const movePts = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
export const rotPts90 = (pts) => pts.map(([x, y]) => [-y, x]);   // a quarter turn clockwise (y down)

export function moveShape(s, dx, dy) {
  return s.type === 'circle' ? { ...s, cx: s.cx + dx, cy: s.cy + dy } : s.type === 'poly' ? { ...s, pts: movePts(s.pts, dx, dy) } : { ...s, x: s.x + dx, y: s.y + dy };
}
// Quarter turn clockwise about (0,0)
export function rotShape90(s) {
  if (s.type === 'circle') return { ...s, cx: -s.cy, cy: s.cx };
  if (s.type === 'poly') return { ...s, pts: rotPts90(s.pts) };
  return { ...s, x: -(s.y + s.h), y: s.x, w: s.h, h: s.w };
}

// SVG path data for a closed polygon, numbers through `n` (a formatter).
export const polyD = (pts, n) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')} Z`;

// Points along a circular arc (center cx, cy; radius r; from angle a0 to a1 in radians, either direction).
export function arcPts(cx, cy, r, a0, a1, step = 2) {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / step));
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}

// A rectangle as a polygon (clockwise with y down), optionally with rounded corners.
export function rectPoly(x, y, w, h, r = 0) {
  if (!(r > 0)) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  r = Math.min(r, w / 2, h / 2);
  return cleanPoly([
    ...arcPts(x + r, y + r, r, Math.PI, 1.5 * Math.PI),
    ...arcPts(x + w - r, y + r, r, 1.5 * Math.PI, 2 * Math.PI),
    ...arcPts(x + w - r, y + h - r, r, 0, 0.5 * Math.PI),
    ...arcPts(x + r, y + h - r, r, 0.5 * Math.PI, Math.PI),
  ]);
}
