// export-parts.js - laser files for a tiled project: one SVG per part sized to the bed, a combined nested sheet
// layout, and a printable assembly guide. Deterministic output (same project, same bytes). Pure, unit tested.
//
// Layers (SVG group ids and stroke colors), as in the single-panel laser file:
//   CUT     #ff0000 hairline: outlines, holes, slits
//   ENGRAVE #000000: your text, lines and rectangles
//   LABEL   #0000ff: part numbers and "joins" arrows (engrave lightly, or set to ignore)
//   GUIDE   #00a000: sheet outlines in the nested layout only (set to ignore; never cut)

import { trim } from './units.js';
import { polyD } from './geom.js';
import { usable } from './machine.js';
import { buildPath, flatten } from './wall.js';

// Break a line of guide text into lines of at most `max` characters, at spaces.
export function wrapText(text, max = 125) {
  const out = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}

export const COLORS = { cut: '#ff0000', engrave: '#000000', label: '#0000ff', guide: '#00a000' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (units) => { const k = units === 'in' ? 1 / 25.4 : 1, d = units === 'in' ? 4 : 3; return (mm) => trim(mm * k, d); };

// A part turned `rot` degrees clockwise (0, 90, 180, 270) and placed with its box's top-left at (ox, oy):
// { tf: (x, y) -> [x, y], w, h, rot }. Text turns with the part, so it reads the same way on the wood.
export function turnPart(part, rot, ox = 0, oy = 0) {
  const { w, h } = part.size;
  const r = ((rot % 360) + 360) % 360;
  if (r === 90) return { tf: (x, y) => [ox + (h - y), oy + x], w: h, h: w, rot: 90 };
  if (r === 180) return { tf: (x, y) => [ox + (w - x), oy + (h - y)], w, h, rot: 180 };
  if (r === 270) return { tf: (x, y) => [ox + y, oy + (w - x)], w: h, h: w, rot: 270 };
  return { tf: (x, y) => [ox + x, oy + y], w, h, rot: 0 };
}
const rotAttr = (deg, x, y, n) => (((deg % 360) + 360) % 360 ? ` transform="rotate(${trim(((deg % 360) + 360) % 360, 3)} ${n(x)} ${n(y)})"` : '');

// The shapes of one part, as SVG elements inside groups, transformed by `tf` (a function (x, y) -> [x, y]);
// rot = how far the part is turned (texts turn with it).
function partBody(part, n, tf, { hairline, rot = 0 }) {
  const cut = [], engrave = [], label = [];
  const P = (pts) => pts.map(([x, y]) => tf(x, y));
  cut.push(`<path id="${esc(part.id)}-outline" d="${polyD(P(part.outline), n)}"/>`);
  part.holes.forEach((h, i) => {
    const id = `${part.id}-hole-${i + 1}`;
    if (h.type === 'circle') { const [cx, cy] = tf(h.cx, h.cy); cut.push(`<circle id="${esc(id)}" cx="${n(cx)}" cy="${n(cy)}" r="${n(h.r)}"/>`); }
    else if (h.type === 'poly') cut.push(`<path id="${esc(id)}" d="${polyD(P(h.pts), n)}"/>`);
    else {
      const pts = h.r > 0 ? roundedRectPts(h) : [[h.x, h.y], [h.x + h.w, h.y], [h.x + h.w, h.y + h.h], [h.x, h.y + h.h]];
      cut.push(`<path id="${esc(id)}" d="${polyD(P(pts), n)}"/>`);
    }
  });
  part.cutLines.forEach((l, i) => cut.push(`<polyline id="${esc(part.id)}-slit-${i + 1}" points="${P(l).map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}"/>`));
  for (const e of part.engrave || []) {
    if (e.type === 'line') { const [x1, y1] = tf(e.x1, e.y1), [x2, y2] = tf(e.x2, e.y2); engrave.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke-width="${n(e.width)}" stroke-linecap="round"/>`); }
    else if (e.type === 'text') {
      const [x, y] = tf(e.x, e.y);
      const anchor = e.align === 'left' ? 'start' : e.align === 'right' ? 'end' : 'middle';
      engrave.push(`<text x="${n(x)}" y="${n(y)}" font-family="${esc(e.font || 'sans-serif')}" font-size="${n(e.size)}" text-anchor="${anchor}" dominant-baseline="central" fill="${COLORS.engrave}" stroke="none"${rotAttr(rot + (e.rot || 0), x, y, n)}>${esc(e.text)}</text>`);
    }
  }
  for (const l of part.labels || []) {
    const [x, y] = tf(l.x, l.y);
    label.push(`<text x="${n(x)}" y="${n(y)}" font-family="sans-serif" font-size="${n(l.size)}" text-anchor="middle" dominant-baseline="central" fill="${COLORS.label}" stroke="none"${rotAttr(rot + (l.rot || 0), x, y, n)}>${esc(l.text)}</text>`);
  }
  return { cut, engrave, label, hairline };
}

function roundedRectPts(h) {
  const r = Math.min(h.r, h.w / 2, h.h / 2), pts = [];
  const arc = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + (Math.PI / 2) * (i / 6); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arc(h.x + h.w - r, h.y + r, -Math.PI / 2); arc(h.x + h.w - r, h.y + h.h - r, 0); arc(h.x + r, h.y + h.h - r, Math.PI / 2); arc(h.x + r, h.y + r, Math.PI);
  return pts;
}

const groups = (b, n, hair, indent = '  ') => [
  `${indent}<g id="ENGRAVE" fill="none" stroke="${COLORS.engrave}" stroke-width="${n(0.25)}">`, ...b.engrave.map((s) => `${indent}  ${s}`), `${indent}</g>`,
  `${indent}<g id="LABEL" fill="none" stroke="${COLORS.label}" stroke-width="${n(0.25)}">`, ...b.label.map((s) => `${indent}  ${s}`), `${indent}</g>`,
  `${indent}<g id="CUT" fill="none" stroke="${COLORS.cut}" stroke-width="${trim(hair, 6)}">`, ...b.cut.map((s) => `${indent}  ${s}`), `${indent}</g>`,
];

// Where a part goes on its own bed: placed at the margin, turned a quarter if that is how it fits.
function placement(part, machine) {
  return turnPart(part, part.fit === 'turned' ? 90 : 0, machine.margin, machine.margin);
}

// One part on its own bed-sized SVG. warn = lines for <desc> (e.g. unverified dimensions).
export function partSVG(part, machine, { units = 'mm', warn = [] } = {}) {
  const n = fmt(units);
  const hair = units === 'in' ? 0.001 : 0.025;
  const pl = placement(part, machine);
  const W = Math.min(machine.cutW, machine.materialW);
  const H = Number.isFinite(usable(machine).h) ? Math.min(machine.cutH, machine.materialH) : pl.h + 2 * machine.margin;
  const b = partBody(part, n, pl.tf, { hairline: hair, rot: pl.rot });
  const feed = Number.isFinite(usable(machine).h) ? 'The top of the page is the back of the bed.' : 'Passthrough: feed the material in from the bottom of the page toward the top (the arrow on the part shows the feed direction).';
  const desc = [`AvioWeave Cockpit Designer part ${part.id}: ${part.name}. Units: ${units === 'in' ? 'inches' : 'millimeters'} (1 user unit = 1 ${units}). Page = the laser's cut area. ${pl.rot ? `The part is turned ${pl.rot} degrees to fit; its texts turn with it.` : 'The part is as drawn.'} ${feed} Red = CUT, black = ENGRAVE, blue = LABEL (part numbers; engrave lightly or ignore).`, ...warn];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${n(W)}${units}" height="${n(H)}${units}" viewBox="0 0 ${n(W)} ${n(H)}">`,
    `  <title>${esc(part.id)} ${esc(part.name)}${part.fit ? '' : ' (DOES NOT FIT THE BED)'}</title>`,
    `  <desc>${esc(desc.join(' '))}</desc>`,
    ...groups(b, n, hair),
    '</svg>', '',
  ].join('\n');
}

// Shelf-pack every part (times its qty) onto sheets of the usable area, turning parts 0 or 90 degrees (locked
// parts stay as drawn). Several ways are tried (lay every part flat, stand every part tall, keep each part as it
// best fits) and the one with the fewest sheets, then the least material used, wins. A half turn (180 degrees)
// leaves a part's box the same, so with this box packer it can never save material: it is not tried
// (turnPart() supports it for anyone placing parts by hand).
// Returns { sheets: [{ items: [{ part, x, y, rot, turned, w, h }], height }], sheetW, strategy }.
export function nest(parts, machine, gap = 4) {
  const u = usable(machine);
  const sheetW = u.w, sheetH = Number.isFinite(u.h) ? u.h : Infinity;
  const items = [];
  for (const p of parts) for (let i = 0; i < (p.qty || 1); i++) items.push(p);
  const fits = (w, h) => w <= sheetW + 1e-6 && h <= sheetH + 1e-6;
  const choose = (p, prefer) => {
    const a = { rot: 0, w: p.size.w, h: p.size.h }, b = { rot: 90, w: p.size.h, h: p.size.w };
    if (p.locked) return a;
    const ok = [a, b].filter((o) => fits(o.w, o.h));
    if (!ok.length) return p.fit === 'turned' ? b : a;
    if (ok.length === 1) return ok[0];
    if (prefer === 'flat') return a.h <= b.h ? a : b;
    if (prefer === 'tall') return a.h >= b.h ? a : b;
    return p.fit === 'turned' ? b : a;
  };
  const pack = (prefer) => {
    const sized = items.map((p) => ({ part: p, ...choose(p, prefer) })).sort((a, b) => b.h - a.h || b.w - a.w || a.part.id.localeCompare(b.part.id));
    const sheets = [];
    let sheet = null, x = 0, y = 0, rowH = 0;
    const newSheet = () => { sheet = { items: [] }; sheets.push(sheet); x = 0; y = 0; rowH = 0; };
    newSheet();
    for (const s of sized) {
      if (x + s.w > sheetW + 1e-6) { x = 0; y += rowH + gap; rowH = 0; }
      if (y + s.h > sheetH + 1e-6 && sheet.items.length) newSheet();
      sheet.items.push({ part: s.part, x, y, rot: s.rot, turned: s.rot === 90, w: s.w, h: s.h });
      x += s.w + gap; rowH = Math.max(rowH, s.h);
    }
    for (const sh of sheets) sh.height = Number.isFinite(sheetH) ? sheetH : Math.max(0, ...sh.items.map((i) => i.y + i.h));
    const used = sheets.length ? (sheets.length - 1) * (Number.isFinite(sheetH) ? sheetH : 0) + Math.max(0, ...sheets.at(-1).items.map((i) => i.y + i.h)) + (Number.isFinite(sheetH) ? 0 : sheets.reduce((s2, sh) => s2 + sh.height, 0)) : 0;
    return { sheets, sheetW, strategy: prefer, used };
  };
  return ['fit', 'flat', 'tall'].map(pack).sort((a, b) => a.sheets.length - b.sheets.length || a.used - b.used)[0];
}

export function nestedSVG(parts, machine, { units = 'mm' } = {}) {
  const n = fmt(units);
  const hair = units === 'in' ? 0.001 : 0.025;
  const { sheets, sheetW } = nest(parts, machine);
  const m = machine.margin, between = 25;
  const W = Math.min(machine.cutW, machine.materialW);
  const sheetFull = (sh) => sh.height + 2 * m;
  const through = !Number.isFinite(usable(machine).h);
  const total = sheets.reduce((s, sh) => s + sheetFull(sh), 0) + between * (sheets.length - 1);
  const out = [];
  let top = 0;
  const all = { cut: [], engrave: [], label: [] }, guides = [];
  sheets.forEach((sh, i) => {
    guides.push(`<rect id="sheet-${i + 1}" x="0" y="${n(top)}" width="${n(W)}" height="${n(sheetFull(sh))}" stroke-dasharray="${n(4)} ${n(3)}"/>`);
    guides.push(`<text x="${n(2)}" y="${n(top - 4)}" font-size="${n(5)}" font-family="sans-serif" fill="${COLORS.guide}" stroke="none">Sheet ${i + 1} of ${sheets.length}${through ? ' \u2191 passthrough feed: material goes in from the bottom edge toward the top' : ' (top = back of the bed)'}</text>`);
    for (const it of sh.items) {
      const { tf, rot } = turnPart(it.part, it.rot || 0, m + it.x, top + m + it.y);
      const b = partBody(it.part, n, tf, { hairline: hair, rot });
      all.cut.push(...b.cut); all.engrave.push(...b.engrave); all.label.push(...b.label);
    }
    top += sheetFull(sh) + between;
  });
  void sheetW;
  out.push('<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${n(W)}${units}" height="${n(total)}${units}" viewBox="0 -${n(10)} ${n(W)} ${n(total + 10)}">`,
    `  <title>Nested sheets: ${sheets.length} sheet${sheets.length === 1 ? '' : 's'}, ${parts.reduce((s, p) => s + (p.qty || 1), 0)} parts</title>`,
    `  <desc>AvioWeave Cockpit Designer nested layout. Each dashed green box (GUIDE) is one sheet of the laser's cut area: cut them one at a time. Never cut the green guides.</desc>`,
    `  <g id="GUIDE" fill="none" stroke="${COLORS.guide}" stroke-width="${n(0.3)}">`, ...guides.map((g) => `    ${g}`), '  </g>',
    ...groups(all, n, hair), '</svg>', '');
  return { svg: out.join('\n'), sheets };
}

// The assembly guide: one tall printable page (US Letter width) with the whole panel, every tile and joint, the
// screw locations, the parts list and the fastener list. Units mm.
export function assemblyGuideSVG(layout, project, machine, { title } = {}) {
  const n = (v) => trim(v, 2);
  const PW = 279.4, M = 12;
  const W = layout.panel.width, H = layout.panel.height;
  const wall = layout.wall?.enabled ? layout.wall : null;
  const wallZ = wall ? Math.max(...wall.points.map((p) => p.z)) : 0;
  const drawW = PW - 2 * M, scale = Math.min(drawW / W, 120 / (H + (wall ? wallZ + 10 : 0)));
  const ox = M + (drawW - W * scale) / 2, oy = 30 + (wall ? (wallZ + 10) * scale : 0);
  const X = (x) => ox + x * scale, Y = (y) => oy + y * scale;
  const el = [];
  el.push(`<text x="${n(M)}" y="14" font-size="7" font-weight="700">${esc(title || layout.name)}: assembly guide</text>`);
  el.push(`<text x="${n(M)}" y="22" font-size="3.6" fill="#444">Front view at ${n(scale * 100)}% (1 mm of panel = ${n(scale)} mm here). Panel ${Math.round(W)} x ${Math.round(H)} mm, ${project.cells.length} tile${project.cells.length === 1 ? '' : 's'}, joint: ${esc(layout.tiling?.joint || 'backer')}. Material ${trim(machine.thickness, 2)} mm, kerf ${trim(machine.kerf, 2)} mm.</text>`);
  if (wall) {
    // glareshield in top view above the panel drawing (z grows upward on the page)
    const outline = flatten(buildPath(wall.points), 3).map(([x, z]) => `${n(X(x))},${n(Y(0) - z * scale)}`).join(' ');
    el.push(`<polyline points="${n(X(wall.points[0].x))},${n(Y(0))} ${outline} ${n(X(wall.points.at(-1).x))},${n(Y(0))}" fill="#f3efe4" stroke="#7a6a3a" stroke-width="0.4"/>`);
    el.push(`<text x="${n(X(W / 2))}" y="${n(Y(0) - wallZ * scale / 2)}" font-size="3.4" text-anchor="middle" fill="#7a6a3a">Glareshield (top view): plate W0, fascia and sides W1.., ${wall.led?.enabled ? 'LED ledge under the plate' : 'no LED'}</text>`);
  }
  // the enclosure's frame around the panel (front view): walls, kerf-bent corners in orange
  const encP = project.enclosure;
  if (encP?.path?.length) {
    const t = machine.thickness;
    for (const g of encP.path) {
      if (g.type === 'line') el.push(`<line x1="${n(X(g.from[0]))}" y1="${n(Y(g.from[1]))}" x2="${n(X(g.to[0]))}" y2="${n(Y(g.to[1]))}" stroke="#7a6a3a" stroke-width="${n(Math.max(0.8, t * scale))}"/>`);
      else if (g.type === 'arc') el.push(`<polyline points="${flatten([{ type: 'arc', c: g.c, r: g.r, a0: g.a0, a1: g.a1 }], 1).map(([x, yy]) => `${n(X(x))},${n(Y(yy))}`).join(' ')}" fill="none" stroke="#e8890c" stroke-width="${n(Math.max(1.2, t * scale * 1.5))}"/>`);
    }
  }
  el.push(`<rect x="${n(X(0))}" y="${n(Y(0))}" width="${n(W * scale)}" height="${n(H * scale)}" rx="${n((layout.panel.radius || 0) * scale)}" fill="#fafafa" stroke="#000" stroke-width="0.5" stroke-opacity="${encP?.path?.length ? 0 : 1}"/>`);
  // slide-in devices' bodies, standing in front of the panel (grey dashes)
  for (const it of layout.items.filter((q) => q.kind === 'device')) {
    const v = (project.bodies || []).find((b) => b.id === it.id);
    if (v) el.push(`<rect x="${n(X(v.rect.x))}" y="${n(Y(v.rect.y))}" width="${n(v.rect.w * scale)}" height="${n(v.rect.h * scale)}" fill="#888" fill-opacity="0.08" stroke="#666" stroke-width="0.3" stroke-dasharray="1.2 0.8"/>`);
  }
  // cut shapes (light) and screw holes (dots)
  for (const c of project.cuts) {
    const s = c.shape;
    if (s.type === 'circle') {
      if (c.kind === 'hole') el.push(`<circle cx="${n(X(s.cx))}" cy="${n(Y(s.cy))}" r="${n(Math.max(0.7, s.r * scale))}" fill="#c00"/>`);
      else el.push(`<circle cx="${n(X(s.cx))}" cy="${n(Y(s.cy))}" r="${n(s.r * scale)}" fill="none" stroke="#999" stroke-width="0.3"/>`);
    } else if (s.type === 'poly') el.push(`<path d="${polyD(s.pts.map(([x, y]) => [X(x), Y(y)]), n)}" fill="none" stroke="#999" stroke-width="0.3"/>`);
    else el.push(`<rect x="${n(X(s.x))}" y="${n(Y(s.y))}" width="${n(s.w * scale)}" height="${n(s.h * scale)}" fill="${c.unverified ? 'url(#hatch)' : 'none'}" stroke="${c.kind === 'slot' ? '#c60' : '#999'}" stroke-width="0.3"/>`);
  }
  // tiles: their real outlines (with joints) and big numbers
  for (const p of project.parts.filter((q) => q.kind === 'tile')) {
    const pts = p.outline.map(([x, y]) => [X(x + p.origin[0]), Y(y + p.origin[1])]);
    el.push(`<path d="${polyD(pts, n)}" fill="none" stroke="#1d4ed8" stroke-width="0.45"/>`);
    if (project.cells.length > 1) el.push(`<text x="${n(X((p.cell.x + p.cell.w / 2)))}" y="${n(Y(p.cell.y + p.cell.h / 2))}" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#1d4ed8" fill-opacity="0.55">${esc(p.id)}</text>`);
    // how the tile lies on the bed: the feed arrow
    el.push(`<text x="${n(X(p.cell.x + p.cell.w / 2))}" y="${n(Y(p.cell.y + p.cell.h / 2) + 6)}" font-size="3.4" text-anchor="middle" fill="#1d4ed8">${p.fit === 'turned' ? '\u2194 feed (turned on the bed)' : p.fit ? '\u2195 feed' : 'TOO BIG'}${p.locked ? ', locked' : ''}</text>`);
  }
  // backer strips (behind) and keys
  for (const p of project.parts.filter((q) => q.kind === 'strip')) {
    const s = p.placed;
    el.push(`<rect x="${n(X(s.x))}" y="${n(Y(s.y))}" width="${n(s.w * scale)}" height="${n(s.h * scale)}" fill="none" stroke="#059669" stroke-width="0.4" stroke-dasharray="1.6 1"/>`);
    el.push(`<text x="${n(X(s.x + s.w / 2))}" y="${n(Y(s.y + s.h / 2) + (s.axis === 'x' ? 0 : -2))}" font-size="3" text-anchor="middle" fill="#059669">${esc(p.id)}</text>`);
  }
  let y = Y(H) + 12;
  const legend = ['Blue: tile outlines and numbers, with the feed arrow (how each tile lies on the bed).', encP?.path?.length ? 'Brown: the frame walls; orange: kerf-bent corners.' : '', (project.bodies || []).length ? 'Grey dashes: device bodies standing in front.' : '', project.parts.some((q) => q.kind === 'strip') ? 'Green dashed: backer strips (behind the panel).' : '', 'Red dots: screw holes.',
    project.cuts.some((c) => c.unverified) ? 'Hatched: dimensions to measure before cutting.' : '', project.cuts.some((c) => c.kind === 'slot') ? 'Orange: slide-in slots.' : ''].filter(Boolean).join(' ');
  // wrapped to about 105 characters a line (3.2 mm text is about 1.7 mm a character)
  const lines = [];
  for (const w of legend.split(' ')) { if (lines.length && (lines.at(-1) + ' ' + w).length <= 105) lines[lines.length - 1] += ' ' + w; else lines.push(w); }
  lines.forEach((ln, i) => el.push(`<text x="${n(M)}" y="${n(y + i * 4.4)}" font-size="3.2" fill="#444">${esc(ln)}</text>`));
  y += 10 + (lines.length - 1) * 4.4;
  // parts list
  el.push(`<text x="${n(M)}" y="${n(y)}" font-size="5" font-weight="700">Parts (${project.parts.reduce((s, p) => s + (p.qty || 1), 0)})</text>`);
  y += 6;
  const cols = [M, M + 22, M + 150, M + 195, M + 215];
  const head = ['Part', 'What', 'Size (mm)', 'Qty', 'Bed'];
  head.forEach((h, i) => el.push(`<text x="${n(cols[i])}" y="${n(y)}" font-size="3.4" font-weight="700">${h}</text>`));
  y += 2;
  el.push(`<line x1="${M}" y1="${n(y)}" x2="${n(PW - M)}" y2="${n(y)}" stroke="#000" stroke-width="0.3"/>`);
  const stepOf = (p) => (p.id.startsWith('EB') ? 0 : p.id.startsWith('E') ? 1 : p.kind === 'tile' || p.kind === 'strip' || p.kind === 'key' ? 2 : p.id.startsWith('W') ? 3 : 2);
  const ordered = [...project.parts].map((p, i) => ({ p, i })).sort((a, b) => stepOf(a.p) - stepOf(b.p) || a.i - b.i).map((q) => q.p);
  for (const p of ordered) {
    y += 5;
    const fit = !p.fit ? 'TOO BIG' : `${p.fit === 'turned' ? 'turned 90' : 'as drawn'}${p.locked ? ', locked' : ''}`;
    [p.id, p.name, `${Math.round(p.size.w)} x ${Math.round(p.size.h)}`, String(p.qty || 1), fit].forEach((v, i) => el.push(`<text x="${n(cols[i])}" y="${n(y)}" font-size="3.4"${i === 4 && !p.fit ? ' fill="#c00"' : ''}>${esc(v)}</text>`));
  }
  y += 10;
  el.push(`<text x="${n(M)}" y="${n(y)}" font-size="5" font-weight="700">Fasteners and supplies</text>`);
  for (const f of project.fasteners) { y += 5; el.push(`<text x="${n(M)}" y="${n(y)}" font-size="3.4">${esc(f.supply ? f.name : `${f.count} x ${f.name}`)} <tspan fill="#666">(${esc(f.why)})</tspan></text>`); }
  if (!project.fasteners.length) { y += 5; el.push(`<text x="${n(M)}" y="${n(y)}" font-size="3.4">None.</text>`); }
  y += 10;
  el.push(`<text x="${n(M)}" y="${n(y)}" font-size="5" font-weight="700">Steps</text>`);
  const enc = layout.enclosure?.enabled ? layout.enclosure : null;
  const ids = (pred) => project.parts.filter(pred).map((p) => p.id);
  const steps = [
    'Check every hatched or "measure" item against your real hardware, and fix the profile with Measure it, before cutting anything.',
    'Cut a test piece first to check the kerf: a joint should press together by hand.',
    ...(enc && enc.bottom === 'base' ? [`Base: glue the base pieces (${ids((p) => p.id.startsWith('EB')).join(', ')}) together over their splice plates, on a flat table.`] : []),
    ...(enc ? [`Walls: bend each kerf-bent strip slowly round its corner (warm or steam the wood if it resists), glue the splice plates across the strip joins, and close the hard corners with their finger joints (${ids((p) => /^E\d/.test(p.id)).join(', ')}).${enc.bottom === 'base' ? ' Stand the walls in the base slots and glue.' : ''}${enc.back === 'brace' ? ' Fit the back brace (EX) into the slots near the walls\' back edges.' : ''}${enc.back === 'ribs' ? ' Set the ribs (ER) into the base and the top lip.' : ''}${enc.tilt ? ` The walls' lower ends are cut on a slant so the panel leans back ${enc.tilt} degrees.` : ''}`] : []),
    `Panel: lay the tiles face down in order (${project.cells.map((c) => c.id).join(', ')}). Match each "joins" arrow to the tile it names; fit the joints, glue or screw any backer strips from behind, tap bowtie keys in with glue.${enc ? ' Slide the panel into the walls: its edge tabs go into the wall slots (and the base).' : ''}`,
    'Mount each device with its screws (see Fasteners). Open-face devices sit behind the panel, screwed through the ears. Slide-in devices go up into their slots from below.',
    ...(wall ? ['Glareshield: fit the fascia and side tabs into the top plate slots and glue; bend kerf strips slowly. Stick the LED strip under the plate, behind the ledge, and pass its wire through the hole. Set the glareshield on the panel\'s top.'] : []),
  ];
  steps.forEach((s, i) => wrapText(`${i + 1}. ${s}`).forEach((line, j) => { y += j ? 4.4 : 5; el.push(`<text x="${n(M + (j ? 4 : 0))}" y="${n(y)}" font-size="3.4">${esc(line)}</text>`); }));
  if (project.warnings.length) {
    y += 10;
    el.push(`<text x="${n(M)}" y="${n(y)}" font-size="5" font-weight="700" fill="#b45309">Warnings (${project.warnings.length})</text>`);
    for (const w of project.warnings) wrapText(w.message).forEach((line, j) => { y += j ? 4.4 : 5; el.push(`<text x="${n(M + (j ? 4 : 0))}" y="${n(y)}" font-size="3.4" fill="#b45309">${esc(line)}</text>`); });
  }
  const PH = Math.max(215.9, y + M);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${n(PW)}mm" height="${n(PH)}mm" viewBox="0 0 ${n(PW)} ${n(PH)}" font-family="sans-serif">`,
    `  <title>${esc(title || layout.name)}: assembly guide</title>`,
    '  <defs><pattern id="hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="#d97706" stroke-width="0.6"/></pattern></defs>',
    `  <rect x="0" y="0" width="${n(PW)}" height="${n(PH)}" fill="#fff"/>`,
    ...el.map((e) => `  ${e}`),
    '</svg>', '',
  ].join('\n');
}
