import test from 'node:test';
import assert from 'node:assert/strict';
import { snapMove, snapValue, spacingAxis, roundTo, guidesFor } from '../app/snap.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const panel = { width: 300, height: 200 };

test('grid: the box corner lands on the nearest grid line', () => {
  const r = snapMove({ x: 13.1, y: 27.4, w: 50, h: 50 }, { grid: { snap: true, pitch: 6.35 }, objects: false });
  near(r.x, 12.7); near(r.y, 25.4);
  assert.deepEqual(r.guides, []);
  near(roundTo(9.6, 6.35), 12.7);
});

test('grid off and objects off: the box stays where it was dropped', () => {
  const r = snapMove({ x: 13.1, y: 27.4, w: 50, h: 50 }, { grid: { snap: false, pitch: 6.35 }, objects: false });
  assert.equal(r.x, 13.1); assert.equal(r.y, 27.4);
});

test('edges: a box near another box\'s right edge snaps to it and a guide is drawn', () => {
  const other = { x: 100, y: 50, w: 40, h: 40 };
  const r = snapMove({ x: 141.5, y: 120, w: 30, h: 30 }, { others: [other], grid: { snap: true, pitch: 10 }, threshold: 2 });
  near(r.x, 140);                                  // left edge onto other's right edge (object beats grid)
  near(r.y, 120);                                  // nothing to align to on y: grid
  const g = r.guides.find((q) => q.axis === 'x');
  near(g.at, 140);
  assert.ok(g.from <= 50 && g.to >= 150, 'the guide spans both boxes');
});

test('centers: a box snaps its center onto another box\'s center', () => {
  const other = { x: 100, y: 50, w: 40, h: 40 };   // center x 120
  const r = snapMove({ x: 106.8, y: 150, w: 25, h: 25 }, { others: [other], grid: { snap: false }, threshold: 1.5 });
  near(r.x + 12.5, 120);
  assert.ok(r.guides.some((g) => g.axis === 'x' && Math.abs(g.at - 120) < 1e-6));
});

test('panel: the panel\'s center and edges are snap targets too', () => {
  const r = snapMove({ x: 124.4, y: 3, w: 50, h: 20 }, { panel, grid: { snap: false }, threshold: 1 });
  near(r.x + 25, 150);
  const r2 = snapMove({ x: 0.8, y: 50, w: 20, h: 20 }, { panel, grid: { snap: false }, threshold: 1 });
  near(r2.x, 0);
});

test('nothing within the threshold: falls back to the grid', () => {
  const other = { x: 100, y: 50, w: 40, h: 40 };
  const r = snapMove({ x: 150, y: 50.2, w: 30, h: 30 }, { others: [other], grid: { snap: true, pitch: 10 }, threshold: 2 });
  near(r.x, 150);  // grid (150 already on grid; nearest edge 140 is 10 away)
  near(r.y, 50);   // top edges align (object)
});

test('equal spacing: continuing a row keeps the same gap, with hint segments', () => {
  const a = { x: 0, y: 0, w: 20, h: 20 }, b = { x: 30, y: 0, w: 20, h: 20 };   // gap 10
  const s = spacingAxis({ x: 61.2, y: 0, w: 20, h: 20 }, [a, b], 'x', 2);
  near(s.delta, -1.2);
  assert.deepEqual(s.gaps, [[20, 30], [50, 60]]);
  const r = snapMove({ x: 61.2, y: 5, w: 20, h: 20 }, { others: [a, b], grid: { snap: false }, threshold: 2 });
  near(r.x, 60);
  assert.equal(r.spacing[0].axis, 'x');
});

test('equal spacing: halfway between two neighbors', () => {
  const a = { x: 0, y: 0, w: 20, h: 20 }, c = { x: 80, y: 0, w: 20, h: 20 };   // free space 20..80, box 20 wide
  const s = spacingAxis({ x: 39, y: 0, w: 20, h: 20 }, [a, c], 'x', 2);
  near(39 + s.delta, 40);
  assert.deepEqual(s.gaps, [[20, 40], [60, 80]]);
});

test('equal spacing only counts neighbors in the same row', () => {
  const a = { x: 0, y: 100, w: 20, h: 20 }, b = { x: 30, y: 100, w: 20, h: 20 };
  assert.equal(spacingAxis({ x: 61, y: 0, w: 20, h: 20 }, [a, b], 'x', 2), null);
});

test('vertical equal spacing works the same way', () => {
  const a = { x: 0, y: 0, w: 20, h: 20 }, b = { x: 0, y: 25, w: 20, h: 20 };     // gap 5
  const s = spacingAxis({ x: 0, y: 49, w: 20, h: 20 }, [a, b], 'y', 2);
  near(49 + s.delta, 50);
});

test('snapValue: object target first, else grid, else unchanged', () => {
  assert.deepEqual(snapValue(41, { targets: [40], grid: { snap: true, pitch: 6 }, threshold: 2 }), { value: 40, snapped: 'object' });
  assert.deepEqual(snapValue(44, { targets: [40], grid: { snap: true, pitch: 6 }, threshold: 2 }), { value: 42, snapped: 'grid' });
  assert.deepEqual(snapValue(44, { targets: [], grid: { snap: false }, threshold: 2 }), { value: 44, snapped: null });
});

test('guidesFor merges lines at the same place', () => {
  const g = guidesFor({ x: 0, y: 0, w: 10, h: 10 }, [{ x: 0, y: 20, w: 10, h: 10 }, { x: 0, y: 40, w: 10, h: 10 }]);
  const left = g.filter((q) => q.axis === 'x' && q.at === 0);
  assert.equal(left.length, 1);
  assert.equal(left[0].to, 50);
});
