// joints.js - how two tiles meet along a seam, and how the parts are sized so they fit after the laser has burned
// away its kerf. Pure geometry, unit tested.
//
// A seam is worked in LOCAL coordinates: u runs along the seam (0 .. length), v across it. Tile A is on the -v side
// (left of a vertical seam / above a horizontal one), tile B on the +v side.
//
// Kerf: the beam removes about kerf/2 of material on each side of every cut line. So each mating edge is drawn
// kerf/2 OUTWARD of its finished position (A's edge moves +v, B's edge -v, a key grows all round) and loses exactly
// that when cut. `fit` is a small extra gap left in each joint (split between the two sides) so parts go together
// by hand; 0 = tight (glue joints often want 0.05-0.1 mm).

export const JOINTS = [
  { id: 'backer', name: 'Straight seam + backer strip (screwed or glued)', depth: () => 0 },
  { id: 'puzzle', name: 'Puzzle / dovetail tabs', depth: () => 10 },
  { id: 'bowtie', name: 'Bowtie (butterfly) keys', depth: () => 0 },
  { id: 'finger', name: 'Finger joint', depth: () => 8 },
];
export const jointDepth = (id) => (JOINTS.find((j) => j.id === id) || JOINTS[0]).depth();

// Sizes (mm). Tabs and keys are a few times the material thickness so they stay strong.
export const SIZES = {
  dovetail: { neck: 10, head: 16, depth: 10 },
  finger: { width: 12, depth: 8 },
  bowtie: { waist: 8, end: 16, half: 10 },        // half = waist to one wide end
  strip: { width: 40, inset: 10, holeD: 3, holeStep: 80, holeIn: 10 },
  spacing: 90,                                    // about one tab / key per 90 mm of seam
};

// Offset an open polyline sideways by `d` (positive = to its left, i.e. +v for a polyline running +u).
// Miter joins; exact for straight-edged profiles like these.
export function offsetPolyline(pts, d) {
  if (Math.abs(d) < 1e-12) return pts.map((p) => [...p]);
  const n = pts.length, segs = [];
  for (let i = 0; i < n - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    segs.push([[x1 + nx * d, y1 + ny * d], [x2 + nx * d, y2 + ny * d]]);
  }
  const out = [segs[0][0]];
  for (let i = 0; i < segs.length - 1; i++) out.push(intersect(segs[i], segs[i + 1]) || segs[i][1]);
  out.push(segs.at(-1)[1]);
  return out;
}

// Offset a closed polygon outward by d (polygon in clockwise order with y down = counterclockwise in math terms...);
// we decide by signed area so the caller needn't care: positive d always grows the shape.
export function offsetPolygon(pts, d) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; area += x1 * y2 - x2 * y1; }
  const s = area > 0 ? -1 : 1;                      // left of travel is outside for clockwise (negative area) loops
  const closed = [...pts, pts[0], pts[1]];
  const o = offsetPolyline(closed, s * d);
  return o.slice(1, pts.length + 1);
}

function intersect([[x1, y1], [x2, y2]], [[x3, y3], [x4, y4]]) {
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(den) < 1e-12) return null;
  const a = x1 * y2 - y1 * x2, b = x3 * y4 - y3 * x4;
  return [(a * (x3 - x4) - (x1 - x2) * b) / den, (a * (y3 - y4) - (y1 - y2) * b) / den];
}

// Where along a seam the tabs / keys go: evenly spaced inside the allowed stretches [u0, u1], each spot at least
// `room` from a stretch's end. Returns centers (u).
export function featureSpots(allowed, room, spacing = SIZES.spacing) {
  const spots = [];
  for (const [a, b] of allowed) {
    const lo = a + room, hi = b - room;
    if (hi < lo) continue;
    const n = Math.max(1, Math.floor((hi - lo) / spacing) + 1);
    for (let i = 0; i < n; i++) spots.push(n === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * i) / (n - 1));
  }
  return spots;
}

// The finished (nominal) boundary between A and B for joints whose tiles share one curve. [[u, v], ...]
// A spot is a number u (the tab points into B, +v) or { u, dir: 1 | -1 } (dir -1: the tab points into A instead,
// for a seam with a cutout close on B's side).
export const spotU = (sp) => (typeof sp === 'number' ? sp : sp.u);
export const spotDir = (sp) => (typeof sp === 'number' ? 1 : sp.dir || 1);
export function nominalCurve(joint, length, spots) {
  const pts = [[0, 0]];
  if (joint === 'puzzle') {
    const { neck, head, depth } = SIZES.dovetail;
    for (const sp of spots) { const c = spotU(sp), d = depth * spotDir(sp); pts.push([c - neck / 2, 0], [c - head / 2, d], [c + head / 2, d], [c + neck / 2, 0]); }
  } else if (joint === 'finger') {
    const { width, depth } = SIZES.finger;
    for (const sp of spots) { const c = spotU(sp), d = depth * spotDir(sp); pts.push([c - width / 2, 0], [c - width / 2, d], [c + width / 2, d], [c + width / 2, 0]); }
  }
  pts.push([length, 0]);
  return pts;
}

// A bowtie key, centered on the seam at u = c (finished size).
export function bowtieKey(c) {
  const { waist, end, half } = SIZES.bowtie;
  return [[c - waist / 2, 0], [c - end / 2, -half], [c + end / 2, -half], [c + waist / 2, 0], [c + end / 2, half], [c - end / 2, half]];
}

// Both tile edges along a seam, ready to cut (kerf and fit included), plus the extra parts it needs.
//   { A: [[u, v]...], B: [[u, v]...], keys: [polygon...], strips: [{ u0, u1, width }], spots }
// A and B both run from u = 0 to u = length.
export function seamEdges(joint, length, { spots = [], kerf = 0, fit = 0 } = {}) {
  const k = kerf / 2, f = fit / 2;
  if (joint === 'puzzle' || joint === 'finger') {
    const C = nominalCurve(joint, length, spots);
    return { A: offsetPolyline(C, k - f), B: offsetPolyline(C, -(k - f)), keys: [], strips: [], spots };
  }
  if (joint === 'bowtie') {
    const { waist, end, half } = SIZES.bowtie;
    const a = [[0, 0]], b = [[0, 0]];
    for (const c of spots.map(spotU)) {
      a.push([c - waist / 2, 0], [c - end / 2, -half], [c + end / 2, -half], [c + waist / 2, 0]);   // notch into A
      b.push([c - waist / 2, 0], [c - end / 2, half], [c + end / 2, half], [c + waist / 2, 0]);     // notch into B
    }
    a.push([length, 0]); b.push([length, 0]);
    // A's material is on the -v side: its edge moves +v by the kerf (notch shrinks), plus the fit opens it again.
    return { A: offsetPolyline(a, k - f), B: offsetPolyline(b, -(k - f)), keys: spots.map((c) => offsetPolygon(bowtieKey(spotU(c)), k - f)), strips: [], spots };
  }
  // straight seam + backer strip behind it
  const { inset, width } = SIZES.strip;
  return { A: [[0, k], [length, k]], B: [[0, -k], [length, -k]], keys: [], strips: length > 2 * inset + 10 ? [{ u0: inset, u1: length - inset, width }] : [], spots: [] };
}

// Local seam coordinates -> panel coordinates. Vertical seam at x = s starting at y = a; horizontal at y = s from x = a.
export function toPanel(axis, s, a) {
  return axis === 'x' ? ([u, v]) => [s + v, a + u] : ([u, v]) => [a + u, s + v];
}
