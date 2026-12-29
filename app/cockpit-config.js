// Export the panel as a "vehicle cockpit config" (format avioweave-vehicle-cockpit, version 1), the file AvioWeave
// Controls imports and the AvioWeave Sim uses for its first-person view: the pilot's eye point, where the eyes look,
// how far the head may turn, the panel, and which on-screen controls map to which Controls actions.
// Spec: https://github.com/avioweave/controls/blob/main/docs/COCKPIT-CONFIG.md (JSON Schema at COCKPIT_SCHEMA).
// Pure: no DOM. The gauge catalog comes in as functions so tests can pass their own.

export const COCKPIT_FORMAT = 'avioweave-vehicle-cockpit';
export const COCKPIT_VERSION = 1;
export const COCKPIT_SCHEMA = 'https://avioweave.github.io/controls/schema/vehicle-cockpit.v1.schema.json';

/** Vehicle types from AvioWeave Controls that a designer panel can belong to (id, name). */
export const VEHICLE_TYPES = [
  ['aircraft/fixed-wing/light-single', 'Light single (four-seat trainer)'], ['aircraft/fixed-wing/fighter-jet', 'Fighter jet'],
  ['aircraft/fixed-wing/airliner', 'Airliner'], ['aircraft/fixed-wing', 'Fixed-wing airplane (any)'],
  ['aircraft/rotorcraft/helicopter', 'Helicopter'], ['aircraft/rotorcraft/tilt-rotor', 'Tilt-rotor (VTOL)'],
  ['aircraft/rotorcraft/quadcopter', 'Quadcopter drone'], ['aircraft/lighter-than-air/blimp', 'Blimp'],
  ['aircraft/lighter-than-air/balloon', 'Hot-air balloon'], ['aircraft/paraglider', 'Paraglider'], ['aircraft/sleigh', 'Holiday sleigh'],
  ['ground/car', 'Car'], ['ground/truck', 'Truck'], ['rail/locomotive/diesel', 'Diesel locomotive'], ['rail/locomotive/steam', 'Steam locomotive'],
  ['water/boat/canoe', 'Canoe'], ['water/boat/steamboat', 'Steamboat'], ['water/submarine', 'Submarine'], ['space/spaceship', 'Spaceship'],
].map(([id, name]) => ({ id, name }));

/** Designer vehicle presets -> Controls vehicle type. */
export const PRESET_TYPES = {
  'classic-trainer': 'aircraft/fixed-wing/light-single', 'glass-trainer': 'aircraft/fixed-wing/light-single',
  helicopter: 'aircraft/rotorcraft/helicopter', vtol: 'aircraft/rotorcraft/tilt-rotor', blimp: 'aircraft/lighter-than-air/blimp',
  balloon: 'aircraft/lighter-than-air/balloon', paraglider: 'aircraft/paraglider', steamboat: 'water/boat/steamboat', car: 'ground/car',
  'truck-rv': 'ground/truck', 'diesel-locomotive': 'rail/locomotive/diesel', 'steam-locomotive': 'rail/locomotive/steam',
  'holiday-sleigh': 'aircraft/sleigh', 'rc-submarine': 'water/submarine', quadcopter: 'aircraft/rotorcraft/quadcopter',
};

/** Cockpit state field -> Controls action (the same table as AvioWeave Controls' FIELD_ACTIONS). */
export const FIELD_ACTIONS = {
  master: 'electrical.battery', battery: 'electrical.battery', alternator: 'electrical.alternator',
  avionics1: 'electrical.avionics-1', avionics2: 'electrical.avionics-2', avionics: 'electrical.avionics-1',
  beacon: 'lights.beacon', navLights: 'lights.nav', strobe: 'lights.strobe', taxiLight: 'lights.taxi',
  landingLight: 'lights.landing', panelLights: 'lights.panel', cabinLights: 'lights.cabin',
  fuelPump: 'engine.fuel-pump', pitotHeat: 'systems.pitot-heat', deIce: 'systems.de-ice', cowlFlaps: 'systems.cowl-flaps',
  carbHeat: 'engine.carb-heat', magnetos: 'engine.magnetos', annunciatorTest: 'systems.light-test',
  gearHandle: 'flight.gear', gear: 'flight.gear', flaps: 'flight.flaps', flapsSet: 'flight.flaps',
  elevatorTrim: 'flight.trim-pitch', trim: 'flight.trim-pitch', rudderTrim: 'flight.trim-yaw', aileronTrim: 'flight.trim-roll',
  throttle: 'flight.throttle', mixture: 'flight.mixture', prop: 'flight.prop', parkingBrake: 'flight.parking-brake',
  apOn: 'flight.autopilot', collective: 'rotor.collective', reverser: 'rail.reverser', notch: 'rail.throttle',
  trainBrake: 'rail.automatic-brake', independentBrake: 'rail.independent-brake', bell: 'rail.bell', horn: 'rail.horn',
  headlights: 'ground.headlights', handbrake: 'ground.handbrake',
};
/** Gauge controls without a field: "<gauge type>.<control id>" -> action. */
export const CONTROL_ACTIONS = {
  'gear-lights.handle': 'flight.gear', 'autopilot.ap': 'flight.autopilot', 'trim.wheel': 'flight.trim-pitch',
  'flaps.lever': 'flight.flaps', 'flaps.up': 'flight.flaps', 'flaps.down': 'flight.flaps',
};
/** Designer hardware profile id -> Controls device class. */
export const DEVICE_CLASSES = {
  yoke: 'yoke', 'throttle-quadrant': 'throttle-quadrant', 'hotas-throttle': 'hotas-throttle', 'single-knob': 'knob',
  'autopilot-panel': 'multi-panel', 'radio-panel': 'radio-panel', 'switch-panel': 'switch-panel', 'instrument-display': 'instrument-panel',
};

/** Seat defaults per vehicle family (the first part of the type id). Distances in mm, angles in degrees. */
export const PILOT_DEFAULTS = {
  aircraft: { fov: 60, pitch: -8, distance: 700, yaw: [-150, 150], look: [-60, 70] },
  ground: { fov: 65, pitch: -4, distance: 650, yaw: [-140, 140], look: [-45, 45] },
  rail: { fov: 60, pitch: -3, distance: 800, yaw: [-160, 160], look: [-50, 50] },
  water: { fov: 62, pitch: -3, distance: 800, yaw: [-170, 170], look: [-50, 50] },
  space: { fov: 70, pitch: 0, distance: 700, yaw: [-120, 120], look: [-70, 80] },
};
export function pilotDefaults(vehicleType) {
  return { ...(PILOT_DEFAULTS[String(vehicleType || '').split('/')[0]] || PILOT_DEFAULTS.aircraft), up: 0, back: 0, right: 0 };
}

/** The vehicle type a layout most likely belongs to: its preset, else the light single. */
export function guessVehicleType(layout, presetId = null) {
  return PRESET_TYPES[presetId] || PRESET_TYPES[layout?.preset] || layout?.cockpit?.vehicleType || 'aircraft/fixed-wing/light-single';
}

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * Build the cockpit config.
 *   layout: the designer layout; pilot: { vehicleType, fov, pitch, yaw?, distance (mm eye to panel), up, back, right (m
 *   offsets from the sim's own eye point), yawLimits: [l, r], lookLimits: [down, up] }
 *   catalog: { titleOf(type), readsOf(type), controlsOf(type, options) }; app: "AvioWeave Cockpit Designer x.y.z"
 */
export function cockpitConfig(layout, pilot, catalog, { app = '', preset = null, now = new Date() } = {}) {
  const type = pilot.vehicleType || guessVehicleType(layout, preset);
  const d = pilotDefaults(type);
  const p = { ...d, ...pilot };
  const W = layout.panel.width, H = layout.panel.height;
  const instruments = [];
  const devices = [];
  for (const it of layout.items || []) {
    const rect = { x: r1(it.x), y: r1(it.y), w: r1(it.w), h: r1(it.h) };
    if (it.kind === 'gauge') {
      const controls = (catalog.controlsOf(it.type, it.options || {}) || []).filter((c) => !c.hidden).map((c) => {
        const action = FIELD_ACTIONS[c.field] || CONTROL_ACTIONS[`${it.type}.${c.id}`] || null;
        return { id: c.id, label: c.label || c.short || c.id, kind: c.kind || 'button', ...(c.field ? { field: c.field } : {}), action };
      });
      instruments.push({ id: it.id, type: it.type, title: catalog.titleOf(it.type) || it.type, rect, reads: [...(catalog.readsOf(it.type) || [])], controls });
    } else if (it.kind === 'device') {
      devices.push({ id: it.id, device: it.device, deviceClass: DEVICE_CLASSES[it.device] || null, rect });
    }
  }
  return {
    $schema: COCKPIT_SCHEMA,
    format: COCKPIT_FORMAT,
    version: COCKPIT_VERSION,
    vehicleType: type,
    name: layout.name || 'Cockpit',
    source: { app, ...(preset ? { preset } : {}), layoutName: layout.name || '', exported: now.toISOString() },
    eye: {
      reference: 'vehicle-default',
      position: [r3(p.right || 0), r3(p.up || 0), r3(p.back || 0)],
      look: { yaw: Number(p.yaw) || 0, pitch: Number(p.pitch) },
      fov: Number(p.fov),
      limits: { yaw: [...(p.yawLimits || d.yaw)], pitch: [...(p.lookLimits || d.look)], lean: { x: [-0.15, 0.15], y: [-0.05, 0.1], z: [-0.2, 0.15] } },
    },
    panel: { width: r1(W), height: r1(H), distance: r1(Number(p.distance) || d.distance),
      eyeAbove: r1(Math.tan((-(Number(p.pitch) || 0) * Math.PI) / 180) * (Number(p.distance) || d.distance)),
      tilt: Number(layout.enclosure?.enabled ? layout.enclosure.tilt || 0 : 0), units: layout.units || 'mm' },
    instruments,
    devices,
    layout,
  };
}
