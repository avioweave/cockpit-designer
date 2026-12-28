// envelope-temp.js - hot-air balloon envelope temperature: how hot the air is near the top of the balloon.
// Reads state.envelopeTemp (degrees Fahrenheit). Source: FAA Balloon Flying Handbook (FAA-H-8083-11), chapter on
// balloon systems (instruments). The colored limits below are made up: use your envelope maker's limit.
import { roundGauge } from '../draw/kit.js';

export default {
  type: 'envelope-temp',
  title: 'Envelope temperature',
  category: 'Balloon and airship',
  reads: ['envelopeTemp'],
  about:
    'How hot the air is up inside the top of the balloon (the envelope). Hotter air lifts more, but too much heat ' +
    'weakens the fabric, so the red line is the most the envelope may see. Balloon pilots glance at it after long ' +
    'burns, on hot days and when the balloon is heavy.',
  options: {
    max: 300,
    unit: '\u00b0F',
    arcs: [{ from: 100, to: 210, color: 'green' }, { from: 210, to: 250, color: 'yellow' }],   // made-up numbers
    lines: [{ at: 250, color: 'red' }],
  },
  demo: { envelopeTemp: [150, 235] },
  draw(ctx, w, h, s, o) {
    roundGauge(ctx, w, h, { value: s.envelopeTemp, min: 0, max: o.max, every: 10, major: 50, arcs: o.arcs, lines: o.lines, title: 'ENVELOPE', unit: o.unit });
  },
};
