# Changelog

## 0.2.0

- AvioWeave Cockpit library 0.2.0 vendored (29 gauges, up from 11): PFD, MFD, HSI, VOR, ADF, compass, autopilot,
  engine strip, manifold pressure, fuel flow, EGT/CHT, ammeter, suction, annunciator, switch row, magnetos, trim,
  landing gear. New palette groups: Navigation, Glass displays, Electrical and systems, Switches and controls.
- Rectangular gauges keep their frame's shape when added, resized or swapped; laser face outlines are boxes for them.
- Knobs, buttons and switches work during Demo run (click a half or scroll; Shift = big step); edit clicks still
  select and drag, and with Demo run off nothing operates. The key springs back from START to BOTH.
- Classic trainer and glass trainer presets are now the library's presets laid out cell for cell at real size
  (PFD and MFD cut as rectangular screens; 2 1/4 in standby instruments).
- Gauge type aliases for layouts from older versions (`TYPE_ALIASES`); none needed yet: no library gauge replaces
  one of ours.
- Right column: the backup buttons sit above the saved list, the panes show a scrollbar and an edge glow when there
  is more to scroll to, and the work area is pinned to the window height.
- Demo numbers for the new library fields (engine, electrics, radios, autopilot, map).

## 0.1.0

First release.

- Drag-and-drop panel designer: searchable, grouped gauge list; drag or click to add; move, square resize, delete,
  multi-select (Shift-click, drag a box), align and space evenly; quarter turns; arrow-key nudge; copy, paste,
  duplicate; undo and redo for every change, including loading a preset or a file.
- Snapping: adjustable grid, other items' edges and centers with guide lines, the panel's edges and center, and
  equal spacing between neighbors. Alt places freely.
- Panel size, corner radius and color in inches or millimeters.
- Gauges move live: a demo run, or a slider from low to high readings.
- 15 vehicle presets: classic trainer, glass trainer, helicopter, VTOL tilt-rotor, blimp, hot-air balloon,
  paraglider, steamboat, car, truck towing an RV, diesel locomotive, steam locomotive, holiday sleigh, R/C submarine,
  quadcopter drone.
- 30 new gauges in `src/gauges/` on the cockpit library's module contract, with plain-language explanations and
  sources.
- Physical cutout profiles: 3 1/8 in (80 mm) and 2 1/4 in (57 mm) round instruments from public layout guides,
  a custom rectangle, and an empty `profiles/my-panels.json` slot for measured panels.
- Engraving text, lines and rectangles (engrave or cut).
- Laser SVG export in mm or inches with red CUT and black ENGRAVE layers, warnings for gauges without a cutout;
  PNG and picture SVG export.
- Save, load, delete, back up and restore panels in the browser with Anywhere Store (IndexedDB, localStorage
  fallback); layout JSON download, copy, import and paste; autosaved draft.
- Vendored AvioWeave Cockpit 0.1.0 and Anywhere Store 0.1.0 with sync scripts.
