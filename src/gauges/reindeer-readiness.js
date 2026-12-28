// reindeer-readiness.js - holiday sleigh: how many of the team are harnessed and ready. Whimsical, made up.
// Reads state.reindeer (0-9: eight team lamps, then the lead lamp in the middle).
import { startDial, fine, lamp, polar, clamp, num, LAMP } from '../draw/kit.js';

export default {
  type: 'reindeer-readiness',
  title: 'Reindeer readiness',
  category: 'Holiday',
  reads: ['reindeer'],
  about:
    'A just-for-fun sleigh gauge. Each of the eight lamps around the ring lights green when one more reindeer is ' +
    'harnessed and ready. The red lamp in the middle is the lead, for foggy nights. All nine lit = ready to fly.',
  options: {},
  demo: { reindeer: [3, 9, 'int'] },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const n = clamp(Math.round(num(s.reindeer)), 0, 9);
    for (let i = 0; i < 8; i++) lamp(ctx, ...polar(60, i * 45), 12, i < n, LAMP.green);
    lamp(ctx, 0, 0, 17, n >= 9, LAMP.red);
    fine(ctx, 'TEAM READY', 0, 86, 9);
  },
};
