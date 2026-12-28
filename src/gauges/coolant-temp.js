// coolant-temp.js - engine coolant temperature, cold to hot, with an overheat lamp.
// Reads state.coolantTemp (degrees Fahrenheit). Source: FMVSS No. 101, 49 CFR 571.101 (engine coolant
// temperature gauge and telltale). The limits are made up: use your engine's numbers.
import { startDial, ticks, markings, needle, text, angleFor, polar, lamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'coolant-temp',
  title: 'Coolant temperature',
  category: 'Road',
  reads: ['coolantTemp'],
  about:
    'How warm the engine is, from C (cold) to H (hot). After a few minutes of driving it settles in the middle. ' +
    'If it climbs to the red and the lamp lights, the engine is overheating: pull over and let it cool.',
  options: { min: 100, max: 260, hot: 240, title: 'TEMP' },
  demo: { coolantTemp: [150, 215] },
  draw(ctx, w, h, s, o) {
    const t = num(s.coolantTemp, o.min);
    semi(ctx, w, h, { value: t, min: o.min, max: o.max, every: 10, major: 40, ends: ['C', 'H'], title: o.title, lines: [{ at: o.hot, color: 'red' }], warn: t >= o.hot, warnColor: LAMP.red });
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
