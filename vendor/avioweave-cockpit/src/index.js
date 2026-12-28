// index.js - everything the library offers, from one place:
//   import { mount, PRESETS } from './src/index.js';

export const VERSION = '0.1.0';      // keep in step with package.json

export { Cockpit, mount } from './cockpit.js';
export { normalizeConfig, swapGauges, parseAspect, ConfigError } from './config.js';
export { computeLayout, placeGauges, dashboardSize } from './layout.js';
export { DEFAULT_STATE, mergeState } from './state.js';
export { GAUGES, registerGauge, drawGauge, mergeOptions } from './gauges/index.js';
export { PRESETS } from './presets.js';
export * as dial from './draw/dial.js';
