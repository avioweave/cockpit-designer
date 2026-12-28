# Changelog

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
