// torque.js - torque meter: how hard the engine is twisting the rotor (or propeller), in percent.
// Reads state.torque (percent). Source: FAA Helicopter Flying Handbook (FAA-H-8083-21), powerplant instruments.
import { roundGauge } from '../draw/kit.js';

export default {
  type: 'torque',
  title: 'Torque',
  category: 'Rotorcraft',
  reads: ['torque'],
  about:
    'How much twisting force the engine is putting out, in percent of its limit. Turbine helicopters and many ' +
    'turboprops set power by torque instead of RPM, because the rotor or propeller turns at a nearly fixed speed.',
  options: {
    arcs: [{ from: 0, to: 80, color: 'green' }, { from: 80, to: 100, color: 'yellow' }],   // made-up numbers
    lines: [{ at: 100, color: 'red' }],
  },
  demo: { torque: [35, 92] },
  draw(ctx, w, h, s, o) {
    roundGauge(ctx, w, h, { value: s.torque, min: 0, max: 120, every: 5, major: 20, arcs: o.arcs, lines: o.lines, title: 'TORQUE', unit: '%' });
  },
};
