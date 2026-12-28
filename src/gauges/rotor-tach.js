// rotor-tach.js - helicopter dual tachometer: engine and rotor speed on one dial, in percent.
// Reads state.engineRpm and state.rotorRpm (percent of normal). Source: FAA Helicopter Flying Handbook
// (FAA-H-8083-21), chapter on helicopter instruments (dual tachometer). Arcs are made-up numbers.
import { startDial, ticks, markings, needle, text, fine, angleFor, COLORS } from '../draw/kit.js';

export default {
  type: 'rotor-tach',
  title: 'Rotor and engine tachometer',
  category: 'Rotorcraft',
  reads: ['engineRpm', 'rotorRpm'],
  about:
    'Two needles: E (white) for the engine and R (yellow) for the main rotor, both in percent of normal speed. ' +
    'In normal flight the needles sit on top of each other ("married") in the green arc. If they split, the ' +
    'engine is not driving the rotor, for example in an autorotation practice.',
  options: {
    arcs: [{ from: 97, to: 104, color: 'green' }],      // made-up numbers
    lines: [{ at: 90, color: 'red' }, { at: 108, color: 'red' }],
  },
  demo: { engineRpm: [95, 103], rotorRpm: [96, 102] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const scale = { min: 0, max: 120, start: 225, end: 495 };
    markings(ctx, scale, o.arcs, o.lines);
    ticks(ctx, scale, { every: 5, major: 20 });
    text(ctx, 'E', -16, 36, 14, COLORS.text);
    text(ctx, 'R', 16, 36, 14, COLORS.airplane);
    fine(ctx, '% RPM', 0, 54, 10);
    needle(ctx, angleFor(s.engineRpm, scale), 86, { width: 7 });
    needle(ctx, angleFor(s.rotorRpm, scale), 70, { width: 6, fill: COLORS.airplane, hub: 6 });
  },
};
