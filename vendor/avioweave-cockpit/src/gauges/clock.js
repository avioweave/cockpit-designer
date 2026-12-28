// clock.js - a plain analog clock.
//
// Reads state.time (seconds since midnight, local time). Pilots time legs of a flight and fuel with it.

import { startDial, tick, text, polar, needle, num, COLORS } from '../draw/dial.js';

export default {
  type: 'clock',
  title: 'Clock',
  reads: ['time'],
  about:
    'An ordinary clock. Pilots use it to time things: how long until the next turn, how long the fuel has been ' +
    'burning, or a 2-minute standard-rate circle. It reads state.time, in seconds since midnight.',
  options: {
    seconds: true,      // show the second hand
  },
  draw(ctx, w, h, state, o) {
    startDial(ctx, w, h);
    for (let i = 0; i < 60; i++) tick(ctx, i * 6, i % 5 ? 6 : 13, i % 5 ? 1.5 : 3);
    for (let n = 1; n <= 12; n++) text(ctx, n, ...polar(72, n * 30), 17);
    text(ctx, 'CLOCK', 0, 38, 10, COLORS.dim);
    const t = ((num(state.time) % 86400) + 86400) % 86400;
    needle(ctx, ((t / 3600) % 12) * 30, 50, { width: 9, hub: 0 });          // hour hand
    needle(ctx, ((t / 60) % 60) * 6, 80, { width: 6, hub: 6 });             // minute hand
    if (o.seconds) needle(ctx, Math.floor(t % 60) * 6, 86, { width: 2, fill: COLORS.red, hub: 3 });
  },
};
