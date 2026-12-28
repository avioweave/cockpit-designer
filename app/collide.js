// collide.js - what the devices' bodies run into. A device takes room in three places: its face on the panel, its
// BODY in front of the panel (a slide-in yoke or throttle stands on the table, its full front view covering part
// of the panel above its slot), and its KEEP-OUT behind the panel (the body and cable of a faceplate device). Any
// of those overlapping a gauge, a cutout, another device, the glareshield or the enclosure is an error. Pure, unit
// tested.
//
// Issues: [{ level: 'error' | 'warning', kind, ids, rect: { x, y, w, h } | null, message }]

import { deviceGeometry } from './hardware.js';
import { physicalGeometry } from './profiles.js';
import { rectOf, rectOverlap } from './geom.js';
import { frameBounds, wallsOf } from './enclosure.js';

const INSTRUMENT_DEPTH = 80;     // a round instrument's can behind the panel (estimate; typical 3 1/8 in cans are 3-4 in deep)
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// Every volume a layout's items take, seen from the front: [{ id, kind: 'face' | 'body' | 'keepout' | 'cut' | 'gauge',
//   rect, front: mm in front of the panel, behind: mm behind it, own: the item id }]
export function volumes(layout, { profiles, devices, web = 6 } = {}) {
  const out = [];
  for (const it of layout.items) {
    if (it.kind === 'gauge') {
      const p = it.profile && profiles?.byId[it.profile];
      out.push({ id: it.id, kind: 'gauge', rect: { x: it.x, y: it.y, w: it.w, h: it.h }, front: 8, behind: p ? INSTRUMENT_DEPTH : 0, own: it.id });
      if (p) {
        const g = physicalGeometry(it, p);
        const c = g.cutout;
        out.push({ id: it.id, kind: 'cut', rect: c.shape === 'circle' ? { x: c.cx - c.r, y: c.cy - c.r, w: 2 * c.r, h: 2 * c.r } : { x: c.x, y: c.y, w: c.w, h: c.h }, front: 0, behind: INSTRUMENT_DEPTH, own: it.id });
      }
    } else if (it.kind === 'device') {
      const p = devices?.byId[it.device];
      if (!p) continue;
      const g = deviceGeometry(it, p, { web });
      if (p.kind !== 'slide-in') out.push({ id: it.id, kind: 'face', rect: { x: it.x, y: it.y, w: it.w, h: it.h }, front: g.mount === 'front' || g.mount === 'surface' || g.mount === 'cable' ? 12 : 0, behind: g.mount === 'front' ? 0 : 6, own: it.id });
      for (const c of g.cuts) if (!c.slot) out.push({ id: it.id, kind: 'cut', rect: rectOf(c.shape), front: 0, behind: 0, own: it.id });
      if (g.keepout && p.kind !== 'slide-in') out.push({ id: it.id, kind: 'keepout', rect: rectOf(g.keepout), front: 0, behind: g.keepout.depth, own: it.id, name: p.name });
      // a slide-in device in two parts: what stands on the pilot's side (handle, levers: the whole front view, up to
      // the maker's height) and its housing behind/under the panel (through the slot, no taller than it)
      if (g.body) out.push({ id: it.id, kind: 'body', rect: rectOf(g.body), front: g.body.depthFront, behind: 0, own: it.id, name: p.name, slot: { x: it.x, y: it.y, w: it.w, h: it.h } });
      if (g.housing) out.push({ id: it.id, kind: 'housing', rect: rectOf(g.housing), front: 0, behind: g.housing.depth, own: it.id, name: p.name });
    } else if (it.kind === 'rect' && it.layer === 'cut') {
      out.push({ id: it.id, kind: 'cut', rect: { x: it.x, y: it.y, w: it.w, h: it.h }, front: 0, behind: 0, own: it.id });
    }
  }
  return out;
}

// The collision check. ctx = { profiles, devices, web, thickness, ribs: [x] }
export function collisions(layout, ctx = {}) {
  const vols = volumes(layout, ctx);
  const issues = [];
  const seen = new Set();
  // one issue per pair of things (the first, clearest overlap found); a pair's other overlaps add nothing new
  const add = (level, kind, ids, rect, message) => {
    const key = `${kind}|${[...ids].sort().join(',')}|${/wall|lip|base|brace|rib/.test(message) && ids.includes('enclosure') ? message : ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({ level, kind, ids, rect, message });
  };
  const word = { gauge: 'gauge', cut: 'cutout', face: 'faceplate', keepout: 'body behind the panel', body: 'body on the pilot\'s side', housing: 'housing behind the panel' };
  const movers = vols.filter((v) => v.kind === 'body' || v.kind === 'keepout' || v.kind === 'housing');
  for (const a of movers) {
    for (const b of vols) {
      if (b.own === a.own) continue;
      // a body in front of the panel meets anything there; a keep-out only what is behind the panel too
      const sameSide = (a.front > 0 && b.front > 0) || (a.behind > 0 && b.behind > 0) || b.kind === 'cut' || (a.kind === 'body');
      if (!sameSide) continue;
      if (a.kind === 'keepout' && b.kind === 'gauge' && !(b.behind > 0)) continue;   // a picture-only gauge has nothing behind
      const ov = rectOverlap(a.rect, b.rect);
      if (!ov) continue;
      if (a.kind === 'housing' && b.kind === 'cut') continue;                                  // behind the panel, under it
      if (b.kind === 'body' || b.kind === 'keepout' || b.kind === 'housing') { if (a.own > b.own) continue; }   // report a pair once
      add('error', 'collision', [a.own, b.own], ov, `${a.own} (${a.name}): its ${word[a.kind]} runs into ${b.own}'s ${word[b.kind]} (${f1(ov.w)} x ${f1(ov.h)} mm).`);
    }
  }
  // the glareshield hangs in front of the panel's top: a body in front that reaches up into it collides
  const wall = layout.wall;
  if (wall?.enabled) {
    const xs = wall.points.map((p) => p.x);
    const band = { x: Math.min(...xs), y: 0, w: Math.max(...xs) - Math.min(...xs), h: wall.height };
    const reach = Math.max(...wall.points.map((p) => p.z));
    for (const a of movers.filter((v) => v.kind === 'body')) {
      const ov = rectOverlap(a.rect, band);
      if (ov && a.front > 1) add('error', 'collision', [a.own, 'glareshield'], ov, `${a.own} (${a.name}) reaches up into the glareshield (its top is ${f1(a.rect.y)} mm from the panel's top; the hood hangs ${f1(wall.height)} mm and sticks out ${f1(reach)} mm).`);
    }
  }
  // the enclosure: walls round the panel, the brace and ribs behind it
  const enc = layout.enclosure;
  if (enc?.enabled) {
    const fb = frameBounds(layout, ctx.thickness || 3.175);
    const walls = wallsOf(enc);
    const inner = fb.inner, room = fb.depth;
    for (const a of movers) {
      const r = a.rect;
      const out = [];
      if (r.x < inner.x - 1e-6) out.push('left wall');
      if (r.x + r.w > inner.x + inner.w + 1e-6) out.push('right wall');
      if (walls.top && r.y < inner.y - 1e-6) out.push('top lip');
      if ((walls.bottom || (enc.bottom === 'base' && a.kind === 'keepout')) && a.kind !== 'housing' && r.y + r.h > inner.y + inner.h + 1e-6) out.push(walls.bottom ? 'bottom lip' : 'base');
      for (const w of out) add('error', 'collision', [a.own, 'enclosure'], null, `${a.own} (${a.name}): its ${word[a.kind]} runs into the ${w}.`);
      if (a.behind > room + 1e-6 && enc.back === 'brace') {
        const H = layout.panel.height, braceH = Math.max(20, Math.min(enc.braceH || 60, H - 30));
        const ov = rectOverlap(r, { x: 0, y: 10, w: layout.panel.width, h: braceH });
        if (ov) add('error', 'collision', [a.own, 'enclosure'], ov, `${a.own} (${a.name}) reaches ${f1(a.behind)} mm behind the panel, through the back brace (the walls are ${f1(room)} mm deep).`);
      }
      for (const x of ctx.ribs || []) {
        const t = ctx.thickness || 3.175;
        if (x + t / 2 > r.x && x - t / 2 < r.x + r.w && a.behind > 0) add('error', 'collision', [a.own, 'enclosure'], { x: x - t / 2, y: r.y, w: t, h: r.h }, `${a.own} (${a.name}): a rib at ${f1(x)} mm runs through its ${word[a.kind]}.`);
      }
    }
  }
  return issues;
}

// Ribs where they help: behind each vertical tile seam (stiffening the joint), moved sideways to clear bodies and
// keep-outs, or left out. Returns { xs, skipped: [x] }.
export function placeRibs(layout, ctx = {}) {
  const W = layout.panel.width, t = ctx.thickness || 3.175;
  const blocks = volumes(layout, ctx).filter((v) => (v.kind === 'keepout' || v.kind === 'housing' || (v.kind === 'gauge' && v.behind > 0)) && v.behind > 0).map((v) => [v.rect.x - 4, v.rect.x + v.rect.w + 4]);
  const wanted = (layout.tiling?.seamsX?.length ? layout.tiling.seamsX : [W / 3, (2 * W) / 3]);
  const xs = [], skipped = [];
  for (const s of wanted) {
    let hit = null;
    for (let d = 0; d <= 80 && hit === null; d += 2) for (const x of [s - d - 8, s + d + 8]) {
      if (hit !== null || x < 40 || x > W - 40) continue;
      if (!blocks.some(([a, b]) => x + t / 2 > a && x - t / 2 < b) && xs.every((q) => Math.abs(q - x) > 40)) hit = x;
    }
    if (hit === null) skipped.push(s); else xs.push(Math.round(hit));
  }
  return { xs, skipped };
}
