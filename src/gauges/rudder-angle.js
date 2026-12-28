// rudder-angle.js - rudder angle indicator for a boat: which way the rudder is turned.
// Reads state.rudder (degrees, + = starboard/right, - = port/left). Source: general ship bridge practice (e.g.
// Wikipedia, "Rudder angle indicator"); port is red and starboard green, as on navigation lights.
import { startDial, ticks, markings, needle, text, angleFor, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'rudder-angle',
  title: 'Rudder angle',
  category: 'Marine',
  reads: ['rudder'],
  about:
    'Which way the rudder is turned and how far: PORT (left, red) or STBD (starboard, right, green), in degrees. ' +
    'The helmsman checks it because a ship answers its wheel slowly; this shows what the rudder is really doing.',
  options: { max: 35 },
  demo: { rudder: [-25, 25] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const m = o.max;
    const scale = { min: -m, max: m, start: 180 + 2 * m, end: 180 - 2 * m };   // hangs from the top, swings below
    markings(ctx, scale, [{ from: -m, to: 0, color: 'red' }, { from: 0, to: m, color: 'green' }], []);
    ticks(ctx, scale, { every: 5, major: 10, label: (v) => Math.abs(v), labelSize: 12 });
    text(ctx, 'RUDDER', 0, -42, 12, COLORS.dim);
    text(ctx, 'PORT', -52, -8, 12, LAMP.red);
    text(ctx, 'STBD', 52, -8, 12, COLORS.green);
    needle(ctx, angleFor(s.rudder, scale), 84);
  },
};
