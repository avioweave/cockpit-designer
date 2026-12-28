// air-pressure.js - air brake pressure with two needles (two tanks or two pipes).
// Reads state.airPrimary and state.airSecondary (pounds per square inch). Name them with options.labels, e.g.
// ['PRI', 'SEC'] for a truck or ['MAIN RES', 'BRAKE PIPE'] for a locomotive. Sources: FMVSS No. 121,
// 49 CFR 571.121 (air brake systems: pressure gauge and low-pressure warning) and 49 CFR 229.53 (locomotive brake
// gauges). The 60 psi warning line follows FMVSS 121's low-pressure warning; other numbers are examples.
import { startDial, ticks, markings, needle, text, angleFor, COLORS } from '../draw/kit.js';

export default {
  type: 'air-pressure',
  title: 'Air brake pressure',
  category: 'Road and rail',
  reads: ['airPrimary', 'airSecondary'],
  about:
    'Big trucks and trains stop with air brakes, so the driver watches the air pressure. Two needles show two ' +
    'air tanks (or the main reservoir and the brake pipe on a train). Below the red line there may not be enough ' +
    'air to stop safely, and a warning sounds.',
  options: { max: 150, labels: ['PRI', 'SEC'], lines: [{ at: 60, color: 'red' }] },
  demo: { airPrimary: [110, 125], airSecondary: [95, 120] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const scale = { min: 0, max: o.max, start: 225, end: 495 };
    markings(ctx, scale, [], o.lines);
    ticks(ctx, scale, { every: 5, major: 25, labelSize: 13 });
    text(ctx, 'AIR PSI', 0, 26, 11, COLORS.dim);
    text(ctx, o.labels[0], 0, 44, 10, '#ff6a6a');
    text(ctx, o.labels[1], 0, 59, 10, '#59d97a');
    needle(ctx, angleFor(s.airSecondary, scale), 80, { width: 6, fill: '#59d97a', hub: 0 });
    needle(ctx, angleFor(s.airPrimary, scale), 86, { width: 6, fill: '#ff6a6a', hub: 8 });
  },
};
