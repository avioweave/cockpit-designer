// nacelle-angle.js - tilt-rotor nacelle angle: 0 = rotors facing forward (airplane mode), 90 = facing up (hover).
// Reads state.nacelleAngle (degrees). Source: general tilt-rotor descriptions (e.g. Wikipedia, "Tiltrotor").
import { startDial, text, fine, readout, polar, clamp, num, COLORS } from '../draw/kit.js';

const RAD = Math.PI / 180;

export default {
  type: 'nacelle-angle',
  title: 'Nacelle angle',
  category: 'Rotorcraft',
  reads: ['nacelleAngle'],
  about:
    'Which way the tilting rotors point. At 90 degrees they face up and the craft hovers like a helicopter; at 0 ' +
    'they face forward and the wing carries it like an airplane. In between it is converting from one to the ' +
    'other, and the speed must stay inside the limits for that angle.',
  options: { max: 95 },
  demo: { nacelleAngle: [0, 90] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const a = clamp(num(s.nacelleAngle), 0, o.max);
    const cx = -30, cy = 30;                      // pivot in the lower left, the scale is a quarter circle
    ctx.save();
    ctx.translate(cx, cy);
    for (let d = 0; d <= 90; d += 15) {
      const clock = 90 - d;
      tickAt(ctx, clock, d % 30 === 0 ? 14 : 7);
      if (d % 30 === 0) text(ctx, d, ...polar(92, clock), 13);
    }
    // the nacelle: a pod with a rotor disk at its tip
    ctx.rotate((-a) * RAD);
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(58, -7); ctx.lineTo(63, 0); ctx.lineTo(58, 7); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = COLORS.airplane; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(66, -22); ctx.lineTo(66, 22); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#444b53'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 2 * Math.PI); ctx.fill();
    readout(ctx, `${Math.round(a)}\u00b0`, -30, 60, 13, '#9ef0ff', 3);
    fine(ctx, 'NACELLE', -30, 80, 9);
  },
};

function tickAt(ctx, clock, len) {
  const [x1, y1] = polar(112, clock), [x2, y2] = polar(112 - len, clock);
  ctx.strokeStyle = COLORS.text; ctx.lineWidth = len > 8 ? 3 : 1.5;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
