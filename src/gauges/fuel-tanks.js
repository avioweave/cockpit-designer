// fuel-tanks.js - propane tanks of a hot-air balloon, one bar per tank.
// Reads state.fuelTank1, fuelTank2, fuelTank3 (0 = empty, 1 = full). Source: FAA Balloon Flying Handbook
// (FAA-H-8083-11), fuel system. The low-fuel mark is made up: follow your flight manual.
import { startDial, text, bar, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'fuel-tanks',
  title: 'Propane tanks',
  category: 'Balloon and airship',
  reads: ['fuelTank1', 'fuelTank2', 'fuelTank3'],
  about:
    'How full each propane tank in the basket is. Balloon pilots switch tanks during the flight and plan to land ' +
    'with a reserve; a bar turns red when its tank is low.',
  options: { tanks: 3, low: 0.25, title: 'PROPANE' },
  demo: { fuelTank1: [0.3, 0.9], fuelTank2: [0.15, 0.6], fuelTank3: [0.7, 1] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const n = Math.max(1, Math.min(4, o.tanks));
    const bw = 22, gap = 12, total = n * bw + (n - 1) * gap;
    text(ctx, o.title, 0, -64, 12, COLORS.dim);
    for (let i = 0; i < n; i++) {
      const x = -total / 2 + i * (bw + gap);
      const f = num(s[`fuelTank${i + 1}`]);
      bar(ctx, x, -48, bw, 78, f, COLORS.green, { warnBelow: o.low, warnColor: LAMP.red });
      text(ctx, String(i + 1), x + bw / 2, 44, 13);
      text(ctx, `${Math.round(Math.max(0, Math.min(1, f)) * 100)}`, x + bw / 2, 62, 11, COLORS.dim);
    }
  },
};
