# Cross-repo audit (2027-01-01)

Scope: verify this repo's tests and live demo for real, and check real consumption across
avioweave/cockpit, avioweave/cockpit-designer, avioweave/power-levers, avioweave/instrument-panel
and avioweave/materials. No bugs found in this repo during this pass.

## Verified (fresh clone, head bcc7bbb)
- `npm test`: 148 tests, all pass.
- Live Pages (`https://avioweave.github.io/cockpit-designer/`) `test/browser-designer.mjs`: 82/82
  checks pass, 0 console errors — covers drag/snap/undo, laser SVG export, the "cockpit config"
  (vehicle/eye/Controls-action) export, Demo-run knob interactivity, hardware collision detection,
  tiling/enclosure/glareshield, and the 3D preview.

## Cross-repo consumption: this repo's layouts are NOT loadable by avioweave/cockpit's `mount()`
See avioweave/cockpit's own AUDIT.md for the full writeup (same finding from the other side). In
short: this repo's saved layout format (`avioweave-cockpit-layout`, absolute mm positions, laser
profiles, devices) and the cockpit library's dashboard config (`columns`/`rows`/`gauges: [...]`,
auto-flow) are different schemas with no converter between them. This repo already renders gauges
correctly using the library's vendored `drawGauge()` at absolute positions for its own preview, so
the *art* matches — only a load-into-the-other-tool's-own-layout-engine path is missing.
**Needs Lewis's decision**: whether a one-way "export as cockpit dashboard config" feature is wanted
here (see avioweave/cockpit's AUDIT.md for the concrete shape it would need). Not built in this audit
since it's new scope, not a fix to broken behavior — the two tools work correctly on their own terms.

## Cross-repo consumption: avioweave/materials
Not adopted. avioweave/materials' `docs/ADOPTION.md` names `app/preview3d.js`'s panel material as a
candidate swap for `cockpit-panel` (CD1: "None to the eye" expected diff). This repo's `package.json`
has no `@avioweave/materials` dependency and `app/preview3d.js` still builds its own panel material
locally. Intentional per materials' own "adoption is a later task per repo" stance — not a bug, just
unfinished roadmap work; flagging for visibility, not fixed here (a material swap on the live laser
preview is exactly the kind of visual change that should go through Lewis, not be pushed silently).
