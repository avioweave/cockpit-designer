// snap.js - where a dragged item lands: grid, other items' edges and centers, the panel's edges and center, and
// equal spacing between neighbors. Pure math on boxes { x, y, w, h } in mm, so it is unit tested.
//
// Priority on each axis: a snap to another item (edge, center or equal spacing) wins over the grid, because it is
// what the person is visibly aiming at. Each axis snaps on its own.

export const roundTo = (v, pitch) => (pitch > 0 ? Math.round(v / pitch) * pitch : v);
const EPS = 1e-6;

// Lines a box offers on one axis: start edge, center, end edge.
const linesOf = (b, axis) => (axis === 'x' ? [b.x, b.x + b.w / 2, b.x + b.w] : [b.y, b.y + b.h / 2, b.y + b.h]);
const start = (b, axis) => (axis === 'x' ? b.x : b.y);
const size = (b, axis) => (axis === 'x' ? b.w : b.h);
const other = (axis) => (axis === 'x' ? 'y' : 'x');
// do two boxes share some of the other axis (are they in the same row for x spacing, same column for y)?
const sharesBand = (a, b, axis) => {
  const o = other(axis);
  return start(a, o) < start(b, o) + size(b, o) - EPS && start(b, o) < start(a, o) + size(a, o) - EPS;
};

// Best alignment shift for one axis: { delta, at } or null. `targets` = list of coordinates to align to.
function alignAxis(box, targets, axis, threshold) {
  let best = null;
  for (const m of linesOf(box, axis)) {
    for (const t of targets) {
      const d = t - m;
      if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta) - EPS)) best = { delta: d };
    }
  }
  return best;
}

// Equal-spacing candidates for one axis: put the box the same distance from a neighbor as two other neighbors are
// from each other, or exactly halfway between two neighbors. Returns { delta, gaps: [[a, b], ...] } or null.
export function spacingAxis(box, others, axis, threshold) {
  const row = others.filter((o) => sharesBand(o, box, axis)).sort((a, b) => start(a, axis) - start(b, axis));
  const end = (b) => start(b, axis) + size(b, axis);
  const s = start(box, axis), w = size(box, axis);
  let best = null;
  const offer = (target, gaps) => {
    const d = target - s;
    if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta) - EPS)) best = { delta: d, gaps };
  };
  for (let i = 0; i < row.length; i++) {
    for (let j = i + 1; j < row.length; j++) {
      const a = row[i], b = row[j];
      const gap = start(b, axis) - end(a);
      if (gap <= EPS) continue;
      // continue the pattern after b, or before a
      offer(end(b) + gap, [[end(a), start(b, axis)], [end(b), end(b) + gap]]);
      offer(start(a, axis) - gap - w, [[start(a, axis) - gap, start(a, axis)], [end(a), start(b, axis)]]);
      // halfway between a and b
      const free = gap - w;
      if (free > EPS) offer(end(a) + free / 2, [[end(a), end(a) + free / 2], [end(a) + free / 2 + w, start(b, axis)]]);
    }
  }
  return best;
}

// Snap a box being moved. Options:
//   others: boxes of the items NOT being moved      panel: { width, height } (its edges and center are targets)
//   grid: { snap, pitch }                           objects: true to snap to items and spacing
//   threshold: how close (mm) counts as "aiming at" a line
// Returns { x, y, guides, spacing }:
//   guides:  [{ axis: 'x', at, from, to }]  a vertical line at x = at from y = from to y = to (axis 'y' = horizontal)
//   spacing: [{ axis: 'x', at, gaps: [[a, b], ...] }]  equal gaps along x drawn at height `at`
export function snapMove(box, { others = [], panel, grid = {}, objects = true, threshold = 2 } = {}) {
  const out = { x: box.x, y: box.y, guides: [], spacing: [] };
  const targetsFor = (axis) => {
    const t = [];
    for (const o of others) t.push(...linesOf(o, axis));
    if (panel) t.push(0, (axis === 'x' ? panel.width : panel.height) / 2, axis === 'x' ? panel.width : panel.height);
    return t;
  };
  for (const axis of ['x', 'y']) {
    let delta = null, gaps = null;
    if (objects) {
      const a = alignAxis(box, targetsFor(axis), axis, threshold);
      const s = spacingAxis(box, others, axis, threshold);
      if (a && (!s || Math.abs(a.delta) <= Math.abs(s.delta) + EPS)) delta = a.delta;
      else if (s) { delta = s.delta; gaps = s.gaps; }
    }
    if (delta === null && grid.snap && grid.pitch > 0) delta = roundTo(start(box, axis), grid.pitch) - start(box, axis);
    if (delta !== null) out[axis] = start(box, axis) + delta;
    if (gaps) {
      const o = other(axis);
      out.spacing.push({ axis, at: start(box, o) + size(box, o) / 2, gaps });
    }
  }
  if (objects) out.guides = guidesFor({ ...box, x: out.x, y: out.y }, others, panel);
  return out;
}

// Guide lines for every alignment the (already snapped) box now has with others or the panel.
export function guidesFor(box, others, panel) {
  const guides = [];
  const add = (axis, at, b) => {
    const o = other(axis);
    const from = Math.min(start(box, o), start(b, o)), to = Math.max(start(box, o) + size(box, o), start(b, o) + size(b, o));
    const g = guides.find((x) => x.axis === axis && Math.abs(x.at - at) < 1e-3);
    if (g) { g.from = Math.min(g.from, from); g.to = Math.max(g.to, to); } else guides.push({ axis, at, from, to });
  };
  const panelBox = panel && { x: 0, y: 0, w: panel.width, h: panel.height };
  for (const axis of ['x', 'y']) {
    for (const m of linesOf(box, axis)) {
      for (const o of others) if (linesOf(o, axis).some((t) => Math.abs(t - m) < 1e-3)) add(axis, m, o);
      if (panelBox && Math.abs(m - (axis === 'x' ? panel.width : panel.height) / 2) < 1e-3) add(axis, m, panelBox);
    }
  }
  return guides;
}

// Snap one coordinate (a resize edge): to the nearest target within threshold, else to the grid.
export function snapValue(v, { targets = [], grid = {}, threshold = 2 } = {}) {
  let best = null;
  for (const t of targets) if (Math.abs(t - v) <= threshold && (best === null || Math.abs(t - v) < Math.abs(best - v))) best = t;
  if (best !== null) return { value: best, snapped: 'object' };
  if (grid.snap && grid.pitch > 0) return { value: roundTo(v, grid.pitch), snapped: 'grid' };
  return { value: v, snapped: null };
}
