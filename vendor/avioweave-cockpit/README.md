# AvioWeave Cockpit

AvioWeave Cockpit. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

This member is the on-screen part of the cockpit: a **dashboard of flight gauges** drawn in a web page. You choose
how big the dashboard is and which gauges go where (the classic "six pack", a compact panel, one big gauge, a long
row for a wide screen...) in a small JSON config, then feed it plain numbers (airspeed, altitude, heading...) and the
needles move. Plain JavaScript modules, no dependencies, no build step.

**Live demo:** https://lewismoten.github.io/avioweave-cockpit/ (any current browser; nothing to install)

> Status: 0.1.0. Eleven gauges, five ready-made layouts, a demo with a pretend flight. Tested with unit tests and a
> headless browser test (see Tests). It draws pictures of instruments for games and simulators; it is **not** for
> real navigation.

![The six pack during a climbing right turn in the demo](docs/cockpit-six-pack.png)

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Try the demo

Open the [live demo](https://lewismoten.github.io/avioweave-cockpit/), or run it yourself: open `index.html`
through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

![The demo page: layout picker, size boxes, the dashboard, the explanation card and the JSON editor](docs/demo.png)

A pretend airplane starts its engine, takes off, climbs to 3,000 feet, makes a few turns, comes back down, lands and
starts over. (It runs 4x faster than real time; the Speed box changes that.) On the page you can:

- **Pick a layout**: Six pack, Trainer (six pack + engine), Compact (big attitude), Single gauge, Wide panel.
- **Change the grid**: type a number of *Columns* (the rows then grow to fit) or *Rows*; pick a gauge and press
  *Add gauge* (it goes into the first free cell); click a gauge and press *Remove selected*. Asking for too few
  rows shows the library's plain error message and keeps the dashboard as it was.
- **Click a gauge** to read what it shows, why a pilot cares and how to read it, with its live numbers.
- **Drag a gauge onto another** to swap them (mouse, pen or finger).
- **Resize**: type a width and height and press *Set size*, or press *Fit page width* and then drag the bottom-right
  corner of the dashboard's box: the gauges re-flow as it gets narrower or wider.
- **Edit the JSON** on the right and press *Apply JSON*. A mistake shows a plain message and keeps the old dashboard.

Add `?preset=compact` (or `trainer`, `single`, `wide`) to the address to start with another layout.

| Trainer | Compact | Wide |
| --- | --- | --- |
| ![Trainer layout](docs/cockpit-trainer.png) | ![Compact layout](docs/cockpit-compact.png) | ![Wide layout](docs/cockpit-wide.png) |

## Install

The package name is **`@lewismoten/avioweave-cockpit`**. It is plain ES modules with no build step, so you can
also copy the `src/` folder into your project, or install straight from GitHub (it is not on the npm registry):

```sh
npm install github:lewismoten/avioweave-cockpit
```

```js
import { mount, PRESETS } from '@lewismoten/avioweave-cockpit';
```

## Put a dashboard on your page

```html
<div id="panel"></div>
<script type="module">
  import { mount, PRESETS } from './src/index.js';

  const cockpit = mount(document.getElementById('panel'), PRESETS['six-pack']);

  // Whenever your simulator has new numbers. Send only what changed; call it as often as you like,
  // it draws at most once per animation frame.
  cockpit.update({ airspeed: 95, pitch: 3, bank: -10, altitude: 3500, heading: 270, verticalSpeed: 500 });
</script>
```

That is all an app needs. `mount()` puts one `<canvas>` per gauge inside your element. Other useful calls:
`cockpit.setConfig(otherConfig)` switches layouts, `cockpit.resize()` lays out again (it also happens by itself when
your element's width changes), and `cockpit.destroy()` removes it.

## The gauges, explained

You don't need to know anything about airplanes to use this library, but it helps to know what each gauge is
saying. The explanations below follow the FAA's *Pilot's Handbook of Aeronautical Knowledge* (see Sources), in plain
words. Each gauge also carries a short version of its explanation (`GAUGES.airspeed.about`), which the demo shows
when you click it.

### The six pack

Most small airplanes have the same six main instruments in the same two rows, so pilots call them the **six pack**:

```
 airspeed          attitude             altimeter
 turn coordinator  heading indicator    vertical speed
```

The middle column is the heart of it: the attitude indicator (which way the airplane is pointed) above the heading
indicator (which way it is going). Pilots learn to sweep their eyes across them in a pattern, called a scan.

#### Airspeed indicator: `airspeed`

- **Shows:** how fast the airplane moves through the air, in **knots** (nautical miles per hour; 1 knot is about
  1.15 mph). Reads `state.airspeed`.
- **Why it matters:** a wing only lifts when air flows over it fast enough. Too slow and the wing stops lifting
  (a **stall**); too fast and the airplane can be damaged.
- **How to read it:** like a car's speedometer, plus colored arcs printed on the dial:
  - **white arc**: speeds at which the flaps may be lowered (bottom end: stall speed with flaps down, called VS0;
    top end: the most you may fly with flaps down, VFE). Approaches and landings are flown in the white arc.
  - **green arc**: normal flying (bottom end: stall speed clean, VS1; top end: the highest normal cruising speed,
    VNO).
  - **yellow arc**: caution; only in smooth air.
  - **red line**: never exceed (VNE).
- **Options:** `min`, `max`, `every` (small ticks), `major` (numbered ticks), `unit`, `arcs`, `lines`. The default
  arcs are made-up numbers for a small trainer. **Every airplane has its own speeds**, so set yours in the config
  (see Color arcs).

#### Attitude indicator: `attitude`

- **Shows:** the airplane's **attitude**: how far the nose is pointed up or down (**pitch**) and how far the wings
  are tilted (**bank**). Reads `state.pitch` (degrees, + = nose up) and `state.bank` (degrees, + = right wing down).
- **Why it matters:** in clouds or at night there is no real horizon to look at, and your inner ear can fool you.
  This instrument is the artificial horizon.
- **How to read it:** the little orange airplane in the middle is **you** and never moves. Behind it, blue is sky
  and brown is ground; they move exactly like the real horizon seen through the windshield. Horizon below the
  little wings = nose up. Horizon tilted = wings banked. The white lines are pitch steps of 5 degrees; the marks
  around the top show bank angles of 10, 20, 30, 45 and 60 degrees, and the small triangle riding on the sky points
  to the current bank angle.
- **Options:** `pitchRange` (degrees from the middle to the rim, default 30), `ladderEvery` (default 5).

#### Altimeter: `altimeter`

- **Shows:** how high the airplane is, in **feet**. Reads `state.altitude` and `state.baro`.
- **Why it matters:** to stay clear of the ground, mountains, towers and other airplanes (which fly at assigned
  altitudes).
- **How to read it:** like a clock with three hands. The **long** hand counts hundreds of feet (one turn = 1,000 ft),
  the **short wide** hand thousands (one turn = 10,000 ft), and the **thin** hand ten-thousands. Short hand halfway
  between 3 and 4 and long hand on 5 = **3,500 feet**. The small window on the right shows the **altimeter
  setting**, the local air pressure in inches of mercury (29.92 on a standard day). A real altimeter is a
  barometer: it measures air pressure, which drops as you climb, and weather changes the pressure too, so the pilot
  dials in the local setting from the radio. (The handbook's rule of thumb: 1 inch of mercury is about 1,000 feet.)
- **This library** draws whatever altitude you give it; it does not do the pressure math. `baro` is only shown.
- **Options:** `showBaro` (default true).

#### Turn coordinator: `turn-coordinator`

- **Shows:** how fast the airplane is **turning**, and whether the turn is **coordinated**. Reads
  `state.turnRate` (degrees per second, + = right) and `state.slip` (the ball, -1 left .. 0 center .. +1 right).
- **Why it matters:** it is a backup for the attitude indicator, and the ball tells the pilot whether their feet
  are doing the right thing on the rudder pedals.
- **How to read it:** the little airplane (seen from behind) tilts as you turn. Wing on the lower **L** or **R** mark
  = a **standard-rate turn**: 3 degrees every second, a full circle in **2 minutes** (hence "2 MIN"). It shows turn
  *rate*, not bank angle, and nothing about pitch ("NO PITCH INFORMATION"). Below it, a black **ball** in a curved
  glass tube: ball centered = a clean, coordinated turn. If the ball slides, the airplane is slipping or skidding
  sideways; pilots fix it by pressing the rudder pedal on the ball's side ("**step on the ball**").
- **Options:** `standardRate` (default 3 degrees per second), `standardAngle` (how far the little airplane tilts at
  standard rate, default 20 degrees).

#### Heading indicator: `heading`

- **Shows:** which way the nose points, as a compass direction. Reads `state.heading` (0 = north, 90 = east,
  180 = south, 270 = west) and, if set, `state.headingBug`.
- **Why it matters:** to fly toward a place, follow a runway's direction, or do what air traffic control asks
  ("turn left heading 270").
- **How to read it:** read the number under the orange mark at the top. The card turns, the airplane in the middle
  stays put. N, E, S, W are the four directions; the other numbers drop the last zero (**12** = 120 degrees, **33** =
  330). The orange block on the rim is the **heading bug**, a marker the pilot sets on the heading they want.
  A real one is a gyroscope: steadier than a magnetic compass, but it slowly drifts, so pilots line it up with the
  compass about every 15 minutes.
- **Options:** none yet.

#### Vertical speed indicator: `vertical-speed`

- **Shows:** how fast the airplane climbs or descends, in **feet per minute**. Reads `state.verticalSpeed`
  (+ = climbing).
- **Why it matters:** to climb or descend at a steady rate (for example 500 feet per minute toward a runway), and
  to check that "level" really is level.
- **How to read it:** needle pointing left at **0** = level. Needle up = climbing, down = descending. The numbers
  are hundreds: **5** = 500 feet per minute, **10** = 1,000. On a real one the needle starts moving the right way at
  once but takes about 6 to 9 seconds to settle on the exact rate (the "lag"); this library shows exactly the value
  you send, so add a lag in your simulator if you want one.
- **Options:** `max` (default 2000), `every`, `major`.

### Engine and other gauges

#### Tachometer: `tachometer`

- **Shows:** how fast the engine turns, in **revolutions per minute (RPM)**, counted in hundreds (**25** = 2,500
  RPM). Reads `state.rpm`.
- **Why it matters:** in an airplane with a simple fixed propeller, RPM is the main sign of how much power the engine
  is making. The **green arc** is the normal range; the **red line** is the maximum.
- **Options:** `min`, `max`, `every`, `major`, `arcs`, `lines` (made-up defaults: green 2,100-2,700, red 2,700).

#### Fuel quantity: `fuel`

- **Shows:** fuel left in the **left** (top meter) and **right** (bottom meter) wing tanks, from **E** (empty) to **F**
  (full). Reads `state.fuelLeft` and `state.fuelRight`.
- **Why it matters:** running out of fuel is a leading cause of forced landings. The handbook warns that fuel
  gauges only have to be accurate when they read empty, so pilots also look in the tanks before every flight.
- **Options:** `capacity` (a full tank, default 26), `unit` (default `GAL`), `arcs`, `lines`.

#### Oil temperature and pressure: `oil`

- **Shows:** engine **oil temperature** (top, degrees Fahrenheit) and **oil pressure** (bottom, pounds per square
  inch). Reads `state.oilTemp` and `state.oilPressure`.
- **Why it matters:** oil keeps the engine from wearing itself out. Pressure should come up within seconds of
  starting; temperature rises slowly, often over minutes. Green is normal, red marks the limits.
- **How to read it:** two small meters in one dial, each with its lowest and highest value at the ends of its scale
  (50 to 250 °F on top, 0 to 120 psi below by default). The needle should sit in the green.
- **Options:** `temp` and `pressure`, each `{ min, max, arcs, lines }`.

#### Flaps: `flaps`

- **Shows:** how far the wing **flaps** are lowered, in degrees. Reads `state.flaps`.
- **Why it matters:** flaps are hinged panels at the back of the wings. Lowered, they let the airplane fly slower
  without stalling (and add drag), which helps for landing. They may only be used at speeds in the airspeed
  indicator's white arc.
- **How to read it:** the picture is a wing seen from the side; the orange flap tilts down by the real angle, and
  the pointer below shows which step ("detent") the lever is at.
- **Options:** `detents` (default `[0, 10, 20, 30]`).

#### Clock: `clock`

- **Shows:** the time. Reads `state.time` (seconds since midnight). Pilots time legs of a trip, fuel, and those
  2-minute turns.
- **Options:** `seconds` (show the second hand, default true).

## State: the numbers you send

Everything is a plain number. Send any subset with `update()`; anything you never send keeps its starting value.
Values that aren't finite numbers (undefined, NaN, text) are ignored, so a hiccup in your simulator can't break a gauge.

| Field | Unit | Meaning | Gauge |
| --- | --- | --- | --- |
| `airspeed` | knots | speed through the air | airspeed |
| `pitch` | degrees | + = nose up | attitude |
| `bank` | degrees | + = right wing down | attitude |
| `altitude` | feet | what the altimeter should show | altimeter |
| `baro` | inches of mercury | altimeter setting (default 29.92) | altimeter |
| `turnRate` | degrees per second | + = turning right; 3 = standard rate | turn coordinator |
| `slip` | -1 .. +1 | the ball: + = ball to the right | turn coordinator |
| `heading` | degrees | 0 = north, 90 = east (wrapped into 0-360) | heading |
| `headingBug` | degrees or `null` | the heading marker | heading |
| `verticalSpeed` | feet per minute | + = climbing | vertical speed |
| `rpm` | revolutions per minute | engine speed | tachometer |
| `fuelLeft`, `fuelRight` | gallons (or your unit) | fuel in each tank | fuel |
| `oilTemp` | degrees Fahrenheit | oil temperature | oil |
| `oilPressure` | psi | oil pressure | oil |
| `flaps` | degrees | 0 = up | flaps |
| `time` | seconds since midnight | local time | clock |

## Dashboard config

A config is plain JSON. Every key except `gauges` is optional.

```json
{
  "size": { "aspect": "3:2", "maxWidth": 960 },
  "columns": 3,
  "rows": 2,
  "gap": 12,
  "padding": 12,
  "background": "#16191d",
  "gauges": ["airspeed", "attitude", "altimeter", "turn-coordinator", "heading", "vertical-speed"]
}
```

**Size** (all in CSS pixels):

| `size` | Result |
| --- | --- |
| `{ "width": 900, "height": 600 }` | exactly that |
| `{ "aspect": "16:9" }` | as wide as its container, height from the shape (`"16:9"`, `"4/3"`, `1.5` all work) |
| `{ "aspect": "3:2", "width": 600 }` or `"height"` | that width (or height), the other from the shape |
| `{}` or left out | as wide as its container, height so every cell is square |
| add `"maxWidth"` / `"maxHeight"` | shrink to fit, keeping the shape |

**Grid.** The dashboard is a grid of equal cells, like a spreadsheet: `columns` across (default 3, or fewer when there
are fewer gauges) and `rows` down (rows grow to fit when you leave them out). `gap` is the space between cells and
`padding` the space around the edge (both default 12).

**Gauges.** A list. Each entry is either a gauge name (`"airspeed"`) or an object:

```json
{ "type": "attitude", "cell": [2, 1], "span": [2, 2], "options": { "pitchRange": 25 } }
```

- `type`: one of `airspeed`, `attitude`, `altimeter`, `turn-coordinator`, `heading`, `vertical-speed`, `tachometer`,
  `fuel`, `oil`, `flaps`, `clock`.
- `span`: `[columns, rows]` the gauge covers (default `[1, 1]`). Round gauges stay round and centered in their box.
- `cell`: `[column, row]` where its top-left corner goes, **counting from 1**. Gauges without a `cell` fill the
  first free spots in reading order (left to right, then the next row).
- `options`: settings for that gauge, merged over its defaults (listed with each gauge above).

A config that can't work (unknown gauge, two gauges in one cell, too many gauges for the rows) throws a
`ConfigError` that says exactly what is wrong, and `setConfig()` keeps the old dashboard.

**Small gauges.** Gauges scale to any box. When a gauge is drawn small, its fine print (for example "NO PITCH
INFORMATION" or "VERTICAL SPEED") is left out rather than drawn as an unreadable smudge; the numbers and main words
always stay. Labels sit where the needles rarely go in everyday flying (the airspeed words in the upper left, the
vertical speed words on the right), and the two small meters in the fuel and oil gauges keep their labels clear of
each other's needles.

**Presets.** `PRESETS['six-pack']`, `PRESETS.trainer`, `PRESETS.compact`, `PRESETS.single` and `PRESETS.wide` are
ordinary config objects in `src/presets.js`. Copy one and change it.

### Color arcs

Arcs and lines are numbers in the config, so the same gauge fits any airplane. Values are in the gauge's own unit
(knots for airspeed, RPM for the tachometer...). Colors can be `white`, `green`, `yellow`, `red`, `blue` or any CSS
color. `inner: true` draws the arc a little inside the others, like the white flap arc on a real airspeed dial.

```json
{
  "type": "airspeed",
  "options": {
    "max": 180,
    "arcs": [
      { "from": 33, "to": 85, "color": "white", "inner": true },
      { "from": 44, "to": 127, "color": "green" },
      { "from": 127, "to": 163, "color": "yellow" }
    ],
    "lines": [{ "at": 163, "color": "red" }]
  }
}
```

Take the numbers from the airplane's flight manual (or make them up for a game). Arrays replace the defaults
entirely, so the list you give is exactly what gets drawn.

## Make your own gauge

A gauge is a plain object with a `draw` function. Register it and use its `type` in any config:

```js
import { registerGauge, dial } from './src/index.js';

registerGauge({
  type: 'outside-air',
  title: 'Outside air temperature',
  reads: ['oat'],
  about: 'The temperature outside, in degrees Celsius.',
  options: { min: -40, max: 50 },
  draw(ctx, w, h, state, o) {
    dial.startDial(ctx, w, h);                                  // round face; 100 units = the rim
    const scale = { min: o.min, max: o.max, start: 225, end: 495 };
    dial.ticks(ctx, scale, { every: 5, major: 10 });
    dial.needle(ctx, dial.angleFor(state.oat, scale), 85);
  },
});
```

`dial.startDial()` moves and scales the canvas so (0, 0) is the middle of the dial and the rim is 100 units away,
so drawing code never deals with pixels. Angles are clock angles in degrees: 0 = 12 o'clock, 90 = 3 o'clock.

## API in short

- `mount(element, config, options)` → `Cockpit`. Options: `state` (starting values), `autoResize` (default true:
  follow the element's width), `pixelRatio` (default: the screen's, for sharp gauges on high-DPI screens).
- `Cockpit`
  - `update(changes)`: merge numbers into the state, redraw on the next animation frame
  - `setConfig(config)`: switch layouts (throws `ConfigError` on a bad config, keeping the old one)
  - `resize()`, `render()` (draw now), `destroy()`
  - `indexAt(clientX, clientY)`: which gauge is under a page point (-1 for none)
  - `state`, `config` (normalized), `layout` (pixel boxes), `canvases`, `root` (the `div.avw-cockpit`)
- Pure helpers (no DOM, used by the tests): `normalizeConfig`, `computeLayout`, `placeGauges`, `dashboardSize`,
  `swapGauges`, `parseAspect`, `mergeState`, `mergeOptions`, `drawGauge(ctx, w, h, type, state, options)`.
- `GAUGES` (all registered gauges), `registerGauge(gauge)`, `PRESETS`, `DEFAULT_STATE`, `dial` (drawing helpers),
  `VERSION` (same as package.json).

`drawGauge()` works on any 2D canvas context, so you can also paint a single gauge into your own canvas (for
example a texture inside a 3D cockpit) without `mount()`.

## Files

```
index.html            the demo page
demo/
  main.js             wires the demo: presets, grid and size controls, JSON editor, pretend flight
  sim.js              the pretend flight (targets per phase, values glide toward them)
  drag.js             drag a gauge onto another to swap; click to select
  explain.js          the "click a gauge" card
  style.css
src/
  index.js            everything exported from one place
  cockpit.js          mount(), the Cockpit class (canvases on the page)
  config.js           checks configs, fills defaults, swapGauges
  layout.js           grid placement and pixel boxes (pure math)
  state.js            the state fields and mergeState
  presets.js          the ready-made layouts
  draw/dial.js        shared drawing helpers: dial face, ticks, arcs, needles
  draw/twin.js        two small meters in one dial (fuel, oil)
  gauges/             one file per gauge, plus index.js (the registry and drawGauge)
test/
  layout.test.mjs     configs, layouts, presets, swapping
  gauges.test.mjs     dial math, every gauge drawn into a fake canvas, state, the pretend flight
  fake-canvas.mjs     a pretend 2D context that records drawing calls
  browser-demo.mjs    the demo in headless Chromium: pixels, presets, resize, drag, JSON
docs/                 screenshots for this README
package.json          npm name @lewismoten/avioweave-cockpit, "npm test" runs the unit tests
```

## Browser support

Any current browser with ES modules and canvas: Chrome, Edge, Firefox, Safari, on desktop and phones. Nothing
needs installing or permission. Only the browser test is checked automatically (Chromium); the others have not been
tried yet.

## How it was built (white room) and sources

Everything here was written from scratch from public documentation. The gauge explanations, the meaning of the
airspeed color arcs, the standard-rate turn, the altimeter's three hands and the instrument behavior come from the
FAA handbooks below, which are works of the US government and in the public domain. No code was copied from any
flight simulator or instrument project, no GPL code was read, and no manufacturer's software was reverse
engineered. All arc numbers in the defaults are made up for a generic trainer, not taken from any one airplane.

- Federal Aviation Administration, **Pilot's Handbook of Aeronautical Knowledge**, FAA-H-8083-25C,
  [Chapter 8: Flight Instruments](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak)
  (airspeed indicator markings, altimeter and altimeter setting, vertical speed indicator and its lag, attitude
  indicator, heading indicator and its drift, turn coordinator, standard-rate turn, inclinometer and "step on the
  ball"). US government work, public domain. Read 2026-12-27.
- Same handbook, **Chapter 7: Aircraft Systems** (tachometer and its green arc, oil pressure and oil temperature
  gauges, fuel gauges' accuracy only at empty) and **Chapter 6: Flight Controls** (flaps).
- **AvioWeave Flight Instrument Panel** demo gauges (MIT, same author and family,
  https://github.com/lewismoten/avioweave-instrument-panel): the drawing style of the round dials.
- The turn rate in the demo's pretend flight uses the textbook physics of a coordinated turn
  (turn rate = g × tan(bank) / speed).

## Tests

```sh
node --test test/                 # library, layout and pretend flight, no browser (same as npm test)
node test/browser-demo.mjs URL    # the demo page in headless Chromium with Playwright (prints N passed, M failed)
```

The browser test needs Playwright (`require('playwright')`; set `NODE_PATH` to a folder that has it) and a static
server, for example `python3 -m http.server 8765` and `node test/browser-demo.mjs http://127.0.0.1:8765/ shots/`.
It also saves screenshots there, including `gauge-sheet.png`: every gauge, large, at three different readings,
for checking by eye that no needle hides a label.

## License

MIT, see [LICENSE](LICENSE).
