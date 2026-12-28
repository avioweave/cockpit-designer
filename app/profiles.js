// profiles.js - physical cutout profiles: the hole you cut in a real panel for a real instrument.
//
// A profile (all lengths in its own `units`, positions relative to the instrument's center, +y = down):
//   {
//     id: 'round-80', name: '3 1/8 in (80 mm) round instrument', units: 'in' | 'mm',
//     bezel:  { shape: 'square', size }            // the instrument's front flange (what sits on the panel)
//           | { shape: 'circle', diameter } | { shape: 'rect', width, height, radius },
//     cutout: { shape: 'circle', diameter }        // the hole through the panel
//           | { shape: 'rect', width, height, radius },
//     holes:  { diameter, positions: [[x, y], ...] },   // mounting screw holes
//     sources: [{ title, url }], verify: true, note
//   }
// A gauge on the panel gets this profile's bezel size, and the laser SVG cuts its cutout and holes.
//
// The two round sizes are the common ones for small aircraft instruments. Numbers come from public panel-layout
// guides (sources below). Instruments differ, and makers sometimes use other screw patterns: measure yours.
// 'rect-custom' takes its cutout from the item's own box, so it fits any rectangular part.
// Measured profiles for Lewis's own USB panels go in profiles/my-panels.json (see README, "Your own profiles").

const SOURCES = [
  { title: 'Craggy Aero, Instrument Templates, drawing 510000 rev 0 (2008)', url: 'https://www.craggyaero.com/Drawings/Instrument%20Hole%20Templates.pdf' },
  { title: 'Gary Wolf, "Laying out and cutting control panels", Recreational Flyer issue 1 2017 (RAA Canada)', url: 'https://www.raa.ca/magazine_pdf/tech%20articles/Control%20Panels.pdf' },
  { title: 'EAA, "Planning Your Instrument Panel" (3 1/2 in centers for 3 1/8 in instruments)', url: 'https://www.eaa.org/eaa/aircraft-building/builderresources/while-youre-building/building-articles/instruments-and-avionics/planning-your-instrument-panel' },
];

// Four screws at 45 degrees on a bolt circle of diameter d: each sits d/2 * cos 45 from the center on both axes.
export const squarePattern = (boltCircle) => {
  const o = Math.round((boltCircle / 2) * Math.SQRT1_2 * 1e6) / 1e6;
  return [[-o, -o], [o, -o], [o, o], [-o, o]];
};

export const STANDARD_PROFILES = [
  {
    id: 'round-80',
    name: '3 1/8 in (80 mm) round instrument',
    units: 'in',
    bezel: { shape: 'square', size: 3.25 },
    cutout: { shape: 'circle', diameter: 3.125 },
    holes: { diameter: 0.17, positions: squarePattern(3.5) },   // #8 screw clearance on a 3.5 in circle
    sources: SOURCES,
    verify: true,
    note: '3.125 in hole; four #8 clearance holes (0.170 in) at 45 degrees on a 3.5 in circle; 3.25 in square flange. Verify against your instrument before cutting.',
  },
  {
    id: 'round-57',
    name: '2 1/4 in (57 mm) round instrument',
    units: 'in',
    bezel: { shape: 'square', size: 2.375 },
    cutout: { shape: 'circle', diameter: 2.25 },
    holes: { diameter: 0.17, positions: squarePattern(2.625) },  // #8 screw clearance on a 2.625 in circle
    sources: SOURCES.slice(0, 2),
    verify: true,
    note: '2.25 in hole; four #8 clearance holes (0.170 in) at 45 degrees on a 2.625 in circle; 2.375 in square flange. Verify against your instrument before cutting.',
  },
  {
    id: 'rect-custom',
    name: 'Custom rectangle (cutout = the item\'s box)',
    units: 'mm',
    bezel: { shape: 'rect', fromItem: true },
    cutout: { shape: 'rect', fromItem: true, inset: 0, radius: 0 },
    holes: { diameter: 0, positions: [] },
    sources: [],
    verify: true,
    note: 'Cuts a rectangle the size of the item. Set the inset, corner radius and optional corner screw holes on the item. Verify against your part before cutting.',
  },
];

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// Check one profile (e.g. from profiles/my-panels.json). Returns a list of plain problems; empty = fine.
export function profileProblems(p) {
  const out = [];
  if (!p || typeof p !== 'object') return ['a profile must be an object'];
  if (typeof p.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(p.id)) out.push('id: lowercase letters, digits and dashes');
  if (typeof p.name !== 'string' || !p.name) out.push('name: a short description');
  if (!['in', 'mm'].includes(p.units)) out.push('units: "in" or "mm"');
  const shape = (s, what) => {
    if (!s || typeof s !== 'object') return out.push(`${what}: missing`);
    if (s.fromItem) return;
    if (s.shape === 'circle' && !(finite(s.diameter) && s.diameter > 0)) out.push(`${what}.diameter: a positive number`);
    else if (s.shape === 'square' && !(finite(s.size) && s.size > 0)) out.push(`${what}.size: a positive number`);
    else if (s.shape === 'rect' && !(finite(s.width) && s.width > 0 && finite(s.height) && s.height > 0)) out.push(`${what}.width/height: positive numbers`);
    else if (!['circle', 'square', 'rect'].includes(s.shape)) out.push(`${what}.shape: "circle", "square" or "rect"`);
  };
  shape(p.bezel, 'bezel');
  shape(p.cutout, 'cutout');
  if (p.holes !== undefined) {
    if (!Array.isArray(p.holes.positions) || !p.holes.positions.every((q) => Array.isArray(q) && q.length === 2 && q.every(finite))) out.push('holes.positions: a list of [x, y] pairs');
    if (p.holes.positions?.length && !(finite(p.holes.diameter) && p.holes.diameter > 0)) out.push('holes.diameter: a positive number');
  }
  return out;
}

// Merge the standard profiles with extra ones (yours). Bad entries are skipped and reported, never thrown.
export function buildProfiles(extra = []) {
  const list = [...STANDARD_PROFILES];
  const problems = [];
  for (const p of Array.isArray(extra) ? extra : []) {
    const bad = profileProblems(p);
    if (bad.length) { problems.push(`${p?.id || '(no id)'}: ${bad.join('; ')}`); continue; }
    const i = list.findIndex((q) => q.id === p.id);
    if (i >= 0) list[i] = p; else list.push(p);
  }
  return { list, byId: Object.fromEntries(list.map((p) => [p.id, p])), problems };
}

const mm = (v, units) => (units === 'in' ? v * 25.4 : v);

// The size (mm) a gauge item takes when it uses a profile: the bezel. Null for item-sized profiles.
export function bezelSizeMM(p) {
  const b = p.bezel;
  if (!b || b.fromItem) return null;
  if (b.shape === 'square') return { w: mm(b.size, p.units), h: mm(b.size, p.units) };
  if (b.shape === 'circle') return { w: mm(b.diameter, p.units), h: mm(b.diameter, p.units) };
  return { w: mm(b.width, p.units), h: mm(b.height, p.units) };
}

// Everything to cut for one gauge item, in panel mm, after its rotation:
//   { cutout: { shape: 'circle', cx, cy, r } | { shape: 'rect', x, y, w, h, r }, holes: [{ cx, cy, r }], bezel }
export function physicalGeometry(item, p) {
  const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
  const turn = (x, y) => {
    const q = ((item.rot || 0) / 90) % 4;
    let px = x, py = y;
    for (let i = 0; i < q; i++) [px, py] = [-py, px];
    return [cx + px, cy + py];
  };
  let cutout;
  const c = p.cutout;
  if (c.fromItem) {
    const inset = item.cutout?.inset ?? c.inset ?? 0;
    const r = item.cutout?.radius ?? c.radius ?? 0;
    cutout = { shape: 'rect', x: item.x + inset, y: item.y + inset, w: item.w - 2 * inset, h: item.h - 2 * inset, r };
  } else if (c.shape === 'circle') {
    cutout = { shape: 'circle', cx, cy, r: mm(c.diameter, p.units) / 2 };
  } else {
    const odd = ((item.rot || 0) / 90) % 2 === 1;
    const w = mm(c.width, p.units), h = mm(c.height, p.units);
    const [rw, rh] = odd ? [h, w] : [w, h];
    cutout = { shape: 'rect', x: cx - rw / 2, y: cy - rh / 2, w: rw, h: rh, r: mm(c.radius || 0, p.units) };
  }
  let holes = (p.holes?.positions || []).map(([x, y]) => {
    const [hx, hy] = turn(mm(x, p.units), mm(y, p.units));
    return { cx: hx, cy: hy, r: mm(p.holes.diameter, p.units) / 2 };
  });
  if (c.fromItem && item.cutout?.holeDiameter > 0) {          // optional corner screws for a custom rectangle
    const off = item.cutout.holeOffset ?? 4;
    const r = item.cutout.holeDiameter / 2;
    holes = [[item.x + off, item.y + off], [item.x + item.w - off, item.y + off], [item.x + item.w - off, item.y + item.h - off], [item.x + off, item.y + item.h - off]]
      .map(([hx, hy]) => ({ cx: hx, cy: hy, r }));
  }
  return { cutout, holes, bezel: { x: item.x, y: item.y, w: item.w, h: item.h } };
}
