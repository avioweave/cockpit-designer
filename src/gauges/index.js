// gauges/index.js - the designer's extra gauges. Same module contract as the cockpit library
// ({ type, title, reads, about, options, draw }), plus three optional fields the designer reads:
//   category: palette group   demo: how the pretend run moves each field   physical: a suggested profile id
// One file each, so they can move into the cockpit library later.

import envelopeTemp from './envelope-temp.js';
import variometer from './variometer.js';
import fuelTanks from './fuel-tanks.js';
import pilotLight from './pilot-light.js';
import rotorTach from './rotor-tach.js';
import torque from './torque.js';
import nacelleAngle from './nacelle-angle.js';
import envelopePressure from './envelope-pressure.js';
import boilerPressure from './boiler-pressure.js';
import waterGlass from './water-glass.js';
import engineTelegraph from './engine-telegraph.js';
import rudderAngle from './rudder-angle.js';
import speedometer from './speedometer.js';
import fuelLevel from './fuel-level.js';
import coolantTemp from './coolant-temp.js';
import transTemp from './trans-temp.js';
import turnSignals from './turn-signals.js';
import trailerBrake from './trailer-brake.js';
import airPressure from './air-pressure.js';
import throttleNotch from './throttle-notch.js';
import loadMeter from './load-meter.js';
import reverser from './reverser.js';
import reindeerReadiness from './reindeer-readiness.js';
import magicLevel from './magic-level.js';
import niceList from './nice-list.js';
import depth from './depth.js';
import ballast from './ballast.js';
import battery from './battery.js';
import link from './link.js';
import gpsSats from './gps-sats.js';

export const EXTRA_GAUGES = [
  envelopeTemp, variometer, fuelTanks, pilotLight, rotorTach, torque,
  nacelleAngle, envelopePressure, boilerPressure, waterGlass, engineTelegraph, rudderAngle,
  speedometer, fuelLevel, coolantTemp, transTemp, turnSignals, trailerBrake,
  airPressure, throttleNotch, loadMeter, reverser, reindeerReadiness, magicLevel,
  niceList, depth, ballast, battery, link, gpsSats,
];
