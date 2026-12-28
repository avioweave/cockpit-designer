// depth.js - depth gauge for a radio-controlled submarine (pool or pond depths, in feet).
// Reads state.depth (feet below the surface). Hobby display; the rated-depth line is made up: use your hull's.
import { startDial, ticks, markings, needle, text, angleFor, num, readout, COLORS } from '../draw/kit.js';

export default {
  type: 'depth',
  title: 'Depth',
  category: 'Marine',
  reads: ['depth'],
  about:
    'How deep the submarine is, in feet, from the pressure sensor. The red line is the deepest the hull and seals ' +
    'are rated for; the radio signal also fades with depth, so most models stay shallow.',
  options: { max: 30, rated: 20 },
  demo: { depth: [0, 14] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const scale = { min: 0, max: o.max, start: 225, end: 495 };
    markings(ctx, scale, [{ from: o.rated, to: o.max, color: 'red' }], []);
    ticks(ctx, scale, { every: 1, major: 5 });
    text(ctx, 'DEPTH FT', 0, 30, 11, COLORS.dim);
    readout(ctx, num(s.depth).toFixed(1), 0, 54, 13, '#9ef0ff', 4);
    needle(ctx, angleFor(s.depth, scale), 86);
  },
};
