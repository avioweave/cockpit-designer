// cuts.js - every hole the laser cuts through the panel, gathered from gauges (cutout profiles), devices ("Your
// hardware") and rectangles set to Cut; and the minimum-web check: enough material left between holes, to the
// panel's edges and to tile seams, so the panel doesn't crack. Pure, unit tested.

import { physicalGeometry } from './profiles.js';
import { deviceGeometry } from './hardware.js';
import { shapeGap, edgeGap, lineGap, gapLine, rectOf } from './geom.js';

// [{ item, id, shape, kind: 'cut' | 'hole' | 'slot', label, unverified }]
export function collectCuts(layout, { profiles, devices } = {}) {
  const out = [];
  for (const it of layout.items) {
    if (it.kind === 'gauge' && it.profile && profiles?.byId[it.profile]) {
      const g = physicalGeometry(it, profiles.byId[it.profile]);
      const c = g.cutout;
      out.push({ item: it, id: it.id, kind: 'cut', label: 'cutout', shape: c.shape === 'circle' ? { type: 'circle', cx: c.cx, cy: c.cy, r: c.r } : { type: 'rect', x: c.x, y: c.y, w: c.w, h: c.h, r: c.r } });
      for (const h of g.holes) out.push({ item: it, id: it.id, kind: 'hole', label: 'screw hole', shape: { type: 'circle', cx: h.cx, cy: h.cy, r: h.r } });
    } else if (it.kind === 'device' && devices?.byId[it.device]) {
      const g = deviceGeometry(it, devices.byId[it.device], { web: layout.machine?.web });
      for (const c of g.cuts) out.push({ item: it, id: it.id, kind: c.slot ? 'slot' : 'cut', label: c.label, shape: c.shape, unverified: g.unverified.includes(c.label) || (c.slot && g.unverified.includes('slot depth')) });
      for (const h of g.holes) out.push({ item: it, id: it.id, kind: 'hole', label: 'screw hole', shape: h, unverified: g.unverified.includes('screw holes') });
    } else if (it.kind === 'rect' && it.layer === 'cut') {
      out.push({ item: it, id: it.id, kind: 'cut', label: 'cut rectangle', shape: { type: 'rect', x: it.x, y: it.y, w: it.w, h: it.h, r: it.radius || 0 } });
    }
  }
  return out;
}

// Areas a seam should stay out of: the whole face of each physical item (so no joint hides under a faceplate),
// grown by the web. Screen-only gauges, text and lines don't count (they are only engraved or not there at all).
// (A device's cuts can reach past its face, like the open-face opening's margin: the box covers both.)
export function avoidBoxes(layout, { profiles, devices } = {}) {
  const out = [];
  for (const it of layout.items) {
    if ((it.kind === 'gauge' && it.profile && profiles?.byId[it.profile]) || (it.kind === 'device' && devices?.byId[it.device]) || (it.kind === 'rect' && it.layer === 'cut')) {
      let x0 = it.x, y0 = it.y, x1 = it.x + it.w, y1 = it.y + it.h;
      if (it.kind === 'device') {
        for (const c of deviceGeometry(it, devices.byId[it.device], { web: layout.machine?.web }).cuts) {
          if (c.slot) continue;
          const r = rectOf(c.shape);
          x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
        }
      }
      out.push({ id: it.id, shape: { type: 'rect', x: x0, y: y0, w: x1 - x0, h: y1 - y0 } });
    }
  }
  return out;
}

// The minimum-web check. Returns [{ kind, ids, gap, line: [x1, y1, x2, y2], message }]:
//   kind 'cut-cut'  two holes from different items closer than `web`
//        'cut-edge' a hole closer than `web` to the panel's edge (a slide-in slot may touch the lower edge)
//        'cut-seam' a hole closer than `web` to a tile seam (or crossing it)
//        'overlap'  two faceplates / physical items overlap
export function checkClearance(layout, cuts, { web = 6, seamsX = [], seamsY = [] } = {}) {
  const out = [];
  const panel = { x: 0, y: 0, w: layout.panel.width, h: layout.panel.height };
  const f = (v) => (Math.round(v * 10) / 10).toFixed(1);
  for (let i = 0; i < cuts.length; i++) {
    for (let j = i + 1; j < cuts.length; j++) {
      const a = cuts[i], b = cuts[j];
      if (a.id === b.id) continue;                          // a device's own holes are its maker's business
      const gap = shapeGap(a.shape, b.shape);
      if (gap < web - 1e-6) out.push({ kind: 'cut-cut', ids: [a.id, b.id], gap, line: gapLine(a.shape, b.shape), message: `${a.id} and ${b.id}: only ${f(gap)} mm of material between holes (minimum ${web} mm).` });
    }
    const c = cuts[i];
    const r = rectOf(c.shape);
    let gap = edgeGap(c.shape, panel);
    if (c.kind === 'slot') gap = Math.min(r.x - panel.x, panel.x + panel.w - (r.x + r.w), r.y - panel.y);   // open at the bottom
    if (gap < web - 1e-6) out.push({ kind: 'cut-edge', ids: [c.id], gap, line: edgeLine(r, panel), message: `${c.id}: ${c.label} is ${f(Math.max(0, gap))} mm from the panel edge (minimum ${web} mm).` });
    for (const [axis, list] of [['x', seamsX], ['y', seamsY]]) {
      for (const s of list) {
        const g = lineGap(c.shape, axis, s);
        if (g < web - 1e-6) {
          const line = axis === 'x' ? [s, r.y, s, r.y + r.h] : [r.x, s, r.x + r.w, s];
          out.push({ kind: 'cut-seam', ids: [c.id], gap: g, line, message: g < 0 ? `${c.id}: the seam at ${f(s)} mm cuts through the ${c.label}.` : `${c.id}: ${c.label} is ${f(g)} mm from a seam (minimum ${web} mm).` });
        }
      }
    }
  }
  // physical items whose faces overlap (two faceplates can't share the same spot)
  const phys = layout.items.filter((it) => it.kind === 'device' || (it.kind === 'gauge' && it.profile));
  for (let i = 0; i < phys.length; i++) {
    for (let j = i + 1; j < phys.length; j++) {
      const a = phys[i], b = phys[j];
      const ov = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ov > 1e-6 && oh > 1e-6) out.push({ kind: 'overlap', ids: [a.id, b.id], gap: -Math.min(ov, oh), line: [Math.max(a.x, b.x), Math.max(a.y, b.y), Math.min(a.x + a.w, b.x + b.w), Math.min(a.y + a.h, b.y + b.h)], message: `${a.id} and ${b.id} overlap.` });
    }
  }
  return out;
}

function edgeLine(r, p) {
  const d = [[r.x - p.x, [p.x, r.y + r.h / 2, r.x, r.y + r.h / 2]], [p.x + p.w - (r.x + r.w), [r.x + r.w, r.y + r.h / 2, p.x + p.w, r.y + r.h / 2]],
    [r.y - p.y, [r.x + r.w / 2, p.y, r.x + r.w / 2, r.y]], [p.y + p.h - (r.y + r.h), [r.x + r.w / 2, r.y + r.h, r.x + r.w / 2, p.y + p.h]]];
  return d.sort((a, b) => a[0] - b[0])[0][1];
}
