// hardware.js - "Your hardware": physical devices you lay out on a panel, and what each one needs cut.
//
// A device profile (all lengths in mm, positions measured from the TOP-LEFT corner of the device's front face,
// x to the right, y down; this is also how the "Measure it" form asks for them):
//   {
//     id, name,                                  // generic name (no brands in the page)
//     kind: 'faceplate' | 'slide-in',
//     outline: { w, h, r, src },                 // the front face (faceplate) or the part that slides in
//     holes:   { d, positions: [[x, y], ...], screw, src },
//     mounts:  { front: Mount, behind: Mount },  // faceplate devices: which way it is fitted (below)
//     slot:    { width, depth, clearance, src }, // slide-in devices: a U open at the panel's lower edge
//     keepout: { w, h, depth, src },             // room the body and cables need behind the panel
//     sources: { key: { kind: 'measured' | 'published' | 'estimate', title, url, note } },
//   }
//   Mount = { label, openings: [{ shape: 'rect' | 'circle', x, y, w, h, r | cx, cy, d, label, src }], holeD, ears }
//     open   = "open face with screw ears": the faceplate sits BEHIND the panel and one big opening shows its whole
//              face (every button, knob and screen reachable); round ears stick into the opening at each screw,
//              each with the screw hole at its center (how the owner's own dashboard is built)
//     front  = the faceplate sits in FRONT of the panel; the body pokes through one big opening
//     behind = the faceplate sits BEHIND the panel; a window for the screen and holes for knobs and buttons
//     surface = screwed onto the panel's face (nothing cut but screw holes)
//   holeD (optional) = the panel's screw hole for this mount when it differs from holes.d
//   body (slide-in devices): { w, h, depthFront, depthBehind, src }: the device's overall size, standing on the
//     surface the panel stands on; drawn over the panel face so you can see what it covers
// Every number points at a source (`src`). A device is only as trustworthy as its least-sure number: anything
// resting on an estimate is drawn hatched with a "MEASURE" badge and the laser export warns about it.

import { r3, arcPts, cleanPoly } from './geom.js';

export const SOURCE_KINDS = ['measured', 'published', 'estimate'];
export const KIND_LABEL = { measured: 'measured by owner', published: 'maker\'s published data', estimate: 'estimate, measure before cutting' };

const TPL_FIP = 'https://web.archive.org/web/2015/http://www.saitek.com/manuals/PZ46_TEMPLATE_1%20-%20May09.pdf';
const TPL_RADIO = 'https://web.archive.org/web/2015/http://www.saitek.com/manuals/PZ69_TEMPLATE_1%20-%20May09.pdf';
const ARTICLE = 'https://support.logi.com/hc/en-us/articles/360023177074-Construction-dimensions-for-Flight-Panels';

const S = {
  tplFip: { kind: 'published', title: 'Maker\'s published mounting template, instrument panel, May 2009 v1 (1:1, labeled dimensions)', url: TPL_FIP },
  tplFipTraced: { kind: 'published', title: 'Maker\'s published mounting template, instrument panel (1:1 drawing; positions traced from it, about +-0.3 mm)', url: TPL_FIP },
  tplRadio: { kind: 'published', title: 'Maker\'s published mounting template, radio panel, May 2009 v1 (1:1, labeled dimensions)', url: TPL_RADIO },
  tplRadioTraced: { kind: 'published', title: 'Maker\'s published mounting template, radio panel (1:1 drawing; positions traced from it, about +-0.3 mm)', url: TPL_RADIO },
  sameMount: { kind: 'published', title: 'Maker\'s support article: the radio panel\'s mounting dimensions also apply to the autopilot and switch panels', url: ARTICLE },
  specLong: { kind: 'published', title: 'Maker\'s technical specifications: 282 x 84 mm front, depth 55-63 mm', url: 'https://support.logi.com/hc/en-us/articles/360023303134-Flight-Multi-Panel-Technical-Specifications' },
  specYoke: { kind: 'published', title: 'Maker\'s product page: yoke base 273 mm wide, 410 mm deep, 208 mm high', url: 'https://flyhoneycomb.com/products/alpha-flight-controls' },
  specQuad: { kind: 'published', title: 'Maker\'s product page: quadrant 273 mm wide, 382 mm deep, 198 mm high', url: 'https://eu.flyhoneycomb.com/fr/products/bravo-throttle-quadrant' },
  est: { kind: 'estimate', title: 'Estimate: no published dimension found. Measure before cutting.' },
  estRetail: { kind: 'estimate', title: 'Estimate from a retail listing (225 x 185 x 170 mm). Measure before cutting.', url: 'https://www.redcorp.com/en/product/game-controller/logitech/g-saitek-pro-flight-x56-rhino-945-000059/31907734' },
  tplKnob: { kind: 'published', title: 'Maker\'s dimension drawing, single knob controller (V100, 2019): four 3.00 mm holes 15.57 x 54.88 mm apart on a 61.38 mm base; body 22.25 mm wide, 54.85 mm tall with the knobs; screw-mount to a wooden panel (4 x M2.9 x 9.5 screws supplied). The panel gets 2.4 mm pilot holes for those self-tapping screws.', url: 'https://docs.siminnovations.com/knobster/mounting' },
  tplKnobTraced: { kind: 'published', title: 'Maker\'s dimension drawing, single knob controller: base flange width (24.1 mm) scaled from the drawing against its labeled sizes (about +-0.5 mm)', url: 'https://docs.siminnovations.com/knobster/dimensions.pdf' },
};

// Ear settings for the "open face with screw ears" mount: the screw hole (M4 clearance 4.5 mm), the margin
// around the face, and the ear radius: 2.5 x the hole radius, but never less than the hole radius plus the
// minimum web, so the ring of material around each screw is at least one web wide.
export const EAR_DEFAULTS = { hole: 4.5, margin: 1, r: null };
export function earRadius(ears = {}, web = 6) {
  const hole = ears.hole || EAR_DEFAULTS.hole;
  const auto = Math.max(2.5 * (hole / 2), hole / 2 + web);
  return ears.r ? Math.max(ears.r, hole / 2 + web) : auto;
}

// The opening for the "open face with screw ears" mount, in face coordinates: the face rectangle grown by
// `margin`, with a round ear reaching into it at each screw. Where a screw is near the opening's edge the ear is a
// circle cut off by the edge; farther in, a rounded tongue from the nearest edge. Returns { pts (one closed
// outline, clockwise, y down), ears: [{ cx, cy, r }], problems }.
export function earOpening(fw, fh, centers, R, margin = 1, step = 1) {
  const x0 = -margin, y0 = -margin, x1 = fw + margin, y1 = fh + margin, W = x1 - x0, H = y1 - y0, P = 2 * (W + H);
  const at = (s) => {
    s = ((s % P) + P) % P;
    if (s <= W) return [x0 + s, y0];
    if (s <= W + H) return [x1, y0 + (s - W)];
    if (s <= 2 * W + H) return [x1 - (s - W - H), y1];
    return [x0, y1 - (s - 2 * W - H)];
  };
  const inside = ([x, y]) => x > x0 + 1e-9 && x < x1 - 1e-9 && y > y0 + 1e-9 && y < y1 - 1e-9;
  const depth = ([x, y]) => Math.min(x - x0, x1 - x, y - y0, y1 - y);
  const problems = [];
  const intervals = [];
  for (const [cx, cy] of centers) {
    const d = { top: cy - y0, right: x1 - cx, bottom: y1 - cy, left: cx - x0 };
    const near = Object.entries(d).sort((a, b) => a[1] - b[1])[0];
    if (near[1] < 0) { problems.push(`a screw at ${r3(cx)}, ${r3(cy)} is outside the opening`); continue; }
    if (near[1] > R) {
      // a tongue from the nearest edge: along the edge, straight in, round the far side, straight out
      const e = near[0];
      const sc = e === 'top' ? cx - x0 : e === 'right' ? W + (cy - y0) : e === 'bottom' ? W + H + (x1 - cx) : 2 * W + H + (y1 - cy);
      const a = at(sc - R), b = at(sc + R);
      const tx = (b[0] - a[0]) / (2 * R), ty = (b[1] - a[1]) / (2 * R);       // travel direction along the edge
      const c0 = [cx - tx * R, cy - ty * R], c1 = [cx + tx * R, cy + ty * R];
      const a0 = Math.atan2(-ty, -tx);
      // go round through the inward side: inward normal of a clockwise (y down) outline is (-ty, tx)
      const nIn = [-ty, tx], mid = Math.atan2(nIn[1], nIn[0]);
      let sweep = mid - a0; while (sweep <= -Math.PI) sweep += 2 * Math.PI; while (sweep > Math.PI) sweep -= 2 * Math.PI;
      const arc = arcPts(cx, cy, R, a0, a0 + 2 * sweep, step);
      intervals.push({ s0: sc - R, s1: sc + R, pts: [a, c0, ...arc.slice(1, -1), c1, b], c: [cx, cy] });
      continue;
    }
    // the circle crosses the outline: find where, keep the arc that runs inside the opening
    const hits = [];
    const edge = (fixed, isX, lo, hi, toS) => {
      const dd = isX ? fixed - cx : fixed - cy;
      if (Math.abs(dd) >= R) return;
      const h = Math.sqrt(R * R - dd * dd);
      for (const v of [(isX ? cy : cx) - h, (isX ? cy : cx) + h]) if (v >= lo - 1e-9 && v <= hi + 1e-9) hits.push(toS(v));
    };
    edge(y0, false, x0, x1, (x) => x - x0);
    edge(x1, true, y0, y1, (y) => W + (y - y0));
    edge(y1, false, x0, x1, (x) => W + H + (x1 - x));
    edge(x0, true, y0, y1, (y) => 2 * W + H + (y1 - y));
    const ss = [...new Set(hits.map((v) => Math.round(v * 1e6) / 1e6))].sort((a, b) => a - b);
    if (ss.length < 2) { problems.push(`an ear at ${r3(cx)}, ${r3(cy)} does not meet the opening's edge`); continue; }
    // the boundary between consecutive hits is either inside the circle or outside; drop the longest outside gap
    let best = -1, bi = -1;
    for (let i = 0; i < ss.length; i++) {
      const a = ss[i], b = i + 1 < ss.length ? ss[i + 1] : ss[0] + P;
      const m = at((a + b) / 2);
      if (Math.hypot(m[0] - cx, m[1] - cy) > R && b - a > best) { best = b - a; bi = i; }
    }
    const sOut = ss[bi], sIn = bi + 1 < ss.length ? ss[bi + 1] : ss[0] + P;     // the ear covers sIn .. sOut + P
    const pIn = at(sIn), pOut = at(sOut);
    const aIn = Math.atan2(pIn[1] - cy, pIn[0] - cx), aOut = Math.atan2(pOut[1] - cy, pOut[0] - cx);
    let ccw = aOut - aIn; while (ccw < 0) ccw += 2 * Math.PI;
    const cands = [aIn + ccw, aIn + ccw - 2 * Math.PI];
    const pick = cands.map((a1) => ({ a1, m: [cx + R * Math.cos((aIn + a1) / 2), cy + R * Math.sin((aIn + a1) / 2)] }))
      .filter((c) => inside(c.m)).sort((p, q) => depth(q.m) - depth(p.m))[0];
    if (!pick) { problems.push(`an ear at ${r3(cx)}, ${r3(cy)} fills the opening`); continue; }
    const arc = arcPts(cx, cy, R, aIn, pick.a1, step);
    intervals.push({ s0: sIn, s1: sOut + (sOut < sIn ? P : 0), pts: [pIn, ...arc.slice(1, -1), pOut], c: [cx, cy] });
  }
  // walk the outline clockwise from a spot no ear covers, replacing each covered stretch with its ear
  const covered = (s) => intervals.some((iv) => { const q = ((s - iv.s0) % P + P) % P; return q > 1e-9 && q < iv.s1 - iv.s0 - 1e-9; });
  let start = 0;
  for (const s of [W / 2, W + H / 2, W + H + W / 2, 2 * W + H + H / 2, 0, W, W + H, 2 * W + H]) if (!covered(s)) { start = s; break; }
  const rel = (s) => ((s - start) % P + P) % P;
  const ivs = intervals.map((iv) => ({ ...iv, r0: rel(iv.s0), r1: rel(iv.s0) + (iv.s1 - iv.s0) })).sort((a, b) => a.r0 - b.r0);
  for (let i = 1; i < ivs.length; i++) if (ivs[i].r0 < ivs[i - 1].r1 - 1e-6) problems.push('two ears overlap: use a smaller ear radius');
  const corners = [W, W + H, 2 * W + H, P].map((s) => rel(s)).sort((a, b) => a - b);
  const pts = [at(start)];
  let cur = 0;
  for (const iv of ivs) {
    for (const c of corners) if (c > cur + 1e-9 && c < iv.r0 - 1e-9) pts.push(at(start + c));
    pts.push(...iv.pts);
    cur = iv.r1;
  }
  for (const c of corners) if (c > cur + 1e-9 && c < P - 1e-9) pts.push(at(start + c));
  return { pts: cleanPoly(pts), ears: intervals.map((iv) => ({ cx: iv.c[0], cy: iv.c[1], r: R })), problems };
}

// Holes on a rectangle centered in a w x h face, sx apart across and sy apart down.
const centeredHoles = (w, h, sx, sy) => {
  const x0 = r3((w - sx) / 2), y0 = r3((h - sy) / 2);
  return [[x0, y0], [r3(x0 + sx), y0], [r3(x0 + sx), r3(y0 + sy)], [x0, r3(y0 + sy)]];
};

// The long panels share one mounting pattern (template + maker's note): four M4 holes 274 x 76 mm apart, and a
// rear body 261 mm wide and 79 mm high (front and side views of the radio template).
const longPanel = (id, name, repo, outline, extra = {}) => ({
  id, name, repo, kind: 'faceplate',
  outline,
  holes: { d: 4.5, positions: centeredHoles(outline.w, outline.h, 274, 76), screw: 'M4 pan head', src: extra.holeSrc || 'sameMount' },
  mounts: {
    open: { label: 'Open face with screw ears (behind the panel, everything reachable)', openings: [], ears: true },
    front: {
      label: 'Faceplate in front of the panel (body through one opening)',
      openings: [{ shape: 'rect', x: r3((outline.w - 262) / 2), y: r3((outline.h - 80) / 2), w: 262, h: 80, r: 2, label: 'rear body 261 x 79 (+1 mm clearance)', src: 'tplBody' }],
    },
    ...(extra.behind ? { behind: extra.behind } : {}),
  },
  keepout: { w: 262, h: 80, depth: 100, src: 'estKeepLong' },
  sources: { ...pick(['sameMount', 'specLong', 'est', 'tplRadio', 'tplRadioTraced']), tplBody: { kind: 'published', title: 'Maker\'s published mounting template, radio panel: rear body 261 mm wide (front view), 79 mm high (side view)', url: TPL_RADIO }, estKeepLong: { kind: 'estimate', title: 'Keep-out: the 261 x 79 mm body, 63 mm deep (maker\'s spec) plus about 40 mm for the USB plug and cable bend (estimate).' } },
});
function pick(keys) { return Object.fromEntries(keys.map((k) => [k, S[k]])); }

// Openings for a faceplate fitted BEHIND the panel: a window for each display, round holes for knobs (knob + 2 mm),
// and openings for buttons (button + 1 mm all round).
const win = (x, y, w, h, label, src) => ({ shape: 'rect', x: r3(x), y: r3(y), w: r3(w), h: r3(h), r: 1, label, src });
const knob = (cx, cy, d, label, src) => ({ shape: 'circle', cx: r3(cx), cy: r3(cy), d: r3(d + 2), label, src });
const btn = (x, y, w, h, label, src) => win(x - 1, y - 1, w + 2, h + 2, label, src);

export const DEVICE_PROFILES = [
  {
    id: 'instrument-display', name: 'Instrument display panel', repo: 'avioweave-instrument-panel', kind: 'faceplate',
    // Front face 94 x 85 mm on the 1:1 template (the spec page says 94 x 84). Holes 85 x 76 mm apart, 4.5 mm, M4.
    outline: { w: 94, h: 85, r: 5, src: 'tplFipTraced' },
    holes: { d: 4.5, positions: centeredHoles(94, 85, 85, 76), screw: 'M4 pan head, plastic washers', src: 'tplFip' },
    mounts: {
      open: { label: 'Open face with screw ears (behind the panel, everything reachable)', openings: [], ears: true },
      front: {
        label: 'Faceplate in front of the panel (body through one opening)',
        openings: [
          // rear body 73 x 57 (labeled), centered across, top edge 7.56 mm below the top hole line (traced)
          { shape: 'rect', x: 10.5, y: 12, w: 73, h: 57, r: 2, label: 'rear body 73 x 57', src: 'tplFip' },
          // two hinge blocks of the folding stand stick out at the bottom of the back: clearance, not labeled
          { shape: 'rect', x: 12.5, y: 75, w: 14.5, h: 8, r: 1, label: 'stand hinge clearance', src: 'est' },
          { shape: 'rect', x: 67.2, y: 75, w: 14.5, h: 8, r: 1, label: 'stand hinge clearance', src: 'est' },
        ],
      },
      behind: {
        label: 'Faceplate behind the panel (window and button holes)',
        openings: [
          win(17.02, 10.41, 69.72, 52.26, 'screen window', 'tplFipTraced'),
          ...[10.67, 20.07, 29.6, 38.99, 48.51, 58.04].map((y, i) => btn(2.54, y, 10.66, 4.7, `button ${i + 1}`, 'tplFipTraced')),
          knob(32, 76.45, 9.4, 'left knob', 'tplFipTraced'),
          knob(72, 76.45, 9.4, 'right knob', 'tplFipTraced'),
          btn(46.86, 72.26, 10.29, 8.38, 'page up / down buttons', 'tplFipTraced'),
        ],
      },
    },
    keepout: { w: 73, h: 57, depth: 26 + 40, src: 'estKeep' },
    sources: { ...pick(['tplFip', 'tplFipTraced', 'est']), estKeep: { kind: 'estimate', title: 'Keep-out: 73 x 57 mm body (template), 26 mm deep (spec) plus 40 mm for the USB plug and cable bend (estimate).' } },
  },
  longPanel('radio-panel', 'Radio panel', 'avioweave-radio-panel', { w: 283, h: 85.1, r: 5, src: 'tplRadioTraced' }, {
    holeSrc: 'tplRadio',
    behind: {
      label: 'Faceplate behind the panel (windows, knob and button holes)',
      openings: [
        btn(15.24, 20.96, 18.2, 10.16, 'upper mode button', 'tplRadioTraced'),
        btn(15.24, 56.95, 18.2, 10.16, 'lower mode button', 'tplRadioTraced'),
        knob(53.55, 25.93, 19.47, 'upper selector', 'tplRadioTraced'),
        knob(53.55, 62.13, 19.47, 'lower selector', 'tplRadioTraced'),
        win(76.63, 16.51, 75.94, 19.05, 'upper active window', 'tplRadioTraced'),
        win(161.5, 16.51, 74.94, 19.05, 'upper standby window', 'tplRadioTraced'),
        win(76.63, 52.5, 75.94, 19.05, 'lower active window', 'tplRadioTraced'),
        win(161.5, 52.5, 74.94, 19.05, 'lower standby window', 'tplRadioTraced'),
        knob(253.6, 23.6, 15.9, 'upper tuning knob', 'tplRadioTraced'),
        knob(253.6, 61.7, 15.9, 'lower tuning knob', 'tplRadioTraced'),
      ],
    },
  }),
  longPanel('autopilot-panel', 'Autopilot panel', 'avioweave-multi-panel', { w: 282, h: 84, r: 5, src: 'specLong' }),
  longPanel('switch-panel', 'Switch panel', 'avioweave-switch-panel', { w: 282, h: 84, r: 5, src: 'specLong' }),
  {
    id: 'throttle-quadrant', name: 'Throttle quadrant', repo: 'avioweave-throttle-quadrant', kind: 'slide-in',
    outline: { w: 273, h: 160, r: 0, src: 'specQuad' },
    slot: { width: 273, depth: 160, clearance: 3, src: 'estSlot' },
    keepout: { w: 273, h: 198, depth: 382, src: 'specQuad' },
    // overall 273 x 198 mm from the front, 382 mm deep (maker). The housing slides in through the slot and sits
    // behind/under the panel; only the levers reach out on the pilot's side. The split is an estimate.
    body: { w: 273, h: 198, depthFront: 92, depthBehind: 290, src: 'specQuad', splitSrc: 'estSplit', placeSrc: 'estPlace', art: 'quadrant' },
    holes: { d: 0, positions: [], src: 'specQuad' },
    sources: { ...pick(['specQuad', 'estPlace']), estSlot: { kind: 'estimate', title: 'Slot: 273 mm width is the maker\'s overall width; how deep the slot must reach up the panel (160 mm used) is an estimate. Measure before cutting.' } },
  },
  {
    id: 'yoke', name: 'Yoke', repo: 'avioweave-yoke', kind: 'slide-in',
    outline: { w: 273, h: 150, r: 0, src: 'specYoke' },
    slot: { width: 273, depth: 150, clearance: 3, src: 'estSlot' },
    keepout: { w: 273, h: 208, depth: 410, src: 'specYoke' },
    // 410 mm deep overall (maker): housing behind/under the panel, the shaft and handle out on the pilot's side
    body: { w: 273, h: 208, depthFront: 140, depthBehind: 270, src: 'specYoke', splitSrc: 'estSplit', placeSrc: 'estPlace', art: 'yoke' },
    holes: { d: 0, positions: [], src: 'specYoke' },
    sources: { ...pick(['specYoke', 'estPlace']), estSlot: { kind: 'estimate', title: 'Slot: 273 mm width is the maker\'s overall base width; the slot depth (150 mm used) is an estimate. Measure before cutting.' } },
  },
  {
    id: 'hotas-throttle', name: 'HOTAS throttle', repo: 'avioweave-hotas', kind: 'slide-in',
    outline: { w: 225, h: 120, r: 0, src: 'estRetail' },
    slot: { width: 225, depth: 120, clearance: 3, src: 'estRetail' },
    keepout: { w: 225, h: 170, depth: 185, src: 'estRetail' },
    body: { w: 225, h: 170, depthFront: 95, depthBehind: 90, src: 'estRetail', splitSrc: 'estSplit', placeSrc: 'estPlace', art: 'hotas' },
    holes: { d: 0, positions: [], src: 'estRetail' },
    sources: pick(['estRetail', 'estPlace']),
  },
  {
    id: 'single-knob', name: 'Single knob controller', repo: 'avioweave-knob', kind: 'faceplate',
    // the base flange seen from the front, long side up: 24.1 x 61.38 mm; holes 15.57 x 54.88 mm apart
    outline: { w: 24.1, h: 61.38, r: 2, src: 'tplKnobTraced' },
    holes: { d: 2.4, positions: centeredHoles(24.1, 61.38, 15.57, 54.88), screw: 'M2.9 x 9.5 self-tapping (supplied)', src: 'tplKnob' },
    mounts: {
      surface: { label: 'Screwed onto the panel face (USB cable along the front)', openings: [] },
      cable: { label: 'Screwed onto the face, USB cable through the panel', openings: [{ shape: 'rect', x: 4, y: 52, w: 16.1, h: 12, r: 2, label: 'USB-C plug and cable hole', src: 'estKnobUsb' }] },
      behind: {
        label: 'Behind the panel, knobs through one hole',
        holeD: 3.2,
        openings: [{ shape: 'circle', cx: 12.05, cy: 18, d: 24, label: 'knob hole (knobs about 20 mm across + 2 mm)', src: 'estKnobHole' }],
      },
    },
    defaultMount: 'surface',
    keepout: { w: 24.1, h: 61.38, depth: 60, src: 'estKnobKeep' },
    sources: {
      ...pick(['tplKnob', 'tplKnobTraced']),
      estKnobUsb: { kind: 'estimate', title: 'USB-C plug position at the end of the body, from the drawing\'s side view; hole size an estimate. Measure before cutting.' },
      estKnobHole: { kind: 'estimate', title: 'Knob stack position and diameter (about 20 mm) are not labeled on the drawing: estimates. Measure before cutting.' },
      estKnobKeep: { kind: 'estimate', title: 'Keep-out behind the panel: screw tips, or the body (about 20 mm) plus a USB-C plug and cable bend when fitted behind (estimate).' },
    },
  },
];
S.estSplit = { kind: 'estimate', title: 'How much of the overall depth is housing behind the panel and how much (handle or levers) reaches out on the pilot\'s side, and that the housing is no taller than the slot: estimates. Measure before cutting.' };
S.estPlace = { kind: 'estimate', title: 'Assumed: the device stands on the same surface as the panel\'s lower edge, centered on its slot. Its height above the slot is the maker\'s overall height.' };
for (const p of DEVICE_PROFILES) {
  if (p.sources.estPlace === undefined && p.body) p.sources.estPlace = S.estPlace;
  if (p.body?.splitSrc && !p.sources[p.body.splitSrc]) p.sources[p.body.splitSrc] = S[p.body.splitSrc];
}

const RANK = { measured: 0, published: 1, estimate: 2 };

// Default mount for a device: slide-ins slide in; faceplates use their own default, else the open face with ears
// when they have it (how the owner builds), else in front.
export const defaultMount = (p) => (p.kind === 'slide-in' ? 'slide' : p.defaultMount && p.mounts?.[p.defaultMount] ? p.defaultMount : p.mounts?.open ? 'open' : Object.keys(p.mounts || {})[0] || 'front');
export const mountsOf = (p) => (p.kind === 'slide-in' ? ['slide'] : Object.keys(p.mounts || {}));
export const MOUNT_LABEL = {
  slide: 'Slides in from the panel\'s lower edge', open: 'Open face with screw ears', front: 'Faceplate in front of the panel',
  behind: 'Faceplate behind the panel (individual holes)', surface: 'Screwed onto the panel face', cable: 'On the face, cable through the panel',
};

// The size of the device item on the panel: the outline (for slide-ins, the slot plus clearance on both sides).
export function deviceSize(p) {
  if (p.kind === 'slide-in') return { w: r3(p.slot.width + 2 * p.slot.clearance), h: r3(p.slot.depth) };
  return { w: p.outline.w, h: p.outline.h };
}

// Which sources a mount relies on, and the least-sure kind among them.
export function sourcesUsed(p, mount = defaultMount(p)) {
  const keys = new Set();
  const add = (k) => { if (k) keys.add(k); };
  add(p.outline?.src);
  if (p.holes?.positions?.length) add(p.holes.src);
  if (p.kind === 'slide-in') { add(p.slot?.src); add(p.body?.placeSrc); }
  else for (const o of p.mounts?.[mount]?.openings || []) add(o.src);
  return [...keys].map((k) => ({ key: k, ...(p.sources?.[k] || { kind: 'estimate', title: `missing source "${k}"` }) }));
}

export function statusOf(p, mount) {
  const used = sourcesUsed(p, mount);
  return used.reduce((w, s) => (RANK[s.kind] > RANK[w] ? s.kind : w), 'measured');
}
export const isVerified = (p, mount) => statusOf(p, mount) !== 'estimate';

// Turn a point/shape given in device-face coordinates into panel coordinates for an item (x, y, w, h, rot).
// rot 0/90/180/270 clockwise; (w, h) of the item are already swapped for 90/270.
function placer(item, p) {
  const fw = p.kind === 'slide-in' ? item.w : p.outline.w, fh = p.kind === 'slide-in' ? item.h : p.outline.h;
  const q = ((item.rot || 0) / 90) % 4;
  return (x, y) => {
    let u = x, v = y;
    if (q === 1) [u, v] = [fh - y, x];
    else if (q === 2) [u, v] = [fw - x, fh - y];
    else if (q === 3) [u, v] = [y, fw - x];
    return [item.x + u, item.y + v];
  };
}

function placeRect(item, p, o) {
  const at = placer(item, p);
  const [ax, ay] = at(o.x, o.y), [bx, by] = at(o.x + o.w, o.y + o.h);
  return { type: 'rect', x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), r: o.r || 0 };
}

// Everything a device needs from the panel, in panel coordinates:
//   { cuts: [{ shape, label, src }], holes: [circle], slot: { x, w, depth } | null, outline: rect, keepout: rect,
//     status, unverified: [labels] }
//   ears (open mount): [{ cx, cy, r }]; body (slide-ins): the device's whole front view on the panel, a rect.
//   opts.web: the minimum web (ear radius floor), opts.panelH: the panel's height (where the device stands).
export function deviceGeometry(item, p, { web = 6 } = {}) {
  const mount = p.kind === 'slide-in' ? 'slide' : (p.mounts?.[item.mount] ? item.mount : defaultMount(p));
  const status = statusOf(p, mount);
  const outline = { type: 'rect', x: item.x, y: item.y, w: item.w, h: item.h, r: p.outline?.r || 0 };
  const out = { outline, cuts: [], holes: [], slot: null, keepout: null, body: null, ears: [], status, mount, unverified: [], problems: [] };
  const flag = (src, label) => { if ((p.sources?.[src]?.kind || 'estimate') === 'estimate' && !out.unverified.includes(label)) out.unverified.push(label); };
  if (p.kind === 'slide-in') {
    out.slot = { x: item.x, w: item.w, depth: item.h, y: item.y };
    out.cuts.push({ shape: { type: 'rect', x: item.x, y: item.y, w: item.w, h: item.h, r: 0 }, label: `${p.name} slot`, src: p.slot.src, slot: true });
    flag(p.slot.src, 'slot depth');
  } else if (p.mounts?.[mount]?.ears) {
    const e = { ...EAR_DEFAULTS, ...(item.ears || {}) };
    const R = earRadius(e, web);
    const op = earOpening(p.outline.w, p.outline.h, p.holes?.positions || [], R, e.margin);
    const at = placer(item, p);
    out.cuts.push({ shape: { type: 'poly', pts: op.pts.map(([x, y]) => at(x, y)) }, label: 'open face with screw ears', src: p.outline.src, ears: true });
    for (const ear of op.ears) { const [cx, cy] = at(ear.cx, ear.cy); out.ears.push({ cx, cy, r: R }); out.holes.push({ type: 'circle', cx, cy, r: e.hole / 2 }); }
    out.problems.push(...op.problems);
    flag(p.outline?.src, 'outline'); if (p.holes?.positions?.length) flag(p.holes.src, 'screw holes');
  } else {
    for (const o of p.mounts?.[mount]?.openings || []) {
      const shape = o.shape === 'circle'
        ? (() => { const [cx, cy] = placer(item, p)(o.cx, o.cy); return { type: 'circle', cx, cy, r: o.d / 2 }; })()
        : placeRect(item, p, o);
      out.cuts.push({ shape, label: o.label, src: o.src });
      flag(o.src, o.label);
    }
    const at = placer(item, p);
    for (const [x, y] of p.holes?.positions || []) {
      const [cx, cy] = at(x, y);
      out.holes.push({ type: 'circle', cx, cy, r: (p.mounts?.[mount]?.holeD || p.holes.d) / 2 });
    }
    if (p.holes?.positions?.length) flag(p.holes.src, 'screw holes');
  }
  flag(p.outline?.src, 'outline');
  const k = p.keepout;
  if (k) {
    const odd = ((item.rot || 0) / 90) % 2 === 1;
    const [kw, kh] = odd ? [k.h, k.w] : [k.w, k.h];
    out.keepout = { type: 'rect', x: item.x + item.w / 2 - kw / 2, y: p.kind === 'slide-in' ? item.y + item.h - kh : item.y + item.h / 2 - kh / 2, w: kw, h: kh, depth: k.depth };
    if (p.kind === 'slide-in') out.keepout.depth = p.body?.depthBehind ?? k.depth;
    // only the part of the device behind the panel: a surface-mounted knob keeps a thin box, open faces the body
    if (p.kind !== 'slide-in' && mount === 'surface') out.keepout.depth = Math.min(out.keepout.depth, 10);
  }
  if (p.kind === 'slide-in') {
    const b = p.body || { w: k?.w || item.w, h: k?.h || item.h, depthFront: 100, depthBehind: k?.depth || 100, src: p.slot.src };
    const bottom = item.y + item.h;                  // the slot reaches the panel's lower edge: the device stands there
    out.body = { type: 'rect', x: item.x + item.w / 2 - b.w / 2, y: bottom - b.h, w: b.w, h: b.h, depthFront: b.depthFront, depthBehind: b.depthBehind, src: b.src, art: b.art, estimate: (p.sources?.[b.src]?.kind || 'estimate') === 'estimate' };
    // the housing: the part behind/under the panel. It passes through the slot, so it is no taller than the slot
    // opening (less the clearance) and no wider than the body; it stands on the table at the panel's lower edge.
    const hh = Math.min(b.h, Math.max(10, item.h - (p.slot?.clearance || 0)));
    out.housing = { type: 'rect', x: out.body.x, y: bottom - hh, w: b.w, h: hh, depth: b.depthBehind, src: b.splitSrc || b.src };
    if (b.splitSrc) flag(b.splitSrc, 'front and back split');
  }
  return out;
}

// ---- profiles you measure yourself ("Measure it" form) and the my-panels.json format

// Check a device profile (yours or ours). Returns plain problems; empty = fine.
export function deviceProblems(p) {
  const out = [];
  const pos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!p || typeof p !== 'object') return ['a device must be an object'];
  if (typeof p.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(p.id)) out.push('id: lowercase letters, digits and dashes');
  if (typeof p.name !== 'string' || !p.name.trim()) out.push('name: a short description');
  if (!['faceplate', 'slide-in'].includes(p.kind)) out.push('kind: "faceplate" or "slide-in"');
  if (!p.outline || !pos(p.outline.w) || !pos(p.outline.h)) out.push('outline: width and height above zero');
  if (p.holes?.positions && !p.holes.positions.every((q) => Array.isArray(q) && q.length === 2 && q.every(num))) out.push('holes.positions: a list of [x, y] pairs');
  if (p.holes?.positions?.length && !pos(p.holes.d)) out.push('holes.d: the hole diameter');
  if (p.kind === 'slide-in' && (!p.slot || !pos(p.slot.width) || !pos(p.slot.depth))) out.push('slot: width and depth above zero');
  if (p.kind === 'faceplate') {
    const ms = Object.values(p.mounts || {});
    if (!ms.length) out.push('mounts: at least one way to fit it (front or behind)');
    for (const m of ms) for (const o of m.openings || []) {
      if (o.shape === 'circle' ? !(num(o.cx) && num(o.cy) && pos(o.d)) : !(num(o.x) && num(o.y) && pos(o.w) && pos(o.h))) out.push(`opening "${o.label || '?'}": position and size`);
    }
  }
  return out;
}

// Build a profile from the "Measure it" form. Everything you type is "measured by owner".
//   form = { id, name, kind, width, height, radius, holeDiameter, holes: [[x, y]], screw,
//            openings: [{ shape, x, y, w, h | cx, cy, d, label }], mount: 'front' | 'behind',
//            slotWidth, slotDepth, clearance, keepDepth, who, when }
export function profileFromForm(f) {
  const src = 'measured';
  const sources = { measured: { kind: 'measured', title: `Measured by owner${f.who ? ` (${f.who})` : ''}${f.when ? `, ${f.when}` : ''}` } };
  const id = (f.id || f.name || 'my-device').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-device';
  const base = { id, name: (f.name || 'My device').trim(), kind: f.kind === 'slide-in' ? 'slide-in' : 'faceplate', sources };
  const w = Number(f.width), h = Number(f.height);
  if (base.kind === 'slide-in') {
    const sw = Number(f.slotWidth) || w, sd = Number(f.slotDepth) || h;
    return { ...base, outline: { w: sw, h: sd, r: 0, src }, slot: { width: sw, depth: sd, clearance: Number(f.clearance ?? 3), src },
      holes: { d: 0, positions: [], src }, keepout: { w: w || sw, h: h || sd, depth: Number(f.keepDepth) || 100, src } };
  }
  const openings = (f.openings || []).map((o) => (o.shape === 'circle'
    ? { shape: 'circle', cx: Number(o.cx), cy: Number(o.cy), d: Number(o.d), label: o.label || 'hole', src }
    : { shape: 'rect', x: Number(o.x), y: Number(o.y), w: Number(o.w), h: Number(o.h), r: Number(o.r || 0), label: o.label || 'opening', src }));
  const mount = f.mount === 'behind' ? 'behind' : 'front';
  return {
    ...base,
    outline: { w, h, r: Number(f.radius || 0), src },
    holes: { d: Number(f.holeDiameter || 0), positions: (f.holes || []).map(([x, y]) => [Number(x), Number(y)]), screw: f.screw || '', src },
    mounts: { [mount]: { label: MOUNT_LABEL[mount], openings } },
    keepout: { w: Number(f.keepW) || w * 0.9, h: Number(f.keepH) || h * 0.9, depth: Number(f.keepDepth) || 60, src },
  };
}

// Our profiles plus yours (yours win on the same id). Bad entries are skipped and named, never thrown.
export function buildDevices(extra = []) {
  const list = DEVICE_PROFILES.map((p) => p);
  const problems = [];
  for (const p of Array.isArray(extra) ? extra : []) {
    const bad = deviceProblems(p);
    if (bad.length) { problems.push(`${p?.id || '(no id)'}: ${bad.join('; ')}`); continue; }
    const i = list.findIndex((q) => q.id === p.id);
    if (i >= 0) list[i] = p; else list.push(p);
  }
  return { list, byId: Object.fromEntries(list.map((p) => [p.id, p])), problems };
}
