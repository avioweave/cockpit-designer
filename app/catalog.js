// catalog.js - every gauge the designer offers: the cockpit library's gauges plus this repo's extra ones
// (src/gauges/), registered into the library's own list so drawGauge() draws them all the same way.

import {
  GAUGES, registerGauge, drawGauge, mergeOptions, controlsOf, controlAt, applyControl, frameOf, mergeState,
} from '../vendor/avioweave-cockpit/src/index.js';
import { EXTRA_GAUGES } from '../src/gauges/index.js';

// Palette groups for library gauges (the library does not say). A library gauge missing here lands in 'Other'
// and a unit test fails, so each new library release gets sorted in on purpose.
export const LIBRARY_CATEGORY = {
  airspeed: 'Flight', attitude: 'Flight', altimeter: 'Flight', 'turn-coordinator': 'Flight', heading: 'Flight',
  'vertical-speed': 'Flight', clock: 'Flight', compass: 'Flight',
  hsi: 'Navigation', vor: 'Navigation', adf: 'Navigation', autopilot: 'Navigation',
  pfd: 'Glass displays', mfd: 'Glass displays', 'engine-strip': 'Glass displays',
  tachometer: 'Engine', oil: 'Engine', fuel: 'Engine', 'manifold-pressure': 'Engine', 'fuel-flow': 'Engine', 'egt-cht': 'Engine',
  ammeter: 'Electrical and systems', suction: 'Electrical and systems', annunciator: 'Electrical and systems',
  switches: 'Switches and controls', magnetos: 'Switches and controls', trim: 'Switches and controls',
  flaps: 'Switches and controls', 'gear-lights': 'Switches and controls',
};
export const CATEGORY_ORDER = ['Flight', 'Navigation', 'Glass displays', 'Engine', 'Electrical and systems', 'Switches and controls',
  'Rotorcraft', 'Balloon and airship', 'Road', 'Road and rail', 'Rail', 'Steam', 'Marine', 'Electric and hobby', 'Holiday', 'Other'];

// Old gauge type names that now open as another gauge, so layouts saved by an older designer keep loading:
//   { oldType: { type: newType, options: { ... } } }      (options go under the layout's own options)
// normalizeLayout (model.js) applies it. Empty in 0.2.0: none of the library's new gauges does the same job as
// one of ours (README, "Gauges", explains each candidate). When one does, delete our file and add a line here.
export const TYPE_ALIASES = {};

// A library gauge keeps its own definition if a later library version adds one with the same type name as ours.
const shadowed = [];
for (const g of EXTRA_GAUGES) {
  if (GAUGES[g.type]) shadowed.push(g.type); else registerGauge(g);
}
export const SHADOWED = shadowed;   // our gauges the library now has under the same name (a test keeps it empty)

export const categoryOf = (g) => g.category || LIBRARY_CATEGORY[g.type] || 'Other';
export const fromLibrary = (type) => !EXTRA_GAUGES.some((g) => g.type === type && GAUGES[type] === g);

// Width / height of a gauge's box: 1 for round gauges, the frame's ratio for rectangular ones.
export function aspectOf(type, options = {}) {
  const f = GAUGES[type] ? frameOf(type, options) : null;
  return f ? f.width / f.height : 1;
}

export function gaugeList() {
  return Object.values(GAUGES)
    .map((g) => ({
      type: g.type, title: g.title || g.type, about: g.about || '', reads: g.reads || [], category: categoryOf(g),
      library: fromLibrary(g.type), controls: controlsOf(g.type).length, aspect: aspectOf(g.type),
    }))
    .sort((a, b) => (CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)) || a.title.localeCompare(b.title));
}

export const gaugeTypes = () => Object.keys(GAUGES);

// Case-insensitive search over title, type, category and the about text; every word must match.
export function searchGauges(query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return gaugeList().filter((g) => {
    const hay = `${g.title} ${g.type} ${g.category} ${g.about} ${g.reads.join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export { GAUGES, drawGauge, mergeOptions, controlsOf, controlAt, applyControl, frameOf, mergeState };
