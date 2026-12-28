// water-glass.js - boiler water glass and gauge cocks: how much water is over the firebox.
// Reads state.waterLevel (0 = empty glass, 1 = full glass). Source: 49 CFR Part 230 (FRA): every steam boiler
// needs at least two ways to read the water level, such as a water glass and gauge cocks.
import { startDial, text, fine, clamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'water-glass',
  title: 'Water glass',
  category: 'Steam',
  reads: ['waterLevel'],
  about:
    'A glass tube showing the water in the boiler. The water must always cover the top of the firebox; the red ' +
    'LOW mark is the least that is safe. The three round gauge cocks beside it are a second check: each shows ' +
    'blue if water reaches it, gray if only steam.',
  options: { low: 0.25 },
  demo: { waterLevel: [0.4, 0.8] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const f = clamp(num(s.waterLevel), 0, 1);
    const x = -26, top = -64, hgt = 124, wid = 26;
    ctx.fillStyle = '#d8dde2'; ctx.fillRect(x - 6, top - 8, wid + 12, 8); ctx.fillRect(x - 6, top + hgt, wid + 12, 8);
    ctx.fillStyle = '#0b0e12'; ctx.fillRect(x, top, wid, hgt);
    ctx.fillStyle = '#3a8ee8'; ctx.fillRect(x, top + hgt * (1 - f), wid, hgt * f);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 4, top, 4, hgt);
    ctx.strokeStyle = '#9aa4ae'; ctx.lineWidth = 2; ctx.strokeRect(x, top, wid, hgt);
    const ly = top + hgt * (1 - o.low);
    ctx.strokeStyle = LAMP.red; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 10, ly); ctx.lineTo(x + wid + 10, ly); ctx.stroke();
    text(ctx, 'LOW', x - 24, ly, 10, LAMP.red);
    [0.75, 0.5, 0.25].forEach((lvl, i) => {
      const cy = top + hgt * (1 - lvl);
      ctx.fillStyle = f >= lvl ? '#3a8ee8' : '#59616a';
      ctx.beginPath(); ctx.arc(34, cy, 9, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#c9a646'; ctx.lineWidth = 2; ctx.stroke();
      fine(ctx, String(3 - i), 52, cy, 9);
    });
    fine(ctx, 'WATER', 0, 86, 9);
  },
};
