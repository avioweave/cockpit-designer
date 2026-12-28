// turn-signals.js - turn signal arrows (and hazard flashers when both blink).
// Reads state.turnLeft and state.turnRight (1 = lamp on; the sender blinks them). Source: FMVSS No. 101,
// 49 CFR 571.101 (turn signal telltale).
import { startDial, text, arrow, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'turn-signals',
  title: 'Turn signals',
  category: 'Road',
  reads: ['turnLeft', 'turnRight'],
  about:
    'The green arrows blink with the turn signal, so the driver knows it is on (and remembers to cancel it). Both ' +
    'blinking together means the hazard flashers are on.',
  options: {},
  demo: { turnLeft: 'blink', turnRight: 0 },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const l = num(s.turnLeft) > 0.5, r = num(s.turnRight) > 0.5;
    arrow(ctx, -40, -6, 54, -1, l ? LAMP.green : LAMP.off);
    arrow(ctx, 40, -6, 54, 1, r ? LAMP.green : LAMP.off);
    text(ctx, l && r ? 'HAZARD' : 'TURN', 0, 50, 12, l && r ? LAMP.amber : COLORS.dim);
  },
};
