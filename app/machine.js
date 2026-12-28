// machine.js - the laser cutter: how big a sheet it takes, how much of it it can cut, and the material.
// Lengths in mm. A tile must fit the CUT AREA minus the safety margin (lasers can't reach the sheet's edges).
//
//   { preset, materialW, materialH, cutW, cutH, margin, thickness, kerf, web, passthrough }
//   passthrough: material feeds through a slot in the front, so a part can be as long as you like along the
//   machine's depth (cut in sections); only its other side must fit the cut width. Material up to 1/4 in thick.

import { MM_PER_IN } from './units.js';

const IN = MM_PER_IN;
export const MACHINE_SOURCES = {
  specs: { title: 'Maker\'s tech specs, Performance Series: material up to 20 in wide and 18 in deep (unlimited depth on the Pro); cutting area about 19.5 in wide x 11 in deep', url: 'https://glowforge.com/b/tech-specs/performance' },
  passthrough: { title: 'Maker\'s support article, Pro Passthrough: material 20 in wide, up to 1/4 in thick, as long as you want (cut in aligned sections)', url: 'https://support.glowforge.com/hc/en-us/articles/360047669153-pro-passthrough' },
  craft: { title: 'Maker\'s tech specs, Craft Series: material 12 x 12 in, cutting area 8.5 x 11 in', url: 'https://glowforge.com/b/tech-specs/craft' },
};

export const MACHINE_PRESETS = [
  { id: 'hobby-pro', name: 'Pro model, 19.5 x 11 in', long: 'Hobby laser, Pro model: sheets up to 20 x 18 in, 19.5 x 11 in cut area, passthrough slot for longer parts', materialW: 20 * IN, materialH: 18 * IN, cutW: 19.5 * IN, cutH: 11 * IN, passthroughAvailable: true, src: ['specs', 'passthrough'] },
  { id: 'hobby-base', name: 'Base model, 19.5 x 11 in', long: 'Hobby laser, base models: sheets up to 20 x 18 in (common 12 x 20 in sheets fit), 19.5 x 11 in cut area', materialW: 20 * IN, materialH: 18 * IN, cutW: 19.5 * IN, cutH: 11 * IN, passthroughAvailable: false, src: ['specs'] },
  { id: 'hobby-craft', name: 'Small model, 11 x 8.5 in', long: 'Small hobby laser: 12 x 12 in sheet, 11 x 8.5 in cut area', materialW: 12 * IN, materialH: 12 * IN, cutW: 11 * IN, cutH: 8.5 * IN, passthroughAvailable: false, src: ['craft'] },
  { id: 'custom', name: 'Custom', long: 'Custom: type the sheet and cut area', passthroughAvailable: true, src: [] },
];

export const PASSTHROUGH_MAX_THICKNESS = 0.25 * IN;

export function defaultMachine() {
  const p = MACHINE_PRESETS[0];
  return { preset: p.id, materialW: p.materialW, materialH: p.materialH, cutW: p.cutW, cutH: p.cutH, margin: 6, thickness: 3.175, kerf: 0.2, web: 6, passthrough: false };
}

export function applyPreset(machine, id) {
  const p = MACHINE_PRESETS.find((m) => m.id === id);
  if (!p || id === 'custom') return { ...machine, preset: 'custom' };
  return { ...machine, preset: id, materialW: p.materialW, materialH: p.materialH, cutW: p.cutW, cutH: p.cutH, passthrough: p.passthroughAvailable ? machine.passthrough : false };
}

export const passthroughOn = (m) => !!m.passthrough && (MACHINE_PRESETS.find((p) => p.id === m.preset)?.passthroughAvailable ?? true);

// The usable area for one part: { w, h } (h = Infinity with passthrough on).
export function usable(m) {
  const w = Math.max(0, Math.min(m.cutW, m.materialW) - 2 * m.margin);
  const h = passthroughOn(m) ? Infinity : Math.max(0, Math.min(m.cutH, m.materialH) - 2 * m.margin);
  return { w, h };
}

// Does a part of size w x h fit, either way round? Returns 'as-is' | 'turned' | null.
export function fitOnBed(m, w, h) {
  const u = usable(m);
  if (w <= u.w + 1e-6 && h <= u.h + 1e-6) return 'as-is';
  if (h <= u.w + 1e-6 && w <= u.h + 1e-6) return 'turned';
  return null;
}

export function machineProblems(m) {
  const out = [];
  for (const k of ['materialW', 'materialH', 'cutW', 'cutH']) if (!(m[k] > 0)) out.push(`${k} must be above zero`);
  if (!(m.thickness > 0)) out.push('material thickness must be above zero');
  if (!(m.kerf >= 0 && m.kerf < 2)) out.push('kerf must be between 0 and 2 mm');
  if (passthroughOn(m) && m.thickness > PASSTHROUGH_MAX_THICKNESS + 1e-6) out.push('the passthrough slot takes material up to 1/4 in (6.35 mm) thick');
  return out;
}
