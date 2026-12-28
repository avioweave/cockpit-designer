// pilot-light.js - balloon burner lamps: is the pilot flame lit, and is the burner blasting right now?
// Reads state.pilotLight (1 = lit) and state.burner (1 = main valve open). Source: FAA Balloon Flying Handbook
// (FAA-H-8083-11), burner and pilot light.
import { startDial, text, lamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'pilot-light',
  title: 'Pilot light and burner',
  category: 'Balloon and airship',
  reads: ['pilotLight', 'burner'],
  about:
    'Two lamps. PILOT is the small flame that lights the burner; if it goes out, the burner cannot light, so it ' +
    'must be relit at once. BURNER glows while the main valve is open (a "burn"), which heats the envelope.',
  options: {},
  demo: { pilotLight: 1, burner: 'pulse' },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const pilot = num(s.pilotLight) > 0.5, burn = num(s.burner) > 0.5;
    lamp(ctx, -36, -14, 22, pilot, LAMP.blue, 'PILOT', 12);
    lamp(ctx, 36, -14, 22, burn, LAMP.amber, 'BURNER', 12);
    text(ctx, pilot ? 'PILOT LIT' : 'RELIGHT', 0, 58, 13, pilot ? COLORS.green : LAMP.red);
  },
};
