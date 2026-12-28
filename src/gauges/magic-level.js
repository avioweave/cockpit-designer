// magic-level.js - holiday sleigh: how much flying magic is left. Whimsical, made up.
// Reads state.magic (0 = none, 1 = full).
import { startDial, text, fine, clamp, num, COLORS } from '../draw/kit.js';

const RAD = Math.PI / 180;
function star(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = i * 36 * RAD;
    ctx[i ? 'lineTo' : 'moveTo'](Math.sin(a) * rr, -Math.cos(a) * rr);
  }
  ctx.closePath();
}

export default {
  type: 'magic-level',
  title: 'Magic level',
  category: 'Holiday',
  reads: ['magic'],
  about:
    'A just-for-fun sleigh gauge: the star fills with gold as the flying magic tops up, and drains as the night ' +
    'goes on. Below a quarter it turns pale: time to head home.',
  options: { low: 0.25 },
  demo: { magic: [0.2, 1] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const f = clamp(num(s.magic), 0, 1);
    ctx.save();
    ctx.translate(0, -6);
    star(ctx, 62);
    ctx.fillStyle = '#20262d'; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = f < o.low ? '#d9d3b0' : '#f5c542';
    ctx.fillRect(-70, 52 - 104 * f, 140, 104 * f + 20);
    ctx.restore();
    star(ctx, 62);
    ctx.strokeStyle = '#f7e7a1'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    for (const [x, y] of [[-62, -58], [64, -50], [-70, 30], [70, 34]]) { ctx.fillStyle = '#f7e7a1'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 2 * Math.PI); ctx.fill(); }
    text(ctx, `${Math.round(f * 100)}%`, 0, 64, 14, COLORS.text);
    fine(ctx, 'MAGIC', 0, 84, 9);
  },
};
