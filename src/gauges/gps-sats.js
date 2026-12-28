// gps-sats.js - GPS satellites in view, and whether there are enough for a position fix.
// Reads state.gpsSats (count). The "fix" threshold is a common hobby rule of thumb, not a standard.
import { startDial, text, lamp, polar, clamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'gps-sats',
  title: 'GPS satellites',
  category: 'Electric and hobby',
  reads: ['gpsSats'],
  about:
    'How many GPS satellites the craft hears. With too few it cannot tell exactly where it is, so features like ' +
    'hold position and return home will not work. Each dot around the ring is one satellite; wait for FIX before ' +
    'take-off.',
  options: { fix: 6 },
  demo: { gpsSats: [4, 14, 'int'] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const n = clamp(Math.round(num(s.gpsSats)), 0, 99);
    for (let i = 0; i < 16; i++) {
      const [x, y] = polar(80, i * 22.5);
      ctx.fillStyle = i < n ? '#9ef0ff' : '#2b3138';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.fill();
    }
    text(ctx, String(n), 0, -14, 34, COLORS.text, 700);
    text(ctx, 'SATS', 0, 14, 11, COLORS.dim);
    const fix = n >= o.fix;
    lamp(ctx, 0, 44, 8, true, fix ? LAMP.green : LAMP.amber);
    text(ctx, fix ? 'FIX' : 'NO FIX', 0, 62, 10, fix ? COLORS.green : LAMP.amber);
  },
};
