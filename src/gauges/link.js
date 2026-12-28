// link.js - radio link quality between the remote control and the craft (drone, submarine), as signal bars.
// Reads state.link (percent, 0-100).
import { startDial, text, num, clamp, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'link',
  title: 'Radio link',
  category: 'Electric and hobby',
  reads: ['link'],
  about:
    'How strong the radio link to the craft is: more bars = better. Distance, walls, trees and water weaken it. ' +
    'When it gets low, turn back toward yourself; below about 10% it shows LINK LOST and many craft start to come ' +
    'home on their own.',
  options: { lost: 10 },
  demo: { link: [35, 100] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const q = clamp(num(s.link), 0, 100);
    text(ctx, 'LINK', 0, -60, 12, COLORS.dim);
    for (let i = 0; i < 5; i++) {
      const bh = 14 + i * 12, x = -50 + i * 21;
      ctx.fillStyle = q >= i * 20 + 10 ? (q < 40 ? LAMP.amber : LAMP.green) : '#2b3138';
      ctx.fillRect(x, 26 - bh, 15, bh);
    }
    const lost = q < o.lost;
    text(ctx, lost ? 'LINK LOST' : `${Math.round(q)}%`, 0, 52, lost ? 13 : 16, lost ? LAMP.red : COLORS.text);
  },
};
