// throttle-notch.js - diesel locomotive throttle position: idle and notches 1 to 8.
// Reads state.notch (0 = idle, 1-8). Source: Wikipedia, "Diesel locomotive" (North American locomotives use an
// eight-notch throttle).
import { startDial, text, readout, clamp, num, COLORS, LAMP } from '../draw/kit.js';

const RAD = Math.PI / 180;

export default {
  type: 'throttle-notch',
  title: 'Throttle notch',
  category: 'Rail',
  reads: ['notch'],
  about:
    'A diesel locomotive\'s throttle clicks through notches: IDLE, then 1 (a little power) up to 8 (full power). ' +
    'Each lit segment is one notch. Engineers move up a notch at a time so the train does not jerk.',
  options: { notches: 8 },
  demo: { notch: [0, 8, 'int'] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const n = o.notches, cur = clamp(Math.round(num(s.notch)), 0, n);
    const a0 = -120, a1 = 120, step = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const lit = i < cur;
      ctx.strokeStyle = lit ? (i >= n - 2 ? LAMP.amber : LAMP.green) : '#2b3138';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(0, 0, 80, (a0 + i * step + 2 - 90) * RAD, (a0 + (i + 1) * step - 2 - 90) * RAD);
      ctx.stroke();
      const mid = a0 + (i + 0.5) * step;
      text(ctx, String(i + 1), Math.sin(mid * RAD) * 58, -Math.cos(mid * RAD) * 58, 12, lit ? COLORS.text : COLORS.dim);
    }
    readout(ctx, cur === 0 ? 'IDLE' : `N${cur}`, 0, 8, 20, '#9ef0ff', 4);
    text(ctx, 'THROTTLE', 0, 50, 12, COLORS.dim);
  },
};
