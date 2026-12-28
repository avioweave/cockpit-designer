// envelope-pressure.js - airship (blimp) envelope pressure: how firmly the gas inside holds the envelope's shape.
// Reads state.envelopePressure (inches of water). Source: general airship descriptions (e.g. Wikipedia,
// "Blimp" and "Ballonet"). The limits are made up.
import { roundGauge } from '../draw/kit.js';

export default {
  type: 'envelope-pressure',
  title: 'Envelope pressure',
  category: 'Balloon and airship',
  reads: ['envelopePressure'],
  about:
    'A blimp has no frame: the gas inside, at a little more than outside air pressure, keeps the envelope in ' +
    'shape. Too little and the nose can dent in at speed; too much strains the fabric. The pilot adjusts it by ' +
    'blowing air into or out of bags inside the envelope (ballonets).',
  options: {
    arcs: [{ from: 1, to: 2, color: 'green' }, { from: 2, to: 2.5, color: 'yellow' }],   // made-up numbers
    lines: [{ at: 0.5, color: 'red' }, { at: 2.5, color: 'red' }],
  },
  demo: { envelopePressure: [1.1, 2.2] },
  draw(ctx, w, h, s, o) {
    roundGauge(ctx, w, h, { value: s.envelopePressure, min: 0, max: 3, every: 0.1, major: 0.5, label: (v) => v.toFixed(1), labelSize: 13, arcs: o.arcs, lines: o.lines, title: 'ENVELOPE', unit: 'IN. WATER' });
  },
};
