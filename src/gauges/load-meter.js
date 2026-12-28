// load-meter.js - diesel-electric load meter: current flowing to the traction motors.
// Reads state.loadAmps (amperes). Source: Wikipedia, "Diesel locomotive" (load meter / traction motor current).
// The colored limits are made up: real locomotives mark their own short-time ratings.
import { roundGauge } from '../draw/kit.js';

export default {
  type: 'load-meter',
  title: 'Load meter',
  category: 'Rail',
  reads: ['loadAmps'],
  about:
    'How much electric current the generator sends to the motors that turn the wheels. It is highest when ' +
    'starting a heavy train. Past the green, the motors heat up and may only stay there for a few minutes.',
  options: {
    max: 1500,
    arcs: [{ from: 0, to: 1000, color: 'green' }, { from: 1000, to: 1300, color: 'yellow' }],   // made-up numbers
    lines: [{ at: 1300, color: 'red' }],
  },
  demo: { loadAmps: [300, 1150] },
  draw(ctx, w, h, s, o) {
    roundGauge(ctx, w, h, { value: s.loadAmps, min: 0, max: o.max, every: 50, major: 250, label: (v) => (v % 500 === 0 ? v / 100 : ''), arcs: o.arcs, lines: o.lines, title: 'LOAD', unit: 'AMPS x 100' });
  },
};
