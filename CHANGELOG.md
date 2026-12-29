# Changelog

## 0.4.2

Exports the panel as a **vehicle cockpit config** for AvioWeave Controls and the sim.

- **Export...** > *Pilot view*: vehicle type (from the preset you started from, or picked), field of view, look down
  angle, eye-to-panel distance, seat up/back. *Download cockpit config* / *Copy cockpit config* write format
  `avioweave-vehicle-cockpit` version 1 (spec and JSON Schema in AvioWeave Controls): the eye point as an offset from
  the sim's own pilot eye, look direction, head limits, the panel size, every gauge with its on-screen controls and
  the Controls action each one does, the USB hardware on the panel with its Controls device class, and the layout.
- The pilot-view settings are kept in the layout (`cockpit`, optional; older layouts load as before).
- Tests: 148 unit tests (test/cockpit-config.test.mjs); the browser test downloads a cockpit config.

## 0.4.1

Fixes the 3D view's slide-in devices, which stood almost wholly in front of the panel under a caption that called
them "room behind the panel".

- A slide-in device (yoke, throttle quadrant, HOTAS throttle) is now two regions: its **housing**, which slides in
  through the slot and sits behind and under the panel (no taller than the slot), drawn grey like the other
  room-behind boxes; and its **handle or levers** on the pilot's side, drawn blue as in the 2D body layer. The split of
  the maker's overall depth (yoke 270 behind + 140 in front of 410 mm; quadrant 290 + 92 of 382 mm) is a new, named
  estimate, hatched and listed in every export. It replaces the old 80 mm behind / the rest in front.
- Collisions treat the two regions apart: the pilot-side part against gauges, faces and the glareshield; the housing
  against ribs, the brace and other room behind. Back ribs step round housings; the base notches are as deep as
  each housing (the full-width sample's base is now 340 mm deep, so they fit).
- The 3D caption says what the colors mean: grey behind the panel, blue on the pilot's side.
- The right side wall was always there (the last piece of the kerf-bent frame strip, E1.4); the default camera looks
  from the left-front, where the panel hides it. The browser test now also shoots the 3D view from the right-front.
- Tests: 144 unit tests, browser checks for the caption and both front corners.

## 0.4.0

Answers the owner's first build: boards turn to fit the bed, device bodies show (and collide) in 2D, a base and
frame go round the dashboard, open-face cutouts with screw ears, and the single knob controller.

- **Rotation**: *Split to fit bed* picks, per tile, as drawn or a quarter turn, for the fewest tiles and then the
  shortest seams, still honoring the web and cutout clearance. The nester turns parts 0/90 degrees to pack fewer
  sheets. Feed arrows on every tile (blue as drawn, amber turned, red too big; the passthrough feed direction
  labeled); text and labels turn with their part; a per-part **lock rotation** toggle in the export dialog.
- **Device bodies**: the yoke, throttle quadrant and HOTAS throttle draw their whole front view (shaft housing, lever
  tops) as a see-through body layer over the panel, from the maker's overall heights; faceplates can outline their
  room behind. **Issues** pane: collisions of bodies and keep-outs with gauges, cutouts, devices, the glareshield and
  the enclosure, shown red on the panel; they block the laser files unless *Export anyway* is ticked. The home cockpit
  sample was rearranged so nothing collides.
- **Base and frame**: perimeter walls with an optional top lip, hard corners (finger joints) or round corners
  (kerf-bent strips with the slit zone equal to the arc length, or ring stacks) dragged from handles on the panel; a
  base plate, a bottom lip or nothing; a back brace or ribs placed between devices; a tilt with the side walls cut on
  the slant; tab-and-slot joints to the base and panel. All of it split, turned, numbered and in the guide, whose steps
  now go base, walls, panel, glareshield. The 3D view shows the whole enclosure and its hinge slits.
- **Open face with screw ears**: the default mount for the instrument display, radio, autopilot and switch panels.
  One opening over the whole face, with round ears reaching in at each screw (template positions); settings for the
  ear radius (2.5 x the hole radius, raised to keep the minimum web), the hole (4.5 mm, M4 clearance) and the face
  margin (1 mm). Shown in 2D, 3D and the laser SVG; *behind the panel* stays a choice.
- **Single knob controller** in Your hardware: the maker's dimension drawing for the base and its four screw holes
  (2.4 mm pilot holes for the supplied M2.9 self-tapping screws); surface, cable-through and behind mounts; the knob
  hole, USB hole and depth behind hatched as estimates.
- Layout files are format 3 (enclosure, rotation locks, ear settings); format 1 and 2 files still load, keeping
  their saved mounts.
- Tests: 143 unit tests (17 new for rotation, collisions, ears, the knob, the enclosure) and 76 browser checks.

## 0.3.0

Physical hardware becomes the main thing you lay out, and a panel bigger than the laser bed can be cut in tiles.

- **Your hardware** palette group: instrument display panel, radio panel, autopilot panel, switch panel, throttle
  quadrant, yoke and HOTAS throttle (generic names). Each device has its real outline, cut openings (front or behind
  mounting for faceplates), screw holes, a keep-out box for its body, a front-view drawing and a source for every
  number: maker's published template, maker's published size, measured by owner, or an estimate. Anything resting
  on an estimate is drawn hatched with a MEASURE badge, and every export warns about it.
- The radio panel template (front and side views) gives the long panels' 274 x 76 mm screw pattern and the
  261 x 79 mm rear body; the instrument display template gives its 85 x 76 mm pattern and 73 x 57 mm body. The yoke
  and quadrant use the maker's overall sizes; how far their slots reach up the panel is an estimate.
- Slide-in devices (yoke, quadrant, HOTAS throttle) cut a slot open at the panel's lower edge and stay on that edge.
- **Measure it** form: overall size, screw holes from the top-left corner, openings, slot width and depth, depth
  behind the panel; live preview; saves in the browser; downloads and imports `profiles/my-panels.json` (new
  `devices` list).
- **Minimum web** check (default 6 mm): red marks on the panel where holes come too close to each other, to an edge
  or to a tile seam, or where faceplates overlap. Physical items also snap to "one web apart".
- **Laser and tiles**: machine presets from the maker's published specs (Pro model by default, with a passthrough
  switch; base and small models; custom), material thickness, kerf, margin. *Split to fit bed* places seams that
  keep clear of every cutout; drag the blue seams by their grips or type their positions. Joints: straight seam
  with backer strips (extra parts), puzzle (dovetail) tabs, bowtie keys or finger joints, all kerf-compensated with
  an optional fit gap; tabs point toward whichever side has room.
- **Glareshield**: an optional hood with a top plate, a front wall of straight stretches and rounded corners
  (curved, angled, arch, straight shapes, or edit the points), side pieces and an LED strip channel with a ledge
  and wire hole. Curves are kerf-bent strips (slit zone as long as the arc) or stacked ribs. Parts longer than the
  bed are split with splice plates.
- **Export**: one SVG per part sized to the bed, a nested sheet layout, and a printable assembly guide (tile
  outlines and numbers, joints, screws, glareshield, parts list, fasteners and supplies, steps, warnings). Parts are
  engraved with their number and "A2 -> joins B2" arrows on a separate LABEL layer. The single-panel laser SVG now
  cuts device openings and notches slots into the outline.
- **3D view**: the panel, devices, body room behind it and the glareshield with its LED light, drawn with three.js
  loaded only when you open it.
- Sample *Home cockpit, full width (your hardware)*: a 40 in panel in six tiles with puzzle joints and a curved
  glareshield.
- Layout format version 2 (`machine`, `tiling`, `wall`, and `device` items); version 1 files still load.
- AvioWeave Cockpit library 0.2.1 vendored (unlit gear lamps dark gray, a five-row glass trainer, trim and gear
  ownership badges, hangar model-state wiring). The glass trainer preset follows the new five-row layout.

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
