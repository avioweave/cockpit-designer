// speedometer.js - road speedometer with an odometer window.
// Reads state.speed (miles per hour, or km/h with options.unit 'KM/H') and state.odometer (miles or km).
// Source: FMVSS No. 101, 49 CFR 571.101 (controls and displays), which lists the speedometer.
import { startDial, ticks, needle, text, angleFor, num, COLORS, readout } from '../draw/kit.js';

export default {
  type: 'speedometer',
  title: 'Speedometer',
  category: 'Road',
  reads: ['speed', 'odometer'],
  about:
    'How fast the vehicle is going over the ground, in miles per hour, with the odometer (total distance) in the ' +
    'window below. Set options.max and options.unit for other vehicles: a locomotive or a tractor tops out lower.',
  options: { max: 140, every: 5, major: 20, unit: 'MPH' },
  demo: { speed: [25, 70], odometer: [12840, 12860] },
  draw(ctx, w, h, s, o) {
    startDial(ctx, w, h);
    const scale = { min: 0, max: o.max, start: 225, end: 495 };
    ticks(ctx, scale, { every: o.every, major: o.major, labelSize: o.max >= 100 ? 13 : 15 });
    text(ctx, o.unit, 0, 30, 12, COLORS.dim);
    readout(ctx, String(Math.floor(num(s.odometer))).padStart(6, '0'), 0, 56, 12, '#e8e2c8', 6);
    needle(ctx, angleFor(s.speed, scale), 86, { fill: '#ff6a3d' });
  },
};
