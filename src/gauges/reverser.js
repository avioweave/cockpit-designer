// reverser.js - steam locomotive reverser (cutoff): direction and how long steam is let into the cylinders.
// Reads state.reverser (-100 full reverse ... 0 mid gear ... +100 full forward, percent cutoff). Source:
// Wikipedia, "Reversing gear" and "Cutoff (steam engine)".
import { startDial, ticks, needle, text, angleFor, num, readout, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'reverser',
  title: 'Reverser (cutoff)',
  category: 'Steam',
  reads: ['reverser'],
  about:
    'Sets which way a steam locomotive goes, and how much steam each stroke gets. Starting a train it sits far ' +
    'forward (long cutoff, lots of steam); at speed the engineer "notches it up" toward the middle to save steam ' +
    'and water. Middle = no steam to the cylinders; past it = reverse.',
  options: {},
  demo: { reverser: [25, 75] },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const v = num(s.reverser);
    const scale = { min: -100, max: 100, start: -75, end: 75 };
    ticks(ctx, scale, { every: 10, major: 50, label: (x) => (x === 0 ? 'MID' : Math.abs(x)), labelSize: 12 });
    text(ctx, 'REV', -52, 14, 12, LAMP.red);       // below the needle's end stops (it swings 75 degrees each way)
    text(ctx, 'FWD', 52, 14, 12, COLORS.green);
    text(ctx, 'CUTOFF %', 0, 34, 11, COLORS.dim);
    readout(ctx, `${v >= 0 ? 'F' : 'R'} ${Math.round(Math.abs(v))}`, 0, 58, 14, '#9ef0ff', 5);
    needle(ctx, angleFor(v, scale), 84, { fill: '#c9a646' });
  },
};
