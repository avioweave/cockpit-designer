// units.js - the designer keeps every length in millimeters and converts only where people see numbers.

export const MM_PER_IN = 25.4;
export const UNITS = ['in', 'mm'];

export const toMM = (value, units) => (units === 'in' ? value * MM_PER_IN : value);
export const fromMM = (mm, units) => (units === 'in' ? mm / MM_PER_IN : mm);

// A number with at most `digits` decimals and no trailing zeros: 3.250 -> "3.25", 80.000 -> "80".
export function trim(value, digits) {
  const s = (Math.round(value * 10 ** digits) / 10 ** digits).toFixed(digits);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

// Millimeters shown in the chosen units: inches with 3 decimals, millimeters with 1.
export const show = (mm, units) => trim(fromMM(mm, units), units === 'in' ? 3 : 1);

// Arrow-key nudge sizes, in mm: a small step and a Shift step.
export const nudgeStep = (units, big) => (units === 'in' ? (big ? 0.25 : 1 / 32) * MM_PER_IN : big ? 5 : 0.5);
