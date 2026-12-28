// heading.js - heading indicator: which way the nose points, as a compass direction.
//
// Reads state.heading (degrees: 0 = north, 90 = east, 180 = south, 270 = west) and, if given,
// state.headingBug (a marker the pilot sets on the heading they want to fly).

import { startDial, tick, text, polar, num, COLORS } from '../draw/dial.js';

const RAD = Math.PI / 180;
const RIM_TOP = 82;   // tip of the lubber-line triangle, just inside the tick marks
const LABELS = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

export default {
  type: 'heading',
  title: 'Heading',
  reads: ['heading', 'headingBug'],
  about:
    'Which way the nose points: read the number under the line at the top. N = north (0), E = east (90), ' +
    'S = south (180), W = west (270); the other numbers drop a zero (12 = 120 degrees). It is a gyroscope, ' +
    'steadier than a magnetic compass, but it slowly drifts, so pilots reset it to the compass about every 15 ' +
    'minutes. The orange marker (if shown) is the heading bug: the heading the pilot wants.',
  options: {},
  draw(ctx, w, h, state) {
    startDial(ctx, w, h);
    const heading = num(state.heading);

    // the compass card turns: when you fly east (90), the card turns left so "E" is at the top
    ctx.save();
    ctx.rotate(-heading * RAD);
    for (let d = 0; d < 360; d += 5) tick(ctx, d, d % 10 ? 6 : 12, d % 30 ? 1.5 : 2.5);
    for (let d = 0; d < 360; d += 30) {
      const [x, y] = polar(70, d);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(d * RAD);          // letters stand up along the rim
      text(ctx, LABELS[d] || d / 10, 0, 0, LABELS[d] ? 20 : 16);
      ctx.restore();
    }
    if (Number.isFinite(state.headingBug)) {
      ctx.save();
      ctx.rotate(state.headingBug * RAD);
      ctx.fillStyle = COLORS.airplane;
      ctx.fillRect(-7, -99, 14, 8);
      ctx.restore();
    }
    ctx.restore();

    // fixed parts: the lubber line (the mark you read under) and a little airplane pointing up
    ctx.fillStyle = COLORS.airplane;
    ctx.beginPath(); ctx.moveTo(0, -RIM_TOP); ctx.lineTo(-6, -RIM_TOP - 12); ctx.lineTo(6, -RIM_TOP - 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = COLORS.airplane; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -28); ctx.lineTo(0, 26);         // body
    ctx.moveTo(-26, -2); ctx.lineTo(26, -2);       // wings
    ctx.moveTo(-10, 20); ctx.lineTo(10, 20);       // tail
    ctx.stroke();
    ctx.lineCap = 'butt';
  },
};
