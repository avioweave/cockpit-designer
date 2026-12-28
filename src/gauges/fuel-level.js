// fuel-level.js - fuel gauge for a car or truck: one tank, empty to full, with a low-fuel lamp.
// Reads state.fuelLevel (0 = empty, 1 = full). Source: FMVSS No. 101, 49 CFR 571.101 (fuel gauge and low fuel
// telltale).
import { startDial, ticks, markings, needle, text, angleFor, polar, lamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'fuel-level',
  title: 'Fuel level',
  category: 'Road',
  reads: ['fuelLevel'],
  about:
    'How much fuel is in the tank, from E (empty) to F (full). The amber lamp lights when it is time to fill up.',
  options: { low: 0.15 },
  demo: { fuelLevel: [0.08, 0.9] },
  draw(ctx, w, h, s, o) {
    const f = num(s.fuelLevel);
    semi(ctx, w, h, { value: f, min: 0, max: 1, every: 0.125, major: 0.5, ends: ['E', 'F'], title: 'FUEL', lines: [{ at: 0, color: 'red' }], warn: f < o.low, warnColor: LAMP.amber });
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
