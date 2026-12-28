// engine-telegraph.js - engine order telegraph: the bridge tells the engine room which way and how fast.
// Reads state.telegraph (-3 full astern ... 0 stop ... +3 full ahead). Source: Wikipedia, "Engine order telegraph".
import { startDial, text, fine, polar, clamp, num, needle, COLORS, LAMP } from '../draw/kit.js';

const ORDERS = { '-3': 'FULL', '-2': 'HALF', '-1': 'SLOW', '0': 'STOP', '1': 'SLOW', '2': 'HALF', '3': 'FULL' };
const STEP = 26;   // degrees between orders

export default {
  type: 'engine-telegraph',
  title: 'Engine telegraph',
  category: 'Marine',
  reads: ['telegraph'],
  about:
    'How the pilot of a steamboat tells the engineer what to do: STOP, or SLOW, HALF or FULL, AHEAD (forward) ' +
    'or ASTERN (backward). The pointer shows the order; the engineer sets the engine to match and answers back.',
  options: {},
  demo: { telegraph: [-1, 3, 'int'] },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const t = clamp(Math.round(num(s.telegraph)), -3, 3);
    for (let i = -3; i <= 3; i++) {
      const a = i * STEP;
      ctx.fillStyle = i === 0 ? '#3b4148' : i > 0 ? 'rgba(47,178,74,0.28)' : 'rgba(224,48,48,0.28)';
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, 96, (a - STEP / 2 - 90) * Math.PI / 180, (a + STEP / 2 - 90) * Math.PI / 180);
      ctx.closePath(); ctx.fill();
      ctx.save();
      const [x, y] = polar(76, a);
      ctx.translate(x, y); ctx.rotate(a * Math.PI / 180);
      text(ctx, ORDERS[i], 0, 0, 10, i === t ? COLORS.text : COLORS.dim);
      ctx.restore();
    }
    text(ctx, 'ASTERN', -50, 28, 12, LAMP.red);
    text(ctx, 'AHEAD', 50, 28, 12, COLORS.green);
    fine(ctx, 'TELEGRAPH', 0, 52, 10);
    const word = t === 0 ? 'STOP' : `${ORDERS[t]} ${t > 0 ? 'AHEAD' : 'ASTERN'}`;
    text(ctx, word, 0, 72, 12, t > 0 ? COLORS.green : t < 0 ? LAMP.red : COLORS.text);
    needle(ctx, t * STEP, 60, { width: 8, fill: COLORS.airplane, tail: 0.1, hub: 9 });
  },
};
