# AvioWeave Cockpit Designer

![AvioWeave Cockpit Designer: from browser to cockpit. A laser cutting instrument holes in a wooden panel.](docs/social-preview-640.jpg)

AvioWeave Cockpit Designer. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

This member is a **drag-and-drop dashboard designer**. Pick gauges from a list, drop them on a panel, and they snap
into place. The gauges move while you work, so you see the finished dashboard. Start from one of 15 ready-made
vehicle dashboards (airplanes, a helicopter, a balloon, a steamboat, a truck towing an RV, a steam locomotive, a
holiday sleigh and more), or start empty. When the layout is right, download an **SVG for a laser cutter**. It has
red cut lines for the instrument holes, screw holes and panel outline, and black engraving for your labels and lines.

**Live designer:** https://lewismoten.github.io/avioweave-cockpit-designer/ (any current browser; nothing to install)

> Status: 0.2.0. 59 gauges (29 from the AvioWeave Cockpit library 0.2.0, 30 added here), working knobs and
> switches during Demo run, 15 vehicle presets, laser SVG export, save and load in the browser. Tested with unit tests and a headless Chromium test (see Tests). It draws
> pictures of instruments for games, simulators and panel making; it is **not** for real navigation. **Check every
> cutout against your real parts before you cut.**

![The designer with the classic trainer panel: gauge list on the left, the panel in the middle, properties on the right](docs/designer-1440x760.png)

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Using the designer

Open the [live designer](https://lewismoten.github.io/avioweave-cockpit-designer/), or run it yourself through any
static web server (it is plain files with relative paths, no build step):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

- **Add gauges.** The list on the left has every gauge, grouped (Flight, Navigation, Glass displays, Engine,
  Electrical and systems, Switches and controls, Rotorcraft, Balloon and airship, Road, Road and rail, Rail, Steam,
  Marine, Electric and hobby, Holiday). Type in *Find a gauge* to filter. Drag a gauge onto the
  panel, or click it to drop it in the first free spot.
- **Move, resize, delete.** Drag a gauge to move it. Drag a corner handle to resize (a gauge keeps its shape: round ones stay square, screens and switch rows keep
  their proportions). Press
  Delete to remove the selection. Drag across empty space to select several; Shift-click adds or removes one.
- **Snap.** Items snap to the grid, and to other items' edges and centers (pink guide lines). They also snap to equal
  spacing between neighbors (blue gap marks). Set the grid pitch, and turn grid or item snapping on and off, under
  *Panel*. Hold Alt while dragging to place freely.
- **Keys.** Arrows nudge (1/32 in or 0.5 mm; Shift: 1/4 in or 5 mm). R turns a quarter turn, Shift+R the other way.
  Ctrl+Z undo, Ctrl+Shift+Z (or Ctrl+Y) redo, Ctrl+D duplicate, Ctrl+C / Ctrl+V copy and paste, Ctrl+A select all,
  Ctrl+S save. V, T, L and B pick the Select, Text, Line and Rectangle tools. Esc cancels.
- **Several items.** With more than one selected, *Selection* offers align (left, center, right, top, middle,
  bottom) and *Space across* / *Space down* for equal gaps.
- **Panel size.** Width, height, corner radius and color under *Panel*, in inches or millimeters (switch any time;
  lengths are kept exactly).
- **See them move.** *Demo run* glides every gauge through believable readings. The slider next to it sets them all
  from low to high, so you can check a layout at both ends (and stops the demo run).
- **Knobs, buttons and switches.** Library gauges have working controls (the altimeter's pressure knob, the
  heading bug, the course knob, autopilot buttons, the switch row, the key, trim wheels...). **They work only
  during Demo run**: click the right half of a knob to turn it up, the left half to turn it down, or scroll over it;
  Shift takes big steps; click a button or switch to press or flip it. The pointer turns into a hand over a control.
  Clicks anywhere else on the panel still select and drag, and with Demo run off every click selects and drags.
  (Holding Alt was the other choice; Alt already means "place freely" while dragging, so it stays that.) What you
  set stays laid over the pretend numbers until the page reloads.

![The classic trainer during Demo run, after turning the altimeter knob and flipping the LAND switch](docs/controls-classic-trainer.png)
- **Engraving.** The *Text* tool adds a label where you click: type it under *Selection* and set its size,
  alignment, font and turn. The *Line* and *Rect* tools draw by dragging. A rectangle can be *Engrave* (an outline)
  or *Cut* (a hole, e.g. for a switch or a small screen).
- **Undo everything.** Loading a preset, a saved panel or a JSON file is one undo step too, so Ctrl+Z gets your
  previous panel back.

## Vehicle presets

Pick one from *Vehicle preset...* in the header. The two trainers are the cockpit library's own `classic-trainer`
and `glass-trainer` presets, laid out cell for cell at real size (same gauges, same places). The others are built
from centered rows with equal gaps. Each has an engraved name plate. The numbers on the dials are made-up examples, not any real vehicle's limits.

| | | |
| --- | --- | --- |
| ![Classic trainer](docs/preset-classic-trainer.png) Classic trainer: the cockpit library's preset at real size: the six pack on 3 1/2 in centers, compass, clock, VOR, engine and electrical gauges, key and switch row; 3 1/8 in and 2 1/4 in cutouts | ![Glass trainer](docs/preset-glass-trainer.png) Glass trainer: the cockpit library's preset: PFD and MFD as rectangular screen cutouts, autopilot, 2 1/4 in standby instruments and compass | ![Helicopter](docs/preset-helicopter.png) Helicopter: dual rotor/engine tachometer and torque |
| ![VTOL tilt-rotor](docs/preset-vtol.png) VTOL tilt-rotor: nacelle angle, rotor speed, torque | ![Blimp](docs/preset-blimp.png) Blimp: envelope pressure plus a simple airplane panel | ![Hot-air balloon](docs/preset-balloon.png) Hot-air balloon: envelope temperature, variometer, propane tanks, burner lamps |
| ![Paraglider](docs/preset-paraglider.png) Paraglider: variometer (m/s), altimeter, heading, ground speed | ![Steamboat](docs/preset-steamboat.png) Steamboat: steam pressure, water glass, engine telegraph, rudder angle | ![Car](docs/preset-car.png) Car: speedometer, tachometer, fuel, temperature, turn signals |
| ![Truck towing an RV](docs/preset-truck-rv.png) Truck towing an RV: trailer brake controller, air brakes, transmission temperature | ![Diesel locomotive](docs/preset-diesel-locomotive.png) Diesel locomotive: load meter, throttle notch, air brakes | ![Steam locomotive](docs/preset-steam-locomotive.png) Steam locomotive: boiler pressure between two water glasses, reverser |
| ![Holiday sleigh](docs/preset-holiday-sleigh.png) Holiday sleigh (just for fun): reindeer readiness, magic level, nice-list lamp | ![R/C submarine](docs/preset-rc-submarine.png) R/C submarine: depth, ballast tank, battery, radio link | ![Quadcopter drone](docs/preset-quadcopter.png) Quadcopter drone: battery, radio link, GPS satellites |

## Laser cutting and engraving

Press **Export...** and **Download laser SVG**. The file is drawn at real size: the SVG's width and height carry the
unit, and its viewBox uses the same unit (pick **mm** or **in**), so one drawing unit is one millimeter or one inch
and the file opens at true size in laser software (for example the Glowforge app), Inkscape or Illustrator.

| Layer (SVG group id) | Color | What is in it |
| --- | --- | --- |
| `CUT` | red `#ff0000`, hairline | instrument cutouts, screw holes, rectangles set to *Cut*, and the panel outline (last, so the panel drops free after the inside cuts) |
| `ENGRAVE` | black `#000000` | text, lines, rectangles set to *Engrave*, and (optional) an outline where each gauge sits |

- **Only gauges with a physical profile get a cutout.** Pick one under *Selection* > *Cutout*. The export dialog lists
  every gauge that has no cutout, before you download. Tick *Engrave gauge outlines* to engrave a ring where those
  gauges sit (and a square around the physical ones).
- Laser software usually reads text from the fonts on that computer. If your text looks different there, convert
  it to paths in the laser software or in Inkscape (*Path > Object to Path*) before engraving.
- **Download PNG** and **Download picture SVG** save a picture of the panel as it looks on screen (the picture SVG
  has the panel, text and lines as shapes and each gauge as an embedded picture).
- **Show cut lines** (under *Panel*) draws each physical gauge's flange square and screw holes on screen.

### Standard cutout profiles

All numbers come from public panel-layout guides (below). Makers differ, and some instruments use other screw
patterns: **verify against your instrument before cutting.**

| Profile id | Instrument | Hole through the panel | Mounting screws | Flange (gauge size on the panel) |
| --- | --- | --- | --- | --- |
| `round-80` | 3 1/8 in (80 mm) round | 3.125 in circle | four 0.170 in holes (#8 screw clearance) at 45 degrees on a 3.5 in circle (1.237 in from the center on each axis) | 3.25 in square |
| `round-57` | 2 1/4 in (57 mm) round | 2.250 in circle | four 0.170 in holes at 45 degrees on a 2.625 in circle (0.928 in from the center on each axis) | 2.375 in square |
| `rect-custom` | anything rectangular | the item's own box, with optional inset and corner radius | optional: four holes, set diameter and distance in from each corner | the item's box |

Sources: Craggy Aero, *Instrument Templates*, drawing 510000 rev 0 (2008),
https://www.craggyaero.com/Drawings/Instrument%20Hole%20Templates.pdf (both sizes: square, bolt circle, #8 clearance
holes, hole saw size); Gary Wolf, *Laying out and cutting control panels*, Recreational Flyer issue 1 2017 (RAA
Canada), https://www.raa.ca/magazine_pdf/tech%20articles/Control%20Panels.pdf (3.25 in mounting surface, screws on a
3.5 in circle); EAA, *Planning Your Instrument Panel*,
https://www.eaa.org/eaa/aircraft-building/builderresources/while-youre-building/building-articles/instruments-and-avionics/planning-your-instrument-panel
(3 1/2 in centers between 3 1/8 in instruments). The classic trainer preset uses those 3 1/2 in centers. Its
compass, ignition key and switch row have no cutout profile (real ones mount differently), so the export dialog
lists them.

### Your own profiles

Measured profiles for your own physical panels (for example the AvioWeave family's USB switch, radio and multi
panels) go in [`profiles/my-panels.json`](profiles/my-panels.json). It is **empty on purpose**: those panels have not
been measured yet, and a guessed cutout wastes material. Fill in real caliper measurements, then reload the page.
You can also load such a file in the page with **Add measured profiles...** under *Panel* (kept in this browser).

```json
{
  "profiles": [
    {
      "id": "my-switch-panel",
      "name": "My USB switch panel (measured)",
      "units": "mm",
      "bezel":  { "shape": "rect", "width": 0, "height": 0, "radius": 0 },
      "cutout": { "shape": "rect", "width": 0, "height": 0, "radius": 0 },
      "holes":  { "diameter": 0, "positions": [[0, 0]] },
      "sources": [{ "title": "Measured with calipers by <name>, <date>", "url": "" }],
      "verify": true
    }
  ]
}
```

- `units`: `"in"` or `"mm"` for every number in the profile.
- `bezel`: the part's front flange, which sets the gauge's size on the panel: `{ "shape": "square", "size" }`,
  `{ "shape": "circle", "diameter" }` or `{ "shape": "rect", "width", "height", "radius" }`.
- `cutout`: the hole through the panel: `{ "shape": "circle", "diameter" }` or
  `{ "shape": "rect", "width", "height", "radius" }`.
- `holes.positions`: screw hole centers measured from the **center** of the part, x to the right, y **down**.
- Bad entries are skipped and named under *Panel*; nothing else breaks.

## Save, load and share

- **Save** keeps the panel in this browser with [Anywhere Store](vendor/anywhere-store/README.md) (Lewis Moten's
  storage library, vendored), in IndexedDB. If IndexedDB is not available (some private windows), panels are kept in
  localStorage instead, and *Saved panels* says which. *Save as copy* keeps the old one.
- **Saved panels** (right side) lists them, newest first: *Load*, or *Delete* (asks once more inline).
- **Back up all** downloads every saved panel as one JSON file; **Restore backup** loads it on another computer or
  browser.
- The panel you are working on is also kept as a draft, so a reload or a closed tab does not lose it. The chip next
  to *Save* says whether its latest changes are saved.
- **Export...** > *Download layout JSON*, *Copy layout JSON*, *Import JSON...*, or paste a layout and *Load pasted
  JSON*: share a single layout with someone else.

Browser storage belongs to this browser on this computer; export a backup to keep a copy elsewhere.

### Layout file

```json
{
  "format": "avioweave-cockpit-layout", "version": 1,
  "name": "My panel", "units": "in",
  "panel": { "width": 304.8, "height": 177.8, "radius": 6.35, "color": "#20252b" },
  "grid": { "pitch": 6.35, "show": true, "snap": true },
  "items": [
    { "id": "g1", "kind": "gauge", "type": "airspeed", "x": 12.7, "y": 12.7, "w": 82.55, "h": 82.55, "rot": 0, "profile": "round-80", "options": {} },
    { "id": "t1", "kind": "text", "text": "MASTER", "x": 12.7, "y": 100, "w": 30, "h": 6, "size": 4, "align": "center", "font": "sans-serif", "rot": 0 },
    { "id": "l1", "kind": "line", "x1": 12.7, "y1": 108, "x2": 95, "y2": 108, "width": 0.5 },
    { "id": "r1", "kind": "rect", "x": 120, "y": 20, "w": 30, "h": 15, "rot": 0, "width": 0.5, "radius": 1, "layer": "cut" }
  ]
}
```

Every length is in **millimeters**, whatever `units` says (that is only what the page shows). `rot` is 0, 90, 180 or
270. `profile` is a cutout profile id or `null`. `options` go over the gauge's defaults, as in the cockpit library.
[`examples/`](examples/) has two complete layouts.

## Gauges

The 29 gauges of the [AvioWeave Cockpit](https://github.com/lewismoten/avioweave-cockpit) library 0.2.0 come from
its vendored `src/`: airspeed, attitude, altimeter, turn coordinator, heading indicator, vertical speed, clock and
magnetic compass (Flight); HSI, VOR, ADF and autopilot (Navigation); PFD, MFD and engine strip (Glass displays);
tachometer, oil, fuel, manifold pressure, fuel flow and EGT/CHT (Engine); ammeter/voltmeter, suction and the
annunciator panel (Electrical and systems); switch row, magnetos/key, trim, flaps and landing gear (Switches and
controls). Rectangular ones (PFD, MFD, autopilot, switch row...) keep their shape on the panel. The 30 gauges below are new in this repository, in `src/gauges/`, one file each with the **same
module contract** (`{ type, title, reads, about, options, draw }`), so they can move into the library later. They
add three optional fields the designer reads: `category` (palette group), `demo` (how the demo run moves each field)
and `physical` (a suggested cutout profile id). Each has a short plain-language `about`, shown under *Selection*.

![Every designer gauge at a low, middle and high reading](docs/gauge-sheet-1.png)

| Gauge | Type | Group | Reads (state fields) | Source |
| --- | --- | --- | --- | --- |
| Envelope temperature | `envelope-temp` | Balloon and airship | `envelopeTemp` (deg F) | FAA Balloon Flying Handbook (FAA-H-8083-11), balloon instruments |
| Variometer | `variometer` | Flight | `verticalSpeed` (ft/min; shows fpm or m/s) | FAA Balloon Flying Handbook (FAA-H-8083-11), instruments |
| Propane tanks | `fuel-tanks` | Balloon and airship | `fuelTank1`, `fuelTank2`, `fuelTank3` (0-1) | FAA Balloon Flying Handbook (FAA-H-8083-11), fuel system |
| Pilot light and burner | `pilot-light` | Balloon and airship | `pilotLight`, `burner` (0/1) | FAA Balloon Flying Handbook (FAA-H-8083-11), burner and pilot light |
| Rotor and engine tachometer | `rotor-tach` | Rotorcraft | `engineRpm`, `rotorRpm` (%) | FAA Helicopter Flying Handbook (FAA-H-8083-21), helicopter instruments (dual tachometer) |
| Torque | `torque` | Rotorcraft | `torque` (%) | FAA Helicopter Flying Handbook (FAA-H-8083-21), powerplant instruments |
| Nacelle angle | `nacelle-angle` | Rotorcraft | `nacelleAngle` (deg) | Wikipedia, "Tiltrotor" |
| Envelope pressure | `envelope-pressure` | Balloon and airship | `envelopePressure` (in. water) | Wikipedia, "Blimp" and "Ballonet" |
| Boiler pressure | `boiler-pressure` | Steam | `boilerPressure` (psi) | 49 CFR Part 230 (FRA steam locomotive standards: steam gauges, safety valves) |
| Water glass | `water-glass` | Steam | `waterLevel` (0-1) | 49 CFR Part 230 (FRA): two ways to read the water level, e.g. water glass and gauge cocks |
| Engine telegraph | `engine-telegraph` | Marine | `telegraph` (-3 to 3) | Wikipedia, "Engine order telegraph" |
| Rudder angle | `rudder-angle` | Marine | `rudder` (deg, + = starboard) | Wikipedia, "Rudder angle indicator"; port red, starboard green as on navigation lights |
| Speedometer | `speedometer` | Road | `speed`, `odometer` | FMVSS No. 101, 49 CFR 571.101 (controls and displays) |
| Fuel level | `fuel-level` | Road | `fuelLevel` (0-1) | FMVSS No. 101, 49 CFR 571.101 (fuel gauge, low fuel telltale) |
| Coolant temperature | `coolant-temp` | Road | `coolantTemp` (deg F) | FMVSS No. 101, 49 CFR 571.101 (coolant temperature gauge and telltale) |
| Transmission temperature | `trans-temp` | Road | `transTemp` (deg F) | general towing practice; limits made up |
| Turn signals | `turn-signals` | Road | `turnLeft`, `turnRight` (0/1) | FMVSS No. 101, 49 CFR 571.101 (turn signal telltale) |
| Trailer brake controller | `trailer-brake` | Road | `trailerGain` (0-10), `trailerOutput` (0-1), `trailerConnected` (0/1) | Wikipedia, "Trailer brake controller" |
| Air brake pressure | `air-pressure` | Road and rail | `airPrimary`, `airSecondary` (psi) | FMVSS No. 121, 49 CFR 571.121 (air brakes: gauge, low-pressure warning); 49 CFR 229.53 (locomotive brake gauges) |
| Throttle notch | `throttle-notch` | Rail | `notch` (0 = idle, 1-8) | Wikipedia, "Diesel locomotive" (eight-notch throttle) |
| Load meter | `load-meter` | Rail | `loadAmps` (A) | Wikipedia, "Diesel locomotive" (load meter) |
| Reverser (cutoff) | `reverser` | Steam | `reverser` (-100 to 100 %) | Wikipedia, "Reversing gear" and "Cutoff (steam engine)" |
| Reindeer readiness | `reindeer-readiness` | Holiday | `reindeer` (0-9) | just for fun |
| Magic level | `magic-level` | Holiday | `magic` (0-1) | just for fun |
| Nice list lamp | `nice-list` | Holiday | `nice` (0/1) | just for fun |
| Depth | `depth` | Marine | `depth` (ft) | hobby display |
| Ballast tank | `ballast` | Marine | `ballast` (0-1) | hobby display |
| Battery | `battery` | Electric and hobby | `battery` (0-1), `batteryVolts` | hobby display |
| Radio link | `link` | Electric and hobby | `link` (%) | hobby display |
| GPS satellites | `gps-sats` | Electric and hobby | `gpsSats` (count) | hobby display; the FIX threshold is a rule of thumb |

### Library gauges versus ours

The rule: where the library has a gauge that does the same job as one of ours, the designer uses the library's and
drops ours, and old saved layouts keep loading through a type alias (`TYPE_ALIASES` in `app/catalog.js`). With
library 0.2.0 no gauge qualified, so none was dropped and the alias list is empty (the mechanism is in place and
tested):

| Ours | Library | Why both stay |
| --- | --- | --- |
| `fuel-level` (one tank, 0-1, low-fuel lamp) | `fuel` (two wing tanks, gallons) | A car or truck has one tank; the library's twin meter would show LEFT and RIGHT. |
| `battery` (charge %, volts, for drones and subs) | `ammeter` (amps in/out, system volts) | They answer different questions: how much is left versus is it charging. |
| none | `switches`, `gear-lights` | Nothing of ours overlaps; they are simply new in the palette. |

No type name is shared either (a unit test fails if a library release adds one of our names; the library's gauge
would win). If the library's `fuel` gains a one-tank option, `fuel-level` can become an alias.

Colored arcs, red lines and limits on every dial are made-up examples; set real ones through each gauge's
`options` (under *Selection* > *Options (JSON)*).

## Libraries it uses

Both are vendored (copied into `vendor/`), so the page needs no install and no build step. Each copy has a
`VERSION.md` with the exact version and commit.

- **AvioWeave Cockpit** (MIT), the gauge library: `vendor/avioweave-cockpit/`. Update it with
  `npm run sync-cockpit` (latest tag on GitHub, or `main` when nothing is tagged) or
  `npm run sync-cockpit -- --ref v0.2.0` (the version vendored now), or from a local clone with `-- --from <clone> --ref <tag>`.
- **Anywhere Store** (MIT, Lewis Moten), browser storage: `vendor/anywhere-store/`. Update it with
  `npm run sync-anywhere-store -- --from <anywhere-store clone> [--ref <tag>]`.

Then run the tests.

## Tests

```sh
npm test       # unit tests: snapping, undo/redo, model, laser SVG, profiles, storage, presets, gauges, catalog, repository checks
```

The browser test drives the real page in headless Chromium (Playwright): drag a gauge from the list, grid and edge
snapping, nudges, undo/redo, the Text tool, a cutout profile, save, reload, load, the laser SVG download and the
PNG, knobs and switches during Demo run (and plain selection with it off), and that the right column scrolls to
its end. It also screenshots the page at 1440x760 and 1280x700, every preset, and a sheet of every designer gauge.

```sh
python3 -m http.server 8000 &                                    # serve the repository
NODE_PATH=<node_modules with playwright> node test/browser-designer.mjs http://localhost:8000/ shots
kill %1
```

Only Chromium has been tested. Firefox, Safari, phones and tablets are untried.

## License

MIT. See [LICENSE](LICENSE).
