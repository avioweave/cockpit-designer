// altimeter.js - altimeter: how high the airplane is, in feet, read like a clock with three hands.
//
// Reads state.altitude (feet, the number the altimeter should show) and state.baro (the altimeter setting in
// inches of mercury, shown in the small window). This gauge does not do the air-pressure math itself: give it
// the altitude you want shown. (Rule of thumb from the FAA handbook: 1 inch of mercury is about 1,000 feet.)

import { startDial, tick, text, fine, polar, needle, num, circle, COLORS } from '../draw/dial.js';

// Clock angles of the three hands for an altitude. Exported so tests (and curious readers) can check them.
//   long hand:   hundreds of feet   (one turn = 1,000 ft)
//   short hand:  thousands of feet  (one turn = 10,000 ft)
//   thin hand:   ten-thousands      (one turn = 100,000 ft)
export function altimeterHands(altitude) {
  const a = Math.max(0, num(altitude));   // a real altimeter can read below zero; this simple dial stops at 0
  return {
    hundreds: ((a % 1000) / 1000) * 360,
    thousands: ((a % 10000) / 10000) * 360,
    tenThousands: ((a % 100000) / 100000) * 360,
  };
}

export default {
  type: 'altimeter',
  title: 'Altimeter',
  reads: ['altitude', 'baro'],
  about:
    'How high you are, in feet, read like a clock with three hands: the long hand counts hundreds of feet, the ' +
    'short wide hand thousands, the thin hand ten-thousands. 3,500 ft = short hand past 3, long hand on 5. The ' +
    'small window shows the altimeter setting (local air pressure, e.g. 29.92 inches of mercury) that the pilot ' +
    'dials in so the altitude is right; air pressure changes with the weather.',
  options: {
    showBaro: true,
  },
  draw(ctx, w, h, state, o) {
    startDial(ctx, w, h);
    for (let i = 0; i < 50; i++) tick(ctx, i * 7.2, i % 5 ? 7 : 14, i % 5 ? 1.5 : 3);
    for (let n = 0; n < 10; n++) text(ctx, n, ...polar(70, n * 36), 18);
    text(ctx, 'ALT', -42, 0, 11, COLORS.dim);
    fine(ctx, '100 FEET', 0, 40, 9);
    if (o.showBaro) {
      // the altimeter setting window (often called the Kollsman window), on the right
      ctx.fillStyle = '#000'; ctx.fillRect(22, -10, 46, 20);
      ctx.strokeStyle = COLORS.dim; ctx.lineWidth = 1; ctx.strokeRect(22, -10, 46, 20);
      text(ctx, num(state.baro, 29.92).toFixed(2), 45, 0, 12);
    }
    const hands = altimeterHands(state.altitude);
    needle(ctx, hands.tenThousands, 88, { width: 2.5, hub: 0 });              // thin: ten-thousands
    needle(ctx, hands.thousands, 52, { width: 12, hub: 0 });                  // short and wide: thousands
    needle(ctx, hands.hundreds, 86, { width: 6, hub: 7 });                    // long: hundreds
    ctx.fillStyle = '#222'; circle(ctx, 3); ctx.fill();
  },
};
