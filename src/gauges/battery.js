// battery.js - battery charge for electric craft (drones, submarines, electric aircraft): percent and volts.
// Reads state.battery (0 = empty, 1 = full) and state.batteryVolts.
import { startDial, text, fine, readout, clamp, num, COLORS, LAMP } from '../draw/kit.js';

export default {
  type: 'battery',
  title: 'Battery',
  category: 'Electric and hobby',
  reads: ['battery', 'batteryVolts'],
  about:
    'How much charge is left in the battery, with its voltage. Plan to be landed (or surfaced) before it turns ' +
    'red: lithium batteries lose power quickly near empty and are damaged by running flat.',
  options: { low: 0.2, warn: 0.35 },
  demo: { battery: [0.25, 0.95], batteryVolts: [14.4, 16.6] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const f = clamp(num(s.battery), 0, 1);
    const fill = f < o.low ? LAMP.red : f < o.warn ? LAMP.amber : LAMP.green;
    text(ctx, 'BATTERY', 0, -58, 12, COLORS.dim);
    const x = -52, y = -38, bw = 96, bh = 44;
    ctx.fillStyle = '#0b0e12'; ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = fill; ctx.fillRect(x + 5, y + 5, (bw - 10) * f, bh - 10);
    ctx.strokeStyle = '#c9d0d7'; ctx.lineWidth = 3; ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = '#c9d0d7'; ctx.fillRect(x + bw, y + 13, 8, bh - 26);
    readout(ctx, `${Math.round(f * 100)}%`, 0, 32, 18, '#9ef0ff', 4);
    fine(ctx, `${num(s.batteryVolts).toFixed(1)} V`, 0, 62, 11, COLORS.text);
  },
};
