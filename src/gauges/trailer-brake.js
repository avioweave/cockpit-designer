// trailer-brake.js - electric trailer brake controller display: gain setting and braking output.
// Reads state.trailerGain (the gain knob, 0-10), state.trailerOutput (0-1, how hard the trailer brakes are applied
// now) and state.trailerConnected (1 = trailer brakes sensed). Source: general descriptions of in-cab trailer
// brake controllers (e.g. Wikipedia, "Trailer brake controller").
import { startDial, text, fine, readout, clamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'trailer-brake',
  title: 'Trailer brake controller',
  category: 'Road',
  reads: ['trailerGain', 'trailerOutput', 'trailerConnected'],
  about:
    'Electric brakes on a heavy trailer (like a big RV) are worked from the truck. GAIN is how strongly the ' +
    'trailer brakes at full pedal: set it so the trailer stops with the truck without its wheels locking. The bar ' +
    'shows the braking output right now. If no trailer is sensed it says so.',
  options: {},
  demo: { trailerGain: 6.5, trailerOutput: [0, 0.7], trailerConnected: 1 },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const gain = clamp(num(s.trailerGain), 0, 10), out = clamp(num(s.trailerOutput), 0, 1);
    const on = num(s.trailerConnected) > 0.5;
    fine(ctx, 'TRAILER BRAKE', 0, -70, 10);
    readout(ctx, gain.toFixed(1), 0, -42, 22, '#9ef0ff', 3);
    text(ctx, 'GAIN', 0, -16, 11, COLORS.dim);
    const x0 = -60, bw = 120, y = 4, bh = 16;
    ctx.fillStyle = '#0a0c0f'; ctx.fillRect(x0, y, bw, bh);
    ctx.fillStyle = LAMP.amber; ctx.fillRect(x0, y, bw * out, bh);
    ctx.strokeStyle = '#6b747e'; ctx.lineWidth = 2; ctx.strokeRect(x0, y, bw, bh);
    text(ctx, `OUTPUT ${Math.round(out * 100)}%`, 0, 38, 11, COLORS.dim);
    text(ctx, on ? 'CONNECTED' : 'NO TRAILER', 0, 64, 11, on ? COLORS.green : LAMP.red);
  },
};
