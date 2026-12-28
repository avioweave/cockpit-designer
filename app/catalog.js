// catalog.js - every gauge the designer offers: the cockpit library's gauges plus this repo's extra ones
// (src/gauges/), registered into the library's own list so drawGauge() draws them all the same way.

import { GAUGES, registerGauge, drawGauge, mergeOptions } from '../vendor/avioweave-cockpit/src/index.js';
import { EXTRA_GAUGES } from '../src/gauges/index.js';

// Palette groups for library gauges that do not say their own category.
const LIBRARY_CATEGORY = {
  airspeed: 'Flight', attitude: 'Flight', altimeter: 'Flight', 'turn-coordinator': 'Flight', heading: 'Flight',
  'vertical-speed': 'Flight', clock: 'Flight', flaps: 'Flight', tachometer: 'Engine', oil: 'Engine', fuel: 'Engine',
};
export const CATEGORY_ORDER = ['Flight', 'Engine', 'Rotorcraft', 'Balloon and airship', 'Road', 'Road and rail', 'Rail', 'Steam', 'Marine', 'Electric and hobby', 'Holiday', 'Controls', 'Other'];

// Library gauges keep their own definition if a later library version adds one with the same type name.
for (const g of EXTRA_GAUGES) if (!GAUGES[g.type]) registerGauge(g);

export const categoryOf = (g) => g.category || LIBRARY_CATEGORY[g.type] || 'Other';
export const fromLibrary = (type) => !EXTRA_GAUGES.some((g) => g.type === type && GAUGES[type] === g);

export function gaugeList() {
  return Object.values(GAUGES)
    .map((g) => ({ type: g.type, title: g.title || g.type, about: g.about || '', reads: g.reads || [], category: categoryOf(g), library: fromLibrary(g.type) }))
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

export { GAUGES, drawGauge, mergeOptions };
