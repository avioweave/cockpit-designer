// ballast.js - ballast tank of a radio-controlled submarine: how much water is in it.
// Reads state.ballast (0 = empty, floats at the surface; 1 = flooded, ready to dive). Hobby display.
import { startDial, text, readout, clamp, num, COLORS } from '../draw/kit.js';

export default {
  type: 'ballast',
  title: 'Ballast tank',
  category: 'Marine',
  reads: ['ballast'],
  about:
    'A submarine dives by letting water into its ballast tank and surfaces by pushing the water out. Empty = it ' +
    'floats; full = heavy enough to dive. The picture shows the water in the tank.',
  options: {},
  demo: { ballast: [0.05, 0.95] },
  draw(ctx, w, h, s) {
    startDial(ctx, w, h);
    const f = clamp(num(s.ballast), 0, 1);
    text(ctx, 'BALLAST', 0, -56, 12, COLORS.dim);
    const x = -62, y = -36, bw = 124, bh = 60, r = 28;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + bw - r, y); ctx.arc(x + bw - r, y + r + 2, r + 2, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x + r, y + bh); ctx.arc(x + r, y + r + 2, r + 2, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
    };
    path(); ctx.fillStyle = '#0b0e12'; ctx.fill();
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = '#2f78c4'; ctx.fillRect(x - 4, y + (bh + 4) * (1 - f), bw + 8, (bh + 4) * f + 4);
    ctx.restore();
    path(); ctx.strokeStyle = '#9aa4ae'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, 'EMPTY', -40, 40, 10, f < 0.5 ? COLORS.text : COLORS.dim);
    text(ctx, 'FLOOD', 40, 40, 10, f >= 0.5 ? COLORS.text : COLORS.dim);
    readout(ctx, `${Math.round(f * 100)}%`, 0, 66, 13, '#9ef0ff', 4);
  },
};
