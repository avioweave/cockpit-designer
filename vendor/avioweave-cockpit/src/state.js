// state.js - the plain object of numbers the gauges read.
//
// You never have to send everything: update({ airspeed: 95 }) changes only the airspeed. Fields that are
// not plain finite numbers are ignored, so a stray undefined or NaN from a simulator can't break a gauge.

// Every field any built-in gauge reads, with the value it starts at (an airplane parked with the engine off).
export const DEFAULT_STATE = Object.freeze({
  airspeed: 0,        // knots (nautical miles per hour) through the air          -> airspeed
  pitch: 0,           // degrees, + = nose up                                       -> attitude
  bank: 0,            // degrees, + = right wing down                               -> attitude
  altitude: 0,        // feet, what the altimeter should show                       -> altimeter
  baro: 29.92,        // altimeter setting, inches of mercury                       -> altimeter
  turnRate: 0,        // degrees per second, + = turning right                      -> turn coordinator
  slip: 0,            // ball position, -1 (left) .. 0 (centered) .. +1 (right)     -> turn coordinator
  heading: 0,         // degrees, 0 = north, 90 = east                              -> heading
  headingBug: null,   // degrees, or null for no bug                                -> heading
  verticalSpeed: 0,   // feet per minute, + = climbing                              -> vertical speed
  rpm: 0,             // engine revolutions per minute                              -> tachometer
  fuelLeft: 0,        // fuel in the left tank (gallons by default)                 -> fuel
  fuelRight: 0,       // fuel in the right tank                                     -> fuel
  oilTemp: 50,        // degrees Fahrenheit                                         -> oil
  oilPressure: 0,     // pounds per square inch                                     -> oil
  flaps: 0,           // degrees, 0 = up                                            -> flaps
  time: 0,            // seconds since midnight, local time                         -> clock
});

// A new state with `changes` applied over `state`. Headings are wrapped into 0..360.
export function mergeState(state, changes = {}) {
  const out = { ...state };
  for (const [key, value] of Object.entries(changes || {})) {
    if (key === 'headingBug' && value === null) { out.headingBug = null; continue; }
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    out[key] = key === 'heading' || key === 'headingBug' ? ((value % 360) + 360) % 360 : value;
  }
  return out;
}
