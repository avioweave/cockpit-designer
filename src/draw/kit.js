// kit.js - small drawing helpers for the designer's extra gauges, built on the cockpit library's dial helpers
// (dial units: the rim is 100 units from the middle; angles are clock angles in degrees, 0 = 12 o'clock).
// When these gauges move into the cockpit library, this file moves to src/draw/ there and the import path below
// becomes './dial.js'.

import {
  startDial, ticks, markings, needle, text, fine, angleFor, clamp, num, circle, polar, color, COLORS, RIM,
} from '../../vendor/avioweave-cockpit/src/draw/dial.js';

export { startDial, ticks, markings, needle, text, fine, angleFor, clamp, num, circle, polar, color, COLORS, RIM };

export const LAMP = { off: '#2b3138', green: '#35d05a', amber: '#f5a623', red: '#ff4040', blue: '#4aa8ff', white: '#f4f4f4' };

// A classic round gauge with one needle: ticks, numbers, colored arcs and lines, a title and a unit.
//   o: { value, min, max, start = 225, end = 495, every, major, label(v), title, unit, arcs, lines, labelSize,
//        ends: ['C', 'H'] (words at the two ends instead of numbers), needleColor }
export function roundGauge(ctx, w, h, o) {
  startDial(ctx, w, h);
  const scale = { min: o.min, max: o.max, start: o.start ?? 225, end: o.end ?? 495 };
  markings(ctx, scale, o.arcs || [], o.lines || []);
  ticks(ctx, scale, { every: o.every, major: o.major, label: o.ends ? () => '' : (o.label || ((v) => v)), labelSize: o.labelSize ?? 15 });
  if (o.ends) {
    text(ctx, o.ends[0], ...polar(66, scale.start), 16);
    text(ctx, o.ends[1], ...polar(66, scale.end), 16);
  }
  // words go in the gap at the bottom of the dial (between 4:30 and 7:30), where the needle rarely is
  if (o.title) text(ctx, o.title, 0, o.titleY ?? 34, o.titleSize ?? 12, COLORS.dim);
  if (o.unit) fine(ctx, o.unit, 0, o.unitY ?? 52, 10);
  needle(ctx, angleFor(num(o.value, o.min), scale), o.needleLength ?? 84, { fill: o.needleColor || COLORS.needle });
  return scale;
}

// A round lamp (an indicator light) at (x, y), radius r, lit or dark, with an optional word under it.
export function lamp(ctx, x, y, r, on, lit = LAMP.green, label, labelSize = 11) {
  ctx.save();
  if (on) {
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 1.6);
    g.addColorStop(0, lit); g.addColorStop(0.6, lit); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.35; ctx.fillStyle = g; circle(ctx, r * 1.6, x, y); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = on ? lit : LAMP.off;
  circle(ctx, r, x, y); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#555d66'; ctx.stroke();
  ctx.restore();
  if (label) text(ctx, label, x, y + r + labelSize * 0.9, labelSize, on ? COLORS.text : COLORS.dim);
}

// A vertical bar meter (a tank or a tube) with its bottom-left corner at (x, y + h). frac 0..1.
export function bar(ctx, x, y, w, h, frac, fill = COLORS.green, { warnBelow = null, warnColor = LAMP.red } = {}) {
  const f = clamp(num(frac), 0, 1);
  ctx.fillStyle = '#0a0c0f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = warnBelow !== null && f < warnBelow ? warnColor : fill;
  ctx.fillRect(x, y + h * (1 - f), w, h * f);
  ctx.strokeStyle = '#6b747e'; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

// A digital readout: light text in a dark box centered at (x, y).
export function readout(ctx, s, x, y, size = 16, fill = '#9ef0ff', minChars = 3) {
  const chars = Math.max(minChars, String(s).length);
  const bw = chars * size * 0.66 + size * 0.6, bh = size * 1.35;
  ctx.fillStyle = '#05080a';
  ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
  ctx.strokeStyle = '#39424b'; ctx.lineWidth = 1.5;
  ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
  ctx.save();
  ctx.fillStyle = fill;
  ctx.font = `600 ${size}px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(s), x, y + size * 0.05);
  ctx.restore();
}

// Arc stroke from clock angle a1 to a2 at radius r.
export function arc(ctx, r, a1, a2, stroke, width = 6) {
  const RAD = Math.PI / 180;
  ctx.strokeStyle = color(stroke); ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, r, (Math.min(a1, a2) - 90) * RAD, (Math.max(a1, a2) - 90) * RAD);
  ctx.stroke();
}

// A simple outline arrow pointing left (dir -1) or right (dir +1), centered at (x, y), about `s` units wide.
export function arrow(ctx, x, y, s, dir, fill) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * s / 40, s / 40);
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(0, -16); ctx.lineTo(0, -7); ctx.lineTo(-20, -7);
  ctx.lineTo(-20, 7); ctx.lineTo(0, 7); ctx.lineTo(0, 16); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.restore();
}
