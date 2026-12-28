// hardware-draw.js - pictures of "Your hardware" seen from the front, drawn on the panel canvas at real size so you
// can see what a device will look like in place. The pictures are simple and generic (no logos); the CUT data
// comes from hardware.js, not from these drawings. Unverified devices get diagonal amber hatching and a MEASURE
// badge: their numbers rest on estimates.

import { deviceGeometry } from './hardware.js';

const FACE = '#17191c', EDGE = '#6b7580', SCREW = '#b9c0c8', LCD = '#0d2235', SEG = '#ff4d3a', KEY = '#2b3037', KEYTOP = '#495159';

function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const knob = (ctx, cx, cy, r) => {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#6b737c'); g.addColorStop(1, '#22262b');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = '#0b0c0e'; ctx.lineWidth = r * 0.12; ctx.stroke();
};
const button = (ctx, x, y, w, h) => { ctx.fillStyle = KEY; rr(ctx, x, y, w, h, Math.min(w, h) * 0.2); ctx.fill(); ctx.fillStyle = KEYTOP; rr(ctx, x + w * 0.12, y + h * 0.15, w * 0.76, h * 0.6, Math.min(w, h) * 0.15); ctx.fill(); };
function digits(ctx, x, y, w, h, text) {
  ctx.fillStyle = '#050607'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = SEG; ctx.font = `600 ${h * 0.7}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h * 0.54);
}
function toggle(ctx, cx, cy, s, up) {
  ctx.fillStyle = '#2a2f35'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.55, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = '#d7dbe0'; ctx.lineWidth = s * 0.28; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + (up ? -s : s)); ctx.stroke();
}

// Face art in device-face millimeters (0, 0 = top-left of the face). w, h = the face size.
const ART = {
  'instrument-display'(ctx) {
    ctx.fillStyle = LCD; ctx.fillRect(17, 10.4, 69.7, 52.3);
    // a tiny attitude picture so it reads as a screen
    ctx.save(); ctx.beginPath(); ctx.rect(17, 10.4, 69.7, 52.3); ctx.clip();
    ctx.fillStyle = '#2f73b8'; ctx.fillRect(17, 10.4, 69.7, 30); ctx.fillStyle = '#7a5a34'; ctx.fillRect(17, 39, 69.7, 24);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(38, 39.5); ctx.lineTo(48, 39.5); ctx.moveTo(56, 39.5); ctx.lineTo(66, 39.5); ctx.stroke();
    ctx.restore();
    for (const y of [10.67, 20.07, 29.6, 38.99, 48.51, 58.04]) button(ctx, 2.54, y, 10.66, 4.7);
    knob(ctx, 32, 76.45, 4.7); knob(ctx, 72, 76.45, 4.7);
    button(ctx, 46.86, 72.3, 10.3, 3.9); button(ctx, 46.86, 76.6, 10.3, 3.9);
  },
  'radio-panel'(ctx) {
    for (const y of [20.96, 56.95]) button(ctx, 15.24, y, 18.2, 10.16);
    knob(ctx, 53.55, 25.93, 9.7); knob(ctx, 53.55, 62.13, 9.7);
    digits(ctx, 76.63, 16.51, 75.94, 19.05, '118.00'); digits(ctx, 161.5, 16.51, 74.94, 19.05, '121.50');
    digits(ctx, 76.63, 52.5, 75.94, 19.05, '113.90'); digits(ctx, 161.5, 52.5, 74.94, 19.05, '1200');
    knob(ctx, 253.6, 23.6, 7.9); knob(ctx, 253.6, 61.7, 7.9);
  },
  'autopilot-panel'(ctx, w, h) {
    knob(ctx, 28, h * 0.42, 11);
    digits(ctx, 52, 12, 130, 22, '3000  500');
    for (let i = 0; i < 8; i++) button(ctx, 52 + i * 16.5, 48, 13, 9);
    knob(ctx, 205, h * 0.42, 9);
    ctx.fillStyle = '#0b0c0e'; ctx.fillRect(232, 10, 14, h - 20);                      // the pitch trim wheel
    ctx.strokeStyle = '#555c64'; ctx.lineWidth = 1;
    for (let y = 14; y < h - 12; y += 4) { ctx.beginPath(); ctx.moveTo(233, y); ctx.lineTo(245, y); ctx.stroke(); }
    button(ctx, 254, 22, 18, 16); button(ctx, 254, 46, 18, 16);
  },
  'switch-panel'(ctx, w, h) {
    knob(ctx, 26, h / 2, 12);                                                             // the ignition knob
    for (let i = 0; i < 10; i++) toggle(ctx, 58 + i * 17, h * 0.45, 7, i % 3 !== 1);
    ctx.fillStyle = '#2a2f35'; rr(ctx, 236, 12, 16, h - 24, 4); ctx.fill();              // gear lever slot
    ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.arc(244, 22, 6, 0, 2 * Math.PI); ctx.fill();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#2bd15a'; ctx.beginPath(); ctx.arc(266, 22 + i * 18, 4, 0, 2 * Math.PI); ctx.fill(); }
  },
  'throttle-quadrant'(ctx, w, h) {
    ctx.fillStyle = '#26292e'; rr(ctx, 10, 10, w - 20, h - 10, 6); ctx.fill();
    const cols = ['#e6e6e6', '#e6e6e6', '#2f6fe0', '#2f6fe0', '#d23b3b', '#d23b3b'];
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * ((w - 80) / 5);
      ctx.fillStyle = '#0b0c0e'; ctx.fillRect(x - 3, 24, 6, h - 40);
      ctx.fillStyle = cols[i]; rr(ctx, x - 9, 30 + (i % 2) * 18, 18, 22, 4); ctx.fill();
    }
  },
  yoke(ctx, w, h) {
    ctx.fillStyle = '#26292e'; rr(ctx, 6, 8, w - 12, h - 8, 8); ctx.fill();
    ctx.fillStyle = '#7d1f1f'; rr(ctx, 30, 18, w - 60, 26, 4); ctx.fill();               // the switch strip
    for (let i = 0; i < 9; i++) toggle(ctx, 46 + i * ((w - 92) / 8), 31, 6, true);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 14; ctx.lineCap = 'round';                 // the yoke itself
    ctx.beginPath(); ctx.moveTo(w / 2, h); ctx.lineTo(w / 2, h * 0.62); ctx.stroke();
    ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.75); ctx.quadraticCurveTo(w / 2, h * 0.5, w * 0.8, h * 0.75); ctx.stroke();
  },
  'single-knob'(ctx, w, h) {
    ctx.fillStyle = '#26292e'; rr(ctx, (w - 22.25) / 2, 3, 22.25, h - 6, 3); ctx.fill();      // the body on its flange
    knob(ctx, w / 2, 18, 10); knob(ctx, w / 2, 18, 6.5);                                      // two knobs, one on the other
    ctx.fillStyle = '#0b0c0e'; rr(ctx, w / 2 - 4.5, h - 9, 9, 3.2, 1.2); ctx.fill();          // the USB-C socket end
  },
  'hotas-throttle'(ctx, w, h) {
    ctx.fillStyle = '#26292e'; rr(ctx, 8, 12, w - 16, h - 12, 10); ctx.fill();
    for (const x of [w * 0.38, w * 0.62]) { ctx.fillStyle = '#0b0c0e'; ctx.fillRect(x - 4, 24, 8, h - 34); ctx.fillStyle = '#3c4249'; rr(ctx, x - 18, 30, 36, 30, 8); ctx.fill(); }
  },
};

const hatchCache = new WeakMap();
function hatch(ctx) {
  if (hatchCache.has(ctx)) return hatchCache.get(ctx);
  const c = document.createElement('canvas'); c.width = c.height = 12;
  const g = c.getContext('2d'); g.strokeStyle = 'rgba(245,166,35,0.38)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-2, 14); g.lineTo(14, -2); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(10, 14); g.lineTo(14, 10); g.stroke();
  // (amber at 55%: the face stays readable through the stripes)
  const p = ctx.createPattern(c, 'repeat'); hatchCache.set(ctx, p); return p;
}

// Draw a device item at s CSS px per mm (ctx translated to the panel's top-left).
//   opts: { cutLines: draw the cut outline (red dashes), keepout: draw the body's footprint behind }
export function drawDevice(ctx, it, p, s, { cutLines = false, keepout = false, panelColor = '#20252b', web = 6 } = {}) {
  if (!p) {
    ctx.save(); ctx.strokeStyle = '#e03030'; ctx.setLineDash([4, 3]); ctx.strokeRect(it.x * s, it.y * s, it.w * s, it.h * s); ctx.restore();
    return;
  }
  const g = deviceGeometry(it, p, { web });
  const face = p.kind === 'slide-in' ? { w: it.w, h: it.h } : { w: p.outline.w, h: p.outline.h };
  ctx.save();
  if (keepout && g.keepout) {
    ctx.fillStyle = 'rgba(120,140,170,0.12)'; ctx.strokeStyle = 'rgba(150,170,200,0.5)'; ctx.setLineDash([2, 3]);
    ctx.fillRect(g.keepout.x * s, g.keepout.y * s, g.keepout.w * s, g.keepout.h * s);
    ctx.strokeRect(g.keepout.x * s, g.keepout.y * s, g.keepout.w * s, g.keepout.h * s);
    ctx.setLineDash([]);
  }
  ctx.translate((it.x + it.w / 2) * s, (it.y + it.h / 2) * s);
  ctx.rotate(((it.rot || 0) * Math.PI) / 180);
  ctx.translate((-face.w / 2) * s, (-face.h / 2) * s);
  ctx.scale(s, s);
  if (p.kind === 'slide-in') {
    ctx.fillStyle = '#0a0b0d'; ctx.fillRect(0, 0, face.w, face.h);                       // the open slot
  } else {
    ctx.fillStyle = FACE; rr(ctx, 0, 0, face.w, face.h, p.outline.r || 3); ctx.fill();
    ctx.strokeStyle = EDGE; ctx.lineWidth = Math.max(0.6, 1 / s); ctx.stroke();
  }
  (ART[p.id] || ART[p.kind === 'slide-in' ? 'hotas-throttle' : 'generic'] || (() => {}))(ctx, face.w, face.h);
  if (p.kind !== 'slide-in') {
    for (const [x, y] of p.holes?.positions || []) {
      ctx.fillStyle = SCREW; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, p.holes.d / 2), 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#5c636b'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x - 1.4, y); ctx.lineTo(x + 1.4, y); ctx.stroke();
    }
    if (!ART[p.id]) {                         // a measured device of yours: show its openings as dark windows
      for (const o of p.mounts?.[it.mount]?.openings || []) {
        ctx.fillStyle = '#05080b';
        if (o.shape === 'circle') { ctx.beginPath(); ctx.arc(o.cx, o.cy, o.d / 2, 0, 2 * Math.PI); ctx.fill(); } else { rr(ctx, o.x, o.y, o.w, o.h, o.r || 0); ctx.fill(); }
      }
    }
  }
  if (g.status === 'estimate') {
    const pat = hatch(ctx);
    pat.setTransform?.(new DOMMatrix().scale(1 / s));         // stripes keep their screen size at any zoom
    ctx.fillStyle = pat;
    rr(ctx, 0, 0, face.w, face.h, 3); ctx.fill();
    // the MEASURE badge, top-right corner, readable size whatever the zoom
    const bh = Math.max(5, 11 / s), bw = bh * 4.6;
    ctx.fillStyle = '#f5a623'; rr(ctx, face.w - bw - 1, 1, bw, bh, bh * 0.3); ctx.fill();
    ctx.fillStyle = '#1a1206'; ctx.font = `700 ${bh * 0.62}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('MEASURE', face.w - bw / 2 - 1, 1 + bh * 0.55);
  }
  ctx.restore();
  // open face with screw ears: the panel's ears reach over the faceplate's corners, a screw in each
  if (g.ears.length) {
    const op = g.cuts[0]?.shape;
    ctx.save();
    if (op?.type === 'poly') {
      const xs = op.pts.map((q) => q[0]), ys = op.pts.map((q) => q[1]);
      ctx.beginPath(); ctx.rect(Math.min(...xs) * s, Math.min(...ys) * s, (Math.max(...xs) - Math.min(...xs)) * s, (Math.max(...ys) - Math.min(...ys)) * s); ctx.clip();
    }
    for (const e of g.ears) {
      ctx.fillStyle = panelColor; ctx.beginPath(); ctx.arc(e.cx * s, e.cy * s, e.r * s, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (const h of g.holes) {
      ctx.fillStyle = SCREW; ctx.beginPath(); ctx.arc(h.cx * s, h.cy * s, Math.max(1.5, h.r * 1.6 * s), 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#4b525a'; ctx.lineWidth = Math.max(0.8, 0.5 * s); ctx.beginPath(); ctx.moveTo((h.cx - h.r) * s, h.cy * s); ctx.lineTo((h.cx + h.r) * s, h.cy * s); ctx.stroke();
    }
    ctx.restore();
  }
  if (cutLines) {
    ctx.save();
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    for (const c of g.cuts) {
      const sh = c.shape;
      ctx.beginPath();
      if (sh.type === 'circle') ctx.arc(sh.cx * s, sh.cy * s, sh.r * s, 0, 2 * Math.PI);
      else if (sh.type === 'poly') { sh.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s))); ctx.closePath(); }
      else ctx.rect(sh.x * s, sh.y * s, sh.w * s, sh.h * s);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const h of g.holes) { ctx.beginPath(); ctx.arc(h.cx * s, h.cy * s, Math.max(1.5, h.r * s), 0, 2 * Math.PI); ctx.stroke(); }
    ctx.restore();
  }
}

// A small picture for the palette.
export function drawDeviceThumb(canvas, p) {
  const ctx = canvas.getContext('2d');
  const w = p.kind === 'slide-in' ? p.slot.width : p.outline.w, h = p.kind === 'slide-in' ? p.slot.depth : p.outline.h;
  const s = Math.min((canvas.width - 4) / w, (canvas.height - 4) / h);
  ctx.save();
  ctx.translate((canvas.width - w * s) / 2, (canvas.height - h * s) / 2);
  drawDevice(ctx, { x: 0, y: 0, w, h, rot: 0, mount: p.kind === 'slide-in' ? 'slide' : 'front' }, p, s, {});
  ctx.restore();
}

// The BODY of a slide-in device: its whole front view where it stands, in front of the panel and through its
// slot, drawn see-through over the panel so you can see what it covers. Red when it collides with something.
// Bodies resting on an estimate (where the device stands) are hatched. Panel coordinates at s px per mm.
export function drawBody(ctx, it, p, s, { colliding = false, web = 6 } = {}) {
  if (!p || p.kind !== 'slide-in') return;
  const b = deviceGeometry(it, p, { web }).body;
  if (!b) return;
  const x = b.x * s, y = b.y * s, w = b.w * s, h = b.h * s;
  ctx.save();
  ctx.fillStyle = colliding ? 'rgba(255,60,60,0.20)' : 'rgba(120,170,230,0.13)';
  ctx.strokeStyle = colliding ? '#ff4040' : 'rgba(150,195,245,0.85)';
  ctx.lineWidth = colliding ? 2 : 1.2;
  ctx.setLineDash([6, 4]);
  ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
  // a simple silhouette inside the envelope, so it reads as the device
  ctx.fillStyle = colliding ? 'rgba(255,90,90,0.28)' : 'rgba(170,205,245,0.22)';
  ctx.strokeStyle = colliding ? 'rgba(255,120,120,0.9)' : 'rgba(190,215,245,0.7)';
  ctx.lineWidth = 1;
  const shape = (fn) => { ctx.beginPath(); fn(); ctx.fill(); ctx.stroke(); };
  if (b.art === 'yoke') {
    shape(() => rr(ctx, x + w * 0.08, y + h * 0.62, w * 0.84, h * 0.38, 6));                       // the base
    shape(() => ctx.rect(x + w * 0.44, y + h * 0.36, w * 0.12, h * 0.28));                          // the shaft housing
    shape(() => { ctx.moveTo(x + w * 0.1, y + h * 0.42); ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.18, x + w * 0.9, y + h * 0.42);
      ctx.lineTo(x + w * 0.86, y + h * 0.02); ctx.lineTo(x + w * 0.74, y + h * 0.02); ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.14, x + w * 0.26, y + h * 0.02);
      ctx.lineTo(x + w * 0.14, y + h * 0.02); ctx.closePath(); });                                  // the yoke's horns
  } else if (b.art === 'quadrant') {
    shape(() => rr(ctx, x + w * 0.04, y + h * 0.55, w * 0.92, h * 0.45, 6));                       // the body
    for (let i = 0; i < 6; i++) {                                                                  // levers in their sweep
      const cx = x + w * (0.14 + i * 0.144);
      shape(() => ctx.rect(cx - w * 0.012, y + h * 0.12, w * 0.024, h * 0.45));
      shape(() => rr(ctx, cx - w * 0.04, y + h * 0.02, w * 0.08, h * 0.12, 3));
    }
  } else {
    shape(() => rr(ctx, x + w * 0.06, y + h * 0.55, w * 0.88, h * 0.45, 8));
    for (const f of [0.36, 0.64]) shape(() => rr(ctx, x + w * f - w * 0.1, y + h * 0.04, w * 0.2, h * 0.55, 10));
  }
  if (b.estimate || (p.sources?.[p.body?.placeSrc]?.kind === 'estimate')) {
    const pat = hatch(ctx);
    pat.setTransform?.(new DOMMatrix());
    ctx.fillStyle = pat; ctx.globalAlpha = 0.35; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  }
  ctx.restore();
}
