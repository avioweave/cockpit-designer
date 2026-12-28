// sim.js - pretend numbers so the gauges move while you design. Not a vehicle model: each field glides back and
// forth inside a believable range, every field at its own pace, so a whole dashboard looks alive.
//
//   demoState(seconds, gauges)        -> state for "demo run" at time t
//   levelState(level, gauges)         -> state for the manual slider (0 = low end of every range, 1 = high end)
// Ranges come from each gauge's optional `demo` field, else from LIBRARY_RANGES below.
//   demo: { field: [min, max] }          glide between min and max
//         { field: [min, max, 'int'] }   whole numbers only (notches, counts)
//         { field: 'blink' }             on/off about once a second (turn signals)
//         { field: 'pulse' }             short bursts (a balloon burner)
//         { field: 'slow' }              on/off every few seconds
//         { field: 5 }                   always 5

export const LIBRARY_RANGES = {
  airspeed: [70, 120], pitch: [-5, 8], bank: [-25, 25], altitude: [1500, 4500], turnRate: [-3, 3], slip: [-0.3, 0.3],
  heading: [0, 359], headingBug: 90, verticalSpeed: [-700, 800], rpm: [2000, 2600], fuelLeft: [8, 22], fuelRight: [9, 23],
  oilTemp: [150, 200], oilPressure: [55, 80], flaps: [0, 20], baro: 29.92,
  // cockpit library 0.2.0 fields: engine, electrics, radios, autopilot and the glass panel's map
  manifold: [18, 25], fuelFlow: [7, 10], egt: [1250, 1450], cht: [320, 380], volts: [27.6, 28.4], amps: [-1, 6],
  suction: [4.8, 5.2], navCourse: 90, navBearing: [80, 100], navDistance: [6, 14], glideslope: [-0.5, 0.5],
  adfBearing: [-40, 40], altitudeBug: 3000, vsBug: 500, airspeedTrend: [-4, 4], fdPitch: [-2, 4], fdBank: [-15, 15],
  posX: [-3, 3], posY: [-3, 3], mapRange: 5,
  master: 1, avionics1: 1, avionics2: 1, beacon: 1, navLights: 1, strobe: 1, fuelPump: 0, magnetos: 3,
  apOn: 1, apHdg: 1, apAlt: 1,
};

// a stable number 0..1 from a field name, so each field gets its own phase and speed
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

export function rangesFor(gauges) {
  const out = { ...LIBRARY_RANGES };
  for (const g of gauges) Object.assign(out, g.demo || {});
  return out;
}

const pick = (spec, f, t) => {
  if (typeof spec === 'number') return spec;
  if (spec === 'blink') return Math.floor(t * 1.6) % 2;
  if (spec === 'pulse') return (t % 5) < 1.4 ? 1 : 0;
  if (spec === 'slow') return Math.floor(t / 4) % 2;
  if (Array.isArray(spec)) {
    const v = spec[0] + f * (spec[1] - spec[0]);
    return spec[2] === 'int' ? Math.round(v) : v;
  }
  return 0;
};

export function demoState(t, gauges, now = 10 * 3600) {
  const state = { time: now + t };
  for (const [k, spec] of Object.entries(rangesFor(gauges))) {
    const h = hash(k);
    const f = k === 'heading' ? ((t * 4 + h * 360) % 360) / 359 : 0.5 + 0.5 * Math.sin(t * (0.25 + h * 0.5) + h * 6.283);
    state[k] = pick(spec, f, t + h * 3);
  }
  return state;
}

export function levelState(level, gauges, now = 10 * 3600) {
  const state = { time: now };
  for (const [k, spec] of Object.entries(rangesFor(gauges))) {
    state[k] = typeof spec === 'string' ? (level > 0.5 ? 1 : 0) : pick(spec, level, 0);
  }
  return state;
}
