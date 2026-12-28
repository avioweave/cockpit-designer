// attitude.js - attitude indicator (artificial horizon): which way the nose points and how far the wings tilt.
//
// Reads state.pitch (degrees, + = nose up) and state.bank (degrees, + = right wing down).
// The little orange airplane never moves: it is you. The blue sky / brown ground picture moves behind it,
// exactly like the real horizon seen through the windshield.

import { startDial, circle, tick, text, clamp, num, polar, RIM, COLORS } from '../draw/dial.js';

const RAD = Math.PI / 180;

export default {
  type: 'attitude',
  title: 'Attitude',
  reads: ['pitch', 'bank'],
  about:
    'A picture of the airplane against the horizon. The orange airplane is you; the blue (sky) and brown ' +
    '(ground) move behind it just like the real horizon. Horizon below the little wings = nose up; horizon ' +
    'tilted = wings banked. The marks at the top show the bank angle (10, 20, 30, 60 degrees). Pilots use it ' +
    'when clouds hide the real horizon.',
  options: {
    pitchRange: 30,      // degrees shown from the middle to the rim; real instruments show about 20-30
    ladderEvery: 5,      // a pitch line each 5 degrees (numbers on each 10)
  },
  draw(ctx, w, h, state, o) {
    startDial(ctx, w, h);
    const pitch = clamp(num(state.pitch), -90, 90);
    const bank = num(state.bank);
    const pxPerDegree = (RIM * 0.9) / o.pitchRange;

    // --- the moving card: sky, ground, horizon line, pitch ladder, bank pointer
    ctx.save();
    circle(ctx, RIM - 1); ctx.clip();           // keep the sky and ground inside the dial
    ctx.rotate(-bank * RAD);                    // bank right: the horizon tilts the other way
    const y0 = pitch * pxPerDegree;             // nose up: the horizon drops below the little airplane
    ctx.fillStyle = COLORS.sky; ctx.fillRect(-3 * RIM, y0 - 6 * RIM, 6 * RIM, 6 * RIM);
    ctx.fillStyle = COLORS.ground; ctx.fillRect(-3 * RIM, y0, 6 * RIM, 6 * RIM);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-3 * RIM, y0); ctx.lineTo(3 * RIM, y0); ctx.stroke();
    // the pitch ladder: a rung each `ladderEvery` degrees, numbers each 10, only in the middle window so it
    // stays clear of the bank scale around the rim
    const WINDOW = RIM * 0.72;
    for (let p = -90; p <= 90; p += o.ladderEvery) {
      if (p === 0) continue;
      const y = y0 - p * pxPerDegree;
      const numbered = p % 10 === 0;
      const half = numbered ? 22 : 11;
      if (Math.hypot(numbered ? half + 18 : half, y) > WINDOW) continue;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
      if (numbered) text(ctx, Math.abs(p), half + 11, y, 10, '#fff');
    }

    // the bank pointer rides on the card, so it shows the bank angle against the fixed scale below
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(0, -RIM + 18); ctx.lineTo(-6, -RIM + 28); ctx.lineTo(6, -RIM + 28); ctx.closePath(); ctx.fill();
    ctx.restore();

    // --- fixed bank scale: 10, 20, 30, 45, 60 degrees each side, triangle at zero
    for (const a of [10, 20, 30, 45, 60]) {
      for (const s of [-1, 1]) tick(ctx, a * s, a % 30 === 0 ? 14 : 8, a % 30 === 0 ? 3 : 2, '#fff');
    }
    ctx.fillStyle = '#fff';
    const [lx, ly] = polar(RIM - 3, -4), [rx, ry] = polar(RIM - 3, 4);
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx, ry); ctx.lineTo(0, -RIM + 14); ctx.closePath(); ctx.fill();

    // --- the little airplane (fixed): two wings and a dot
    ctx.strokeStyle = COLORS.airplane; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-52, 0); ctx.lineTo(-18, 0); ctx.lineTo(-9, 8);
    ctx.moveTo(52, 0); ctx.lineTo(18, 0); ctx.lineTo(9, 8);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = COLORS.airplane; circle(ctx, 4); ctx.fill();
  },
};
