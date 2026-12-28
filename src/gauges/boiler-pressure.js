// boiler-pressure.js - steam gauge: boiler pressure of a steam locomotive or steamboat.
// Reads state.boilerPressure (pounds per square inch). Source: 49 CFR Part 230 (FRA steam locomotive inspection
// and maintenance standards: steam gauges, safety valves). The red line here is a made-up safety-valve setting.
import { roundGauge } from '../draw/kit.js';

export default {
  type: 'boiler-pressure',
  title: 'Boiler pressure',
  category: 'Steam',
  reads: ['boilerPressure'],
  about:
    'How hard the steam pushes inside the boiler. More pressure means more power, up to the red line where the ' +
    'safety valves lift and blow off steam. The fireman keeps the needle just under it by feeding the fire and the ' +
    'water at the right times.',
  options: { max: 300, lines: [{ at: 200, color: 'red' }], arcs: [] },
  demo: { boilerPressure: [150, 198] },
  draw(ctx, w, h, s, o) {
    roundGauge(ctx, w, h, { value: s.boilerPressure, min: 0, max: o.max, every: 10, major: 50, arcs: o.arcs, lines: o.lines, title: 'STEAM', unit: 'PSI' });
  },
};
