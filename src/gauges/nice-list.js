// nice-list.js - holiday sleigh: a big lamp that lights when the next house is on the nice list. Whimsical.
// Reads state.nice (1 = on the list).
import { startDial, text, lamp, num, LAMP } from '../draw/kit.js';

export default {
  type: 'nice-list',
  title: 'Nice list lamp',
  category: 'Holiday',
  reads: ['nice'],
  about:
    'A just-for-fun sleigh lamp. Green NICE means the house below is on the nice list: stop for a delivery. ' +
    'Amber means the list is still being checked.',
  options: {},
  demo: { nice: 'slow' },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const on = num(s.nice) > 0.5;
    lamp(ctx, 0, -12, 42, true, on ? LAMP.green : LAMP.amber);
    text(ctx, on ? 'NICE' : '...', 0, -12, on ? 20 : 26, '#0b0e12', 800);
    text(ctx, on ? 'ON THE LIST' : 'CHECKING', 0, 56, 12, on ? '#59d97a' : LAMP.amber);
  },
};
