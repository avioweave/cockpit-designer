// svg-export.js - the laser file: a panel drawing in real units with two layers a laser cutter (for example a
// Glowforge) can tell apart by color.
//
//   CUT     red (#ff0000) hairlines: instrument cutouts, screw holes, rectangles set to "cut", the panel outline
//   ENGRAVE black (#000000): text, lines, rectangles set to "engrave", and (optionally) gauge-face outlines
//
// The SVG's width/height carry the unit (mm or in) and the viewBox uses the same unit, so one user unit = 1 mm (or
// 1 in) and the file opens at true size. Only gauges with a physical profile get cut; the others are listed in
// `warnings` so the page can say so before you download. The output is deterministic (same layout, same bytes),
// which is what the unit tests check.

import { physicalGeometry, buildProfiles } from './profiles.js';
import { trim } from './units.js';
import { deviceGeometry } from './hardware.js';
import { tileCells, tileOutline } from './tiling.js';
import { polyD } from './geom.js';

export const CUT_COLOR = '#ff0000';
export const ENGRAVE_COLOR = '#000000';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// layout: a normalized layout (mm). Options:
//   units: 'mm' | 'in'          faceOutlines: engrave a circle where each gauge face sits
//   profiles: { byId }          (defaults to the standard profiles)
//   title: text for <title>     hairline: cut stroke width in the chosen unit
//   isRound(item): is this gauge round (a circle outline) or rectangular (a box outline)? The page passes the
//                  library's answer (frameOf); the default calls square boxes round.
//   devices: { byId }           "Your hardware" profiles (hardware.js); devices without one are listed in warnings
// Returns { svg, warnings: [{ id, type, reason }], unverified: [{ id, name, what }], counts: { cut, engrave } }.
// A slide-in device's slot is a notch in the panel outline (open at the lower edge), not a separate shape.
export function laserSVG(layout, { units = 'mm', faceOutlines = false, profiles, devices, title, hairline, isRound = (it) => Math.abs(it.w - it.h) < 1e-6 } = {}) {
  const byId = (profiles || buildProfiles()).byId;
  const k = units === 'in' ? 1 / 25.4 : 1;
  const digits = units === 'in' ? 4 : 3;
  const n = (mm) => trim(mm * k, digits);
  const hair = hairline ?? (units === 'in' ? 0.001 : 0.025);
  const W = layout.panel.width, H = layout.panel.height;

  const cut = [], engrave = [], warnings = [], unverified = [], slots = [];
  const circle = (list, id, cx, cy, r, extra = '') => list.push(`<circle id="${esc(id)}" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${extra}/>`);
  const rect = (list, id, x, y, w, h, r = 0, extra = '') =>
    list.push(`<rect id="${esc(id)}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r > 0 ? ` rx="${n(r)}"` : ''}${extra}/>`);
  const rotAttr = (it) => {
    if (!it.rot) return '';
    return ` transform="rotate(${it.rot} ${n(it.x + it.w / 2)} ${n(it.y + it.h / 2)})"`;
  };

  for (const it of layout.items) {
    if (it.kind === 'gauge') {
      const p = it.profile ? byId[it.profile] : null;
      if (p) {
        const g = physicalGeometry(it, p);
        if (g.cutout.shape === 'circle') circle(cut, `${it.id}-cutout`, g.cutout.cx, g.cutout.cy, g.cutout.r);
        else rect(cut, `${it.id}-cutout`, g.cutout.x, g.cutout.y, g.cutout.w, g.cutout.h, g.cutout.r);
        g.holes.forEach((h, i) => circle(cut, `${it.id}-hole-${i + 1}`, h.cx, h.cy, h.r));
        if (faceOutlines) rect(engrave, `${it.id}-bezel`, it.x, it.y, it.w, it.h, 0, ` stroke-width="${n(0.25)}"`);
      } else {
        warnings.push({ id: it.id, type: it.type, reason: it.profile ? `unknown profile "${it.profile}"` : 'no physical profile' });
        if (faceOutlines && isRound(it)) {
          const r = (Math.min(it.w, it.h) / 2) * (100 / 108);      // the cockpit dial face: rim 100 of 108 units
          circle(engrave, `${it.id}-face`, it.x + it.w / 2, it.y + it.h / 2, r, ` stroke-width="${n(0.25)}"`);
        } else if (faceOutlines) {
          rect(engrave, `${it.id}-face`, it.x, it.y, it.w, it.h, 0, ` stroke-width="${n(0.25)}"`);
        }
      }
    } else if (it.kind === 'device') {
      const p = devices?.byId?.[it.device];
      if (!p) { warnings.push({ id: it.id, type: it.device, reason: `unknown device "${it.device}"` }); continue; }
      const g = deviceGeometry(it, p);
      if (g.status === 'estimate') unverified.push({ id: it.id, name: p.name, what: g.unverified });
      let i = 0;
      for (const c of g.cuts) {
        const sh = c.shape;
        if (c.slot) { slots.push({ x: sh.x, w: sh.w, depth: layout.panel.height - sh.y }); continue; }
        i += 1;
        if (sh.type === 'circle') circle(cut, `${it.id}-cut-${i}`, sh.cx, sh.cy, sh.r);
        else if (sh.type === 'poly') cut.push(`<path id="${it.id}-cut-${i}" d="${polyD(sh.pts, n)}"/>`);
        else rect(cut, `${it.id}-cut-${i}`, sh.x, sh.y, sh.w, sh.h, sh.r || 0);
      }
      g.holes.forEach((h, j) => circle(cut, `${it.id}-hole-${j + 1}`, h.cx, h.cy, h.r));
      if (faceOutlines && p.kind !== 'slide-in') rect(engrave, `${it.id}-outline`, it.x, it.y, it.w, it.h, p.outline.r || 0, ` stroke-width="${n(0.25)}"`);
    } else if (it.kind === 'text') {
      if (!it.text.trim()) continue;
      const ax = it.align === 'left' ? it.x : it.align === 'right' ? it.x + it.w : it.x + it.w / 2;
      const anchor = it.align === 'left' ? 'start' : it.align === 'right' ? 'end' : 'middle';
      engrave.push(`<text id="${esc(it.id)}" x="${n(ax)}" y="${n(it.y + it.h / 2)}" font-family="${esc(it.font || 'sans-serif')}" font-size="${n(it.size)}" text-anchor="${anchor}" dominant-baseline="central" fill="${ENGRAVE_COLOR}" stroke="none"${rotAttr(it)}>${esc(it.text)}</text>`);
    } else if (it.kind === 'line') {
      engrave.push(`<line id="${esc(it.id)}" x1="${n(it.x1)}" y1="${n(it.y1)}" x2="${n(it.x2)}" y2="${n(it.y2)}" stroke-width="${n(it.width)}" stroke-linecap="round"/>`);
    } else if (it.kind === 'rect') {
      // a rectangle's box is already turned (rotation swaps its width and height), so no transform is needed
      if (it.layer === 'cut') rect(cut, it.id, it.x, it.y, it.w, it.h, it.radius);
      else rect(engrave, it.id, it.x, it.y, it.w, it.h, it.radius, ` stroke-width="${n(it.width)}"`);
    }
  }
  // the outline last, so the panel drops free only after every inside cut is done
  if (slots.length) cut.push(`<path id="panel-outline" d="${polyD(tileOutline(layout, tileCells(layout, [], [])[0], [], slots), n)}"/>`);
  else rect(cut, 'panel-outline', 0, 0, W, H, layout.panel.radius || 0);

  const name = title || layout.name || 'Panel';
  const indent = (list) => list.map((s) => `    ${s}`).join('\n');
  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${n(W)}${units}" height="${n(H)}${units}" viewBox="0 0 ${n(W)} ${n(H)}">`,
    `  <title>${esc(name)}</title>`,
    `  <desc>AvioWeave Cockpit Designer laser file. Units: ${units === 'in' ? 'inches' : 'millimeters'} (1 user unit = 1 ${units}). Red hairlines = CUT. Black = ENGRAVE. Verify instrument cutouts and screw holes against your parts before cutting.${unverified.length ? ` MEASURE BEFORE CUTTING, these sizes are estimates: ${unverified.map((u) => `${u.id} ${u.name} (${[...new Set(u.what)].join(', ')})`).join('; ')}.` : ''}</desc>`,
    `  <g id="ENGRAVE" fill="none" stroke="${ENGRAVE_COLOR}" stroke-width="${n(0.25)}">`,
    ...(engrave.length ? [indent(engrave)] : []),
    '  </g>',
    `  <g id="CUT" fill="none" stroke="${CUT_COLOR}" stroke-width="${trim(hair, 6)}">`,
    indent(cut),
    '  </g>',
    '</svg>',
    '',
  ].join('\n');
  return { svg, warnings, unverified, counts: { cut: cut.length, engrave: engrave.length } };
}
