// gauges/index.js - the list of gauges, and one function to draw any of them.
//
// A gauge is a plain object:
//   {
//     type: 'airspeed',          // the name used in dashboard configs
//     title: 'Airspeed',         // a short name for people
//     reads: ['airspeed'],       // which state fields it uses (for documentation and the demo)
//     about: '...',              // plain-words explanation shown by the demo
//     options: { ... },          // defaults; a config's "options" are merged over these
//     draw(ctx, w, h, state, options) { ... }   // paint the box (0, 0, w, h)
//   }
// To add your own gauge, write an object like that and call registerGauge(myGauge).

import airspeed from './airspeed.js';
import attitude from './attitude.js';
import altimeter from './altimeter.js';
import turnCoordinator from './turn-coordinator.js';
import heading from './heading.js';
import verticalSpeed from './vertical-speed.js';
import tachometer from './tachometer.js';
import fuel from './fuel.js';
import oil from './oil.js';
import flaps from './flaps.js';
import clock from './clock.js';

export const GAUGES = {};

export function registerGauge(gauge) {
  if (!gauge || typeof gauge.type !== 'string' || typeof gauge.draw !== 'function') {
    throw new TypeError('a gauge needs a string `type` and a `draw(ctx, w, h, state, options)` function');
  }
  GAUGES[gauge.type] = gauge;
  return gauge;
}

[airspeed, attitude, altimeter, turnCoordinator, heading, verticalSpeed, tachometer, fuel, oil, flaps, clock]
  .forEach(registerGauge);

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Config options over gauge defaults. Nested objects merge key by key; arrays (like `arcs`) are replaced
// whole, so a config's arcs list is exactly the arcs you get.
export function mergeOptions(defaults = {}, overrides = {}) {
  const out = { ...defaults };
  for (const [k, v] of Object.entries(overrides || {})) {
    out[k] = isPlainObject(v) && isPlainObject(defaults[k]) ? mergeOptions(defaults[k], v) : v;
  }
  return out;
}

// Draw one gauge into the box (0, 0, w, h) of a 2D context. An unknown type draws a labeled empty box
// instead of throwing, so one typo in a config doesn't blank the whole dashboard.
export function drawGauge(ctx, w, h, type, state = {}, options = {}) {
  const gauge = GAUGES[type];
  ctx.save();
  try {
    if (!gauge) {
      ctx.strokeStyle = '#e03030'; ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = '#e03030';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`unknown gauge "${type}"`, w / 2, h / 2);
    } else {
      gauge.draw(ctx, w, h, state, mergeOptions(gauge.options, options));
    }
  } finally {
    ctx.restore();
  }
}
