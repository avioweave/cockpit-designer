<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Cockpit Designer

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


![AvioWeave Cockpit Designer: from browser to cockpit. A laser cutting instrument holes in a wooden panel.](docs/social-preview-640.jpg)

AvioWeave Cockpit Designer. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/ All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

This member is a **drag-and-drop dashboard designer**. Pick gauges, or the real flight hardware you own, from a
list, drop them on a panel, and they snap into place. The gauges move while you work, so you see the finished
dashboard. Start from one of 15 ready-made vehicle dashboards (airplanes, a helicopter, a balloon, a steamboat, a
truck towing an RV, a steam locomotive, a holiday sleigh and more), from a full-width home cockpit built around your
hardware, or start empty. When the layout is right, download **SVGs for a laser cutter**: red cut lines for the
holes, screw holes and outline, black engraving for your labels. A panel bigger than the laser's bed is split into
tiles with joints, and an assembly guide shows how they go together. An optional glareshield with an LED strip can
go over the top.

**Live designer:** https://avioweave.github.io/cockpit-designer/ (any current browser; nothing to install)

> Status: 0.4.2 (pilot view export for AvioWeave Controls and the sim). 8 hardware devices, 59 gauges (29 from the AvioWeave Cockpit library 0.2.1, 30 added here),
> working knobs and switches during Demo run, 15 vehicle presets and a full-width hardware sample, tiling with four
> joint styles and tiles turned to fit, device bodies with collision checks, a base and frame with kerf-bent corners, a glareshield, laser SVG, nested sheets and an assembly guide, a 3D view, save and load in the
> browser. Tested with unit tests and a headless Chromium test (see Tests). It draws pictures of instruments for
> games, simulators and panel making; it is **not** for real navigation. **Some hardware sizes are estimates (drawn
> hatched): measure your devices, and check every cutout against your real parts, before you cut.**

![The designer with the classic trainer panel: gauge list on the left, the panel in the middle, properties on the right](docs/designer-1440x760.png)

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Using the designer

Open the [live designer](https://avioweave.github.io/cockpit-designer/), or run it yourself through any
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

## Your hardware

The first group in the list is **Your hardware**: the AvioWeave family's USB devices, with generic names. Drop one
on the panel and it appears at its real size, drawn as seen from the front, with dashed red lines where the laser
cuts. Select it to see where each number comes from, and how much room its body needs behind the panel (dotted box).

| Device | Fits the panel how | Size on the panel (mm) | Screw holes | Sizes from |
| --- | --- | --- | --- | --- |
| Instrument display panel | **open face with screw ears** (default), in front (body through one opening) or behind (screen window, knob and button holes) | 94 x 85 | 4 x 4.5 mm, 85 x 76 mm apart | maker's 1:1 template; *front* adds the stand hinge clearance, an **estimate** |
| Radio panel | open face with screw ears (default), in front or behind | 283 x 85.1 | 4 x 4.5 mm, 274 x 76 mm apart | maker's 1:1 template (front and side views: 261 x 79 mm rear body) |
| Autopilot panel | open face with screw ears (default) or in front | 282 x 84 | as the radio panel | maker's technical specifications, plus the maker's note that the radio panel's mounting sizes apply |
| Switch panel | open face with screw ears (default) or in front | 282 x 84 | as the radio panel | as the autopilot panel |
| Single knob controller | screwed onto the panel face (default), the same with its USB cable through the panel, or behind the panel with the knobs through one hole | 24.1 x 61.38 base | 4 x 2.4 mm pilot holes for the supplied M2.9 self-tapping screws, 15.57 x 54.88 mm apart | maker's dimension drawing (holes, base); the base width is scaled from it; the knob hole, USB hole and depth behind are **estimates** |
| Throttle quadrant | slides in from the panel's lower edge | 279 x 160 slot | none | maker's overall size (273 mm wide, 382 mm deep); the slot height is an **estimate** |
| Yoke | slides in from the panel's lower edge | 279 x 150 slot | none | maker's overall size (273 mm wide, 410 mm deep); the slot height is an **estimate** |
| HOTAS throttle | slides in from the panel's lower edge | 231 x 120 slot | none | a retail listing's size: an **estimate** |

Rules the designer keeps:

- **Every number has a source**, recorded in `app/hardware.js` and listed under *Selection* > *Where these numbers
  come from*: *measured by owner*, *maker's published data* (with a link), or *estimate, measure before cutting*.
  Dimensions are facts; the drawings they come from are cited, not copied.
- **Estimates are drawn hatched with a MEASURE badge**, the palette says *measure first*, and every export (laser
  SVG description, export dialog, part files, assembly guide) says MEASURE BEFORE CUTTING and names what to check.
- A **slide-in** device cuts a U-shaped slot open at the panel's lower edge, so it always sits on that edge (moving
  it up or down does nothing; it does not turn).
- The rudder pedals are not here: they don't mount on a panel.

### Open face with screw ears

How the owner's own dashboard is built: **one big opening over the device's whole face**, so every button, knob and
screen stays reachable, with small **round ears** reaching into the opening where the screws go, each with its
screw hole at the center. The device sits behind the panel and is screwed on through the ears. The cut is one closed
outline (the face rectangle plus the margin, with a round bite of panel left at each screw), so the laser follows it
in one pass; a screw far from any edge gets a tongue from the nearest edge.

Select the device to set:

- **Ear radius**: automatic is 2.5 x the hole's radius, raised so at least one **minimum web** of wood is left round
  the hole (with a 4.5 mm hole and a 6 mm web that is 8.25 mm). A smaller value you type is raised the same way.
- **Screw hole**: 4.5 mm, clearance for M4.
- **Face margin**: 1 mm all round the face.

*Faceplate behind the panel* (a window for each screen and a hole for each knob or button) and *in front* remain as
choices under *How it is fitted*. The ears show in 2D (panel-colored over the faceplate's corners), in 3D and in the
laser SVG.

![The radio panel's open-face cutout in the laser SVG: one outline with a round ear and screw hole at each corner](docs/screw-ears-svg.png)

### Device bodies and collisions

A slide-in device (yoke, throttle quadrant, HOTAS throttle) stands on the table at the panel's lower edge. Its
**housing** slides in through the slot and sits behind and under the panel (no taller than the slot); its **handle or
levers** reach out on the pilot's side and rise well above the slot. The 2D view draws that pilot-side front view as a
**see-through body** over the panel (from the maker's overall height; hatched where it is an estimate), so you see
what it covers. How the maker's overall depth splits between housing and pilot side is an **estimate** (yoke 270 mm
behind and 140 mm in front of 410; quadrant 290 and 92 of 382): measure yours. *Room behind* (under Issues)
also outlines the room each faceplate needs behind the panel.

**Issues** (top of the right side) lists every **collision**: a body or room-behind box overlapping a gauge, a
cutout, another device, the glareshield, or the frame, base, back brace or ribs. Collisions are red and crossed out
on the panel; click one to select the items. They block the laser files until fixed, unless you tick *Export anyway*
in the export dialog. Minimum-web warnings are listed there too.

Sources:

- Instrument display panel: maker's mounting template, May 2009 v1, 1:1, with labeled dimensions (85 and 76 mm hole
  spacing, 4.5 mm holes, 73 x 57 mm body, M4 pan head screws with plastic washers),
  https://web.archive.org/web/2015/http://www.saitek.com/manuals/PZ46_TEMPLATE_1%20-%20May09.pdf. Button, knob and
  screen positions are traced from the 1:1 drawing (about +-0.3 mm).
- Radio panel: maker's mounting template, May 2009 v1, 1:1 (274 and 76 mm hole spacing, 261 mm wide and 79 mm high
  rear body, M4 pan head screws),
  https://web.archive.org/web/2015/http://www.saitek.com/manuals/PZ69_TEMPLATE_1%20-%20May09.pdf.
- Autopilot and switch panels: maker's support article, *Construction dimensions for Flight Panels* (the radio
  panel's mounting dimensions also apply),
  https://support.logi.com/hc/en-us/articles/360023177074-Construction-dimensions-for-Flight-Panels, and technical
  specifications (282 x 84 mm front),
  https://support.logi.com/hc/en-us/articles/360023303134-Flight-Multi-Panel-Technical-Specifications.
- Yoke: maker's product page (base 273 mm wide, 410 mm deep, 208 mm high),
  https://flyhoneycomb.com/products/alpha-flight-controls.
- Throttle quadrant: maker's product page (273 mm wide, 382 mm deep, 198 mm high),
  https://eu.flyhoneycomb.com/fr/products/bravo-throttle-quadrant.
- HOTAS throttle: a retail listing (225 x 185 x 170 mm),
  https://www.redcorp.com/en/product/game-controller/logitech/g-saitek-pro-flight-x56-rhino-945-000059/31907734.
- Single knob controller: the maker's mounting page and dimension drawing (four 3.00 mm holes 15.57 x 54.88 mm
  apart, a 61.38 mm base, 22.25 mm body, four M2.9 x 9.5 self-tapping screws supplied for a wooden panel),
  https://docs.siminnovations.com/knobster/mounting and https://docs.siminnovations.com/knobster/dimensions.pdf.
  The panel gets 2.4 mm pilot holes for those screws; the knob stack size and USB plug hole are estimates.

### Measure it

**Measure it...** (under Your hardware, or under *Selection* for a device to start from its numbers) is a form for
your own measurements, in millimeters, from the **top-left corner of the front face**, x to the right, y down:
overall width and height, corner radius, screw hole diameter and positions (one `x, y` per line), the openings
(`rect x y width height label` or `circle cx cy diameter label`, one per line), or the slot width and depth for a
slide-in device, and the depth the body needs behind the panel. A preview shows the cut lines as you type.
*Save to this browser* adds it to Your hardware marked *measured*; *Download my-panels.json* writes the file to keep
in the repository; *Import...* reads one back. A measured device with the same id as one of ours replaces ours.

### Minimum web

Laser-cut sheet cracks where too little material is left between holes. The designer keeps at least the **minimum
web** (default 6 mm, under *Laser and tiles*) between holes of different items, between a hole and the panel edge
(a slot may run out of the lower edge), and between a hole and a tile seam. Where it is less, a red line joins the
two spots and *Laser and tiles* lists it; overlapping faceplates are shaded red. When you drag hardware, its edges
snap to "touching" and to "one web apart" from other physical items.

## Laser bed, tiles and joints

*Laser and tiles* (right side) sets the machine and material:

| Machine | Sheet | Cut area | Notes |
| --- | --- | --- | --- |
| Pro model (default) | up to 20 x 18 in | about 19.5 x 11 in | the passthrough slot takes 20 in wide sheet up to 1/4 in thick, any length (tick *Passthrough slot*) |
| Base model | up to 20 x 18 in (common 12 x 20 in sheets fit) | about 19.5 x 11 in | |
| Small model | 12 x 12 in | 11 x 8.5 in | |
| Custom | you type it | you type it | |

Sources: the maker's tech specs, Performance Series (material up to 20 in wide and 18 in deep, unlimited depth on the
Pro; cutting area about 19.5 x 11 in), https://glowforge.com/b/tech-specs/performance; Pro Passthrough support
article (20 in wide, up to 1/4 in thick, as long as you want),
https://support.glowforge.com/hc/en-us/articles/360047669153-pro-passthrough; Craft Series tech specs (12 x 12 in
material, 8.5 x 11 in cutting area), https://glowforge.com/b/tech-specs/craft. A laser cannot reach the sheet's
edges, so each part must fit the cut area less the **margin** (default 6 mm). Material thickness defaults to 1/8 in
(3 mm) plywood or acrylic; **kerf** (the width the beam burns away, default 0.2 mm) and the joint **fit** gap are
yours to set after a test cut.

![A 40 in wide home cockpit split into six tiles, with your hardware and the Laser and tiles settings](docs/home-cockpit-1440x760.png)

- **Split to fit bed** places the fewest seams that make every tile fit the cut area, each seam at least one web
  away from every cutout and screw hole (and off the faceplates where it can). Drag a blue seam by the round grip at
  either end, or type its position; *+ Seam* adds one, *No seams* removes them. A seam through a cutout turns red.
- **Joint styles** (all drawn kerf/2 outward on every mating edge, so they meet after cutting, plus the fit gap):
  - *Straight seam + backer strip*: 40 mm strips behind each seam, with screw holes, exported as extra parts;
  - *Puzzle / dovetail tabs* (16 mm heads, 10 mm deep, about one per 90 mm);
  - *Bowtie (butterfly) keys*: notches in both tiles and a separate key to glue in;
  - *Finger joint* (12 mm fingers, 8 mm deep).
  Tabs only go where they stay one web away from every hole; next to a slot they point into the other tile. Where a
  seam has no room for any, it is a plain butt joint and the export says so.
- **Turning to fit**: a tile or part may lie on the bed a quarter turn round. *Split to fit bed* picks, for each tile,
  the way that needs the fewest tiles and then the shortest seams (a 500 x 300 mm panel is 4 tiles as drawn, 2 when
  the halves turn). The nester turns parts 0 or 90 degrees to pack fewer sheets (a half turn never changes a box).
  Each tile shows a **feed arrow** on the panel: blue as drawn, amber turned, red too big; with *Passthrough* the
  arrow is the feed direction. Text and part numbers turn with the part, so they read the same on the wood.
  **Lock** a part (export dialog, *Parts one by one*) to keep it as drawn: for grain direction or engraving.
- Every tile and strip has its **part number** engraved (A1, B1, ... by column and row; S1 strips; K1 keys; W wall
  parts) and an arrow for each neighbor (`A2 -> joins B2`), on a blue **LABEL** layer: engrave it lightly, or set it
  to ignore.

## Glareshield

*Glareshield* (right side) adds a hood over the panel's top: a **top plate** sticking out from the panel's face, a
**fascia** wall of the height you set hanging from its front edge, **side pieces**, and an optional **LED strip**
channel under the plate (a low ledge hides the strip from your eyes; a hole passes its wire). Pick a shape (*Curved*,
*Angled*, *Arch*, *Straight*) or edit the outline points (seen from above: across the panel, out from its face; a
*Round* point becomes a curve of that radius). Curves are cut either as **kerf-bent** strips (rows of staggered slits
over exactly the curve's length, measured as angle x radius, so flat sheet bends to it) or as **stacked ribs**.
A radius under 6 x the material thickness gets a warning. Tabs on the fascia, sides and ledge fit slots in the plate
(never inside a bend). Parts longer than the bed are split, with splice plates.

![The glareshield seen from above in the side pane: the hood outline, its curves and the LED channel](docs/glareshield-top.png)

## Base and frame

*Base and frame* (right side) builds a box for the whole dashboard:

- **Frame**: walls all round the panel, as deep as you set, with an optional **top lip**. Each corner is **hard** (a
  real finger joint, drawn kerf/2 outward so the fingers mate after cutting) or **round**: drag the orange handle on
  the panel's corner, or type a radius. A round corner is cut as a **kerf-bent strip** (rows of staggered slits whose
  zone is exactly the arc length, centerline radius x angle, so flat sheet bends to it) or as **ring stacks**. The
  slits show as ticks in 2D, as lines in 3D, and in the pane's flat view of the strip.
- **Bottom**: a **base** plate on the table, a bottom lip, or nothing. Walls and the panel join it with tab and slot.
- **Back**: none, a **back brace** across the walls, or **ribs** placed between the devices.
- **Tilt**: the panel leans back; the side walls' lower ends are cut on the slant to sit flat on the base.

Every frame part (E numbers) is split to the bed with splice plates, turned to fit, numbered, and listed in the
assembly guide, whose steps go base, walls, panel, glareshield.

![The home cockpit in its enclosure in 3D from the left-front: walls with kerf-bent top corners, base, the panel leaning back, blue pilot-side handles and levers](docs/enclosure-3d.png)

![The same from the right-front: the right side wall and its kerf-bent corner](docs/enclosure-3d-right.png)

![From behind: grey slide-in housings behind the panel in the base's notches, the back brace](docs/enclosure-3d-back.png)

## Exports for large panels

*Export...* > *Tiles, parts and assembly guide*:

- **Download nested sheets SVG**: every part laid out on sheets the size of the cut area (dashed green GUIDE boxes,
  never cut), one after another.
- **Download each part**, or one at a time under *Parts one by one*: one SVG per part, the page sized to the bed.
- **Download assembly guide SVG** or **Print guide / PDF...** (choose *Save as PDF* in the print dialog): the whole
  panel with tile outlines and numbers, joints, screw holes, slots, hatched estimates and the glareshield; a parts
  list with sizes and whether each fits the bed; fasteners and supplies; steps; and every warning.

![The assembly guide for the home cockpit](docs/assembly-guide.png)

## 3D view

**3D** in the header (or *3D view...* under Glareshield or Base and frame) shows the panel with its holes and screw
ears, the gauges and devices on it, **grey** boxes for the room behind the panel (device bodies and slide-in
housings), **blue** boxes for the slide-in devices' handles and levers on the pilot's side, the glareshield with its LED light, and the whole enclosure: walls with their hinge slits, base, brace
or ribs, leaning back at the tilt. Drag to turn it,
scroll to zoom. three.js (vendored, MIT) loads only when you open it.

![The home cockpit in 3D: the hood and its LED strip over the panel](docs/glareshield-3d.png)

## Vehicle presets

Pick one from *Vehicle preset...* in the header (*Built from your hardware* at the end of the list has the
full-width home cockpit). The two trainers are the cockpit library's own `classic-trainer`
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
| `CUT` | red `#ff0000`, hairline | instrument cutouts, device openings, screw holes, rectangles set to *Cut*, and the panel outline with any slide-in slots notched in (last, so the panel drops free after the inside cuts) |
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

Your measurements go in [`profiles/my-panels.json`](profiles/my-panels.json). It is **empty on purpose**: nothing
in it has been measured yet, and a guessed cutout wastes material. It has two lists: `profiles` (instrument cutouts,
below) and `devices` (whole devices for Your hardware, written by the **Measure it** form; the file's
`deviceExample` shows the fields, all in mm from the front face's top-left corner). Fill in real caliper
measurements, then reload the page. You can also load profiles in the page with **Add measured profiles...** under
*Panel*, and devices with *Import...* in Measure it (kept in this browser).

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
  "format": "avioweave-cockpit-layout", "version": 3,
  "name": "My panel", "units": "in",
  "panel": { "width": 304.8, "height": 177.8, "radius": 6.35, "color": "#20252b" },
  "grid": { "pitch": 6.35, "show": true, "snap": true },
  "items": [
    { "id": "g1", "kind": "gauge", "type": "airspeed", "x": 12.7, "y": 12.7, "w": 82.55, "h": 82.55, "rot": 0, "profile": "round-80", "options": {} },
    { "id": "t1", "kind": "text", "text": "MASTER", "x": 12.7, "y": 100, "w": 30, "h": 6, "size": 4, "align": "center", "font": "sans-serif", "rot": 0 },
    { "id": "l1", "kind": "line", "x1": 12.7, "y1": 108, "x2": 95, "y2": 108, "width": 0.5 },
    { "id": "r1", "kind": "rect", "x": 120, "y": 20, "w": 30, "h": 15, "rot": 0, "width": 0.5, "radius": 1, "layer": "cut" },
    { "id": "d1", "kind": "device", "device": "radio-panel", "mount": "open", "ears": { "hole": 4.5, "margin": 1 }, "x": 160, "y": 20, "w": 283, "h": 85.1, "rot": 0 }
  ],
  "machine": { "preset": "hobby-pro", "materialW": 508, "materialH": 457.2, "cutW": 495.3, "cutH": 279.4, "margin": 6, "thickness": 3.175, "kerf": 0.2, "web": 6, "passthrough": false },
  "tiling": { "joint": "puzzle", "seamsX": [324.7], "seamsY": [], "fit": 0, "locked": ["A1"] },
  "enclosure": { "enabled": true, "depth": 100, "setback": 6, "top": true, "bottom": "base", "baseDepth": 220, "tilt": 10, "corners": [{ "style": "round", "r": 40 }, { "style": "round", "r": 40 }, { "style": "hard", "r": 0 }, { "style": "hard", "r": 0 }], "curve": "kerf", "back": "brace", "braceH": 60 },
  "wall": { "enabled": false, "height": 50, "depth": 110, "points": [{ "x": 0, "z": 110, "smooth": false, "r": 0 }, { "x": 1016, "z": 110, "smooth": false, "r": 0 }], "curve": "kerf", "corner": "tabs", "led": { "enabled": true, "width": 10, "ledge": 14, "holeX": 30, "holeD": 8 } }
}
```

Every length is in **millimeters**, whatever `units` says (that is only what the page shows). `rot` is 0, 90, 180 or
270. `profile` is a cutout profile id or `null`. `mount` is `open` (screw ears), `front`, `behind`, `surface`,
`cable` or `slide`; `ears.r` is set only when you override the automatic ear radius. `tiling.locked` lists part
numbers that never turn on the bed. Corners run top-left, top-right, bottom-right, bottom-left. `options` go over the gauge's defaults, as in the cockpit library.
A `device` item names a Your hardware device and how it is fitted (`front`, `behind` or `slide`). `machine`,
`tiling` and `wall` are new in version 2; version 1 files load with the defaults.
[`examples/`](examples/) has two complete layouts.

## Pilot view: cockpit config for AvioWeave Controls and the sim

**Export...** > *Pilot view* saves a **vehicle cockpit config** (`<panel>.cockpit.json`): which vehicle type the panel
belongs to, where the pilot's eyes are, where they look, how far the head may turn, the panel's size, every gauge
with its on-screen knobs and switches, and the AvioWeave Controls action each one does (the MASTER switch is
`electrical.battery`, the gear handle `flight.gear`; a baro knob is panel only). Import it in
[AvioWeave Controls](https://avioweave.github.io/controls/) (Cockpit tab): Controls shows which of your keys and USB
controls work each on-screen control, and the [AvioWeave Sim](https://avioweave.github.io/sim/) uses the eye point,
look direction and field of view for its cockpit camera of that vehicle (it keeps its own camera without one).

- Vehicle: picked from the preset you started from (classic and glass trainers = light single, diesel locomotive,
  car...), or chosen by hand.
- Field of view (vertical), look down angle, eye-to-panel distance, and seat up/back offsets from the sim's own pilot
  eye point. The defaults depend on the vehicle family (aircraft look 8 degrees down, cars 4, trains 3). These
  settings are kept in the layout file (`cockpit`) so the next export starts from them.
- The format is `avioweave-vehicle-cockpit` version 1, documented in Controls'
  [COCKPIT-CONFIG.md](https://github.com/avioweave/controls/blob/main/docs/COCKPIT-CONFIG.md) with a
  [JSON Schema](https://avioweave.github.io/controls/schema/vehicle-cockpit.v1.schema.json). Code: `app/cockpit-config.js`.

## Gauges

The 29 gauges of the [AvioWeave Cockpit](https://github.com/avioweave/cockpit) library 0.2.1 come from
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
library 0.2.0 and 0.2.1 no gauge qualified, so none was dropped and the alias list is empty (the mechanism is in
place and tested):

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

They are vendored (copied into `vendor/`), so the page needs no install and no build step. Each copy has a
`VERSION.md` with the exact version and commit.

- **AvioWeave Cockpit** (MIT), the gauge library: `vendor/avioweave-cockpit/`. Update it with
  `npm run sync-cockpit` (latest tag on GitHub, or `main` when nothing is tagged) or
  `npm run sync-cockpit -- --ref v0.2.1` (the version vendored now), or from a local clone with `-- --from <clone> --ref <tag>`.
- **Anywhere Store** (MIT, Lewis Moten), browser storage: `vendor/anywhere-store/`. Update it with
  `npm run sync-anywhere-store -- --from <anywhere-store clone> [--ref <tag>]`.
- **three.js** r170 (MIT), for the 3D view only: `vendor/three/`, copied from the cockpit library's demo; loaded on
  demand.

Then run the tests.

## Tests

```sh
npm test       # unit tests: snapping, undo/redo, model, laser SVG, profiles, storage, presets, gauges, catalog,
               # hardware profiles, web check, tiling, joints (kerf and fit), glareshield, part exports, repository checks,
               # rotation, collisions, screw ears, the knob controller, the enclosure (test/v040.test.mjs),
               # the pilot-view cockpit config export (test/cockpit-config.test.mjs)
```

The browser test drives the real page in headless Chromium (Playwright): drag a gauge from the list, grid and edge
snapping, nudges, undo/redo, the Text tool, a cutout profile, save, reload, load, the laser SVG download and the
PNG, knobs and switches during Demo run (and plain selection with it off), and that the right column scrolls to
its end. For hardware it drags a device from Your hardware, switches a mount, checks slide-ins stay on the lower
edge and the web warning, loads the full-width sample, drags a seam, splits to fit, downloads the nested sheets,
the assembly guide and the laser SVG, opens the 3D view and saves a device through Measure it. It also screenshots
the page at 1440x760 and 1280x700, every preset, the home cockpit, the guide, the glareshield and a sheet of every
designer gauge.

```sh
python3 -m http.server 8000 &                                    # serve the repository
NODE_PATH=<node_modules with playwright> node test/browser-designer.mjs http://localhost:8000/ shots
kill %1
```

Only Chromium has been tested. Firefox, Safari, phones and tablets are untried.

## License

MIT. See [LICENSE](LICENSE).
