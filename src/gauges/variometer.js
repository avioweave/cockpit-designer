// variometer.js - variometer: a quick-reacting climb and sink meter for balloons, paragliders and gliders.
// Reads state.verticalSpeed (feet per minute, like the cockpit library's vertical speed gauge) and shows it in
// options.unit ('fpm' or 'm/s'). Source: FAA Balloon Flying Handbook (FAA-H-8083-11), instruments.
import { startDial, ticks, needle, text, fine, angleFor, num, COLORS, readout, polar } from '../draw/kit.js';

export default {
  type: 'variometer',
  title: 'Variometer',
  category: 'Flight',
  reads: ['verticalSpeed'],
  about:
    'Shows right away whether you are going up or down, and how fast: needle right of the top = climbing, left = ' +
    'sinking. Balloon and paraglider pilots live by it, because they have no engine to hold a height: they burn ' +
    '(or look for rising air) when it shows sink. The box at the bottom gives the exact number.',
  options: { unit: 'fpm', max: 1000 },   // for 'm/s' try max: 5
  demo: { verticalSpeed: [-700, 700] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const metric = o.unit === 'm/s';
    const v = metric ? num(s.verticalSpeed) * 0.00508 : num(s.verticalSpeed);
    const max = o.max;
    const scale = { min: -max, max, start: -135, end: 135 };
    ticks(ctx, scale, { every: max / 10, major: max / 2, label: (x) => (metric ? Math.abs(x) : Math.abs(x) / 100) });
    text(ctx, 'UP', ...polar(50, 115), 13, COLORS.green);   // below 3 and 9 o'clock: the needle gets there only near full scale
    text(ctx, 'DN', ...polar(50, -115), 13, COLORS.dim);
    fine(ctx, metric ? 'M/S' : 'x100 FPM', 0, -40, 10);
    readout(ctx, `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(metric ? 1 : 0)}`, 0, 62, 15, '#9ef0ff', 5);
    needle(ctx, angleFor(v, scale), 86);
  },
};
