// trans-temp.js - transmission fluid temperature, the gauge to watch when towing a heavy trailer up a grade.
// Reads state.transTemp (degrees Fahrenheit). Source: general towing practice (heavy trailers heat the transmission
// fluid). The limits are made up: use your transmission maker's numbers.
import { startDial, ticks, markings, needle, text, angleFor, polar, lamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'trans-temp',
  title: 'Transmission temperature',
  category: 'Road',
  reads: ['transTemp'],
  about:
    'How hot the automatic transmission fluid is. Towing a heavy trailer, especially uphill or in stop-and-go ' +
    'traffic, heats it fast, and heat wears the transmission out. If it nears the red, slow down, pick a lower ' +
    'gear or stop and let it cool.',
  options: { min: 100, max: 300, hot: 250 },
  demo: { transTemp: [150, 235] },
  draw(ctx, w, h, s, o) {
    const t = num(s.transTemp, o.min);
    semi(ctx, w, h, { value: t, min: o.min, max: o.max, every: 10, major: 50, ends: ['C', 'H'], title: 'TRANS', arcs: [{ from: o.min + 50, to: o.hot - 30, color: 'green' }], lines: [{ at: o.hot, color: 'red' }], warn: t >= o.hot, warnColor: LAMP.red });
  },
};

// A low arc across the top half of the dial, from 10 to 2 o'clock, with words at both ends.
function semi(ctx, w, h, { value, min, max, every, major, ends, title, lines, arcs, warn, warnColor }) {
  startDial(ctx, w, h);
  const scale = { min, max, start: -60, end: 60 };
  ctx.save(); ctx.translate(0, 18);
  markings(ctx, scale, arcs || [], lines || []);
  ticks(ctx, scale, { every, major, label: () => '' });
  text(ctx, ends[0], ...polar(62, -60), 16);
  text(ctx, ends[1], ...polar(62, 60), 16);
  needle(ctx, angleFor(value, scale), 80, { tail: 0, hub: 9 });
  ctx.restore();
  text(ctx, title, 0, 44, 12, COLORS.dim);
  lamp(ctx, 0, 70, 9, warn, warnColor);
}
