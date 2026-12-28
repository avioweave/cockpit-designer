import test from 'node:test';
import assert from 'node:assert/strict';
import { History } from '../app/history.js';
import {
  createLayout, makeItem, rotateItem, bbox, hitTest, itemsInRect, normalizeLayout, LayoutError, moveItem, setBox,
  findFreeSpot, alignItems, distributeItems, newId,
} from '../app/model.js';

test('undo and redo walk back and forth through snapshots', () => {
  const h = new History();
  let L = { n: 1 };
  h.record(L); L = { n: 2 };
  h.record(L); L = { n: 3 };
  assert.ok(h.canUndo); assert.ok(!h.canRedo);
  L = h.undo(L); assert.equal(L.n, 2);
  L = h.undo(L); assert.equal(L.n, 1);
  assert.equal(h.undo(L), null);
  L = h.redo(L); assert.equal(L.n, 2);
  L = h.redo(L); assert.equal(L.n, 3);
  assert.equal(h.redo(L), null);
});

test('a new change after undo clears redo', () => {
  const h = new History();
  let L = { n: 1 };
  h.record(L); L = { n: 2 };
  L = h.undo(L);
  h.record(L); L = { n: 9 };
  assert.ok(!h.canRedo);
  assert.equal(h.undo(L).n, 1);
});

test('identical snapshots are recorded once; a no-op gesture can be dropped', () => {
  const h = new History();
  const L = { n: 1 };
  h.record(L); h.record(L);
  assert.equal(h.past.length, 1);
  h.discardIfUnchanged(L);
  assert.equal(h.past.length, 0);
});

test('history keeps at most `limit` steps', () => {
  const h = new History(3);
  for (let i = 0; i < 10; i++) h.record({ i });
  assert.equal(h.past.length, 3);
  assert.equal(JSON.parse(h.past[0]).i, 7);
});

test('undo restores a deep copy, not a shared object', () => {
  const h = new History();
  const L = createLayout();
  L.items.push(makeItem(L, 'gauge', { x: 10, y: 10 }));
  h.record(L);
  L.items[0].x = 99;
  const back = h.undo(L);
  assert.equal(back.items[0].x, 10);
  back.items[0].x = 5;
  assert.equal(h.redo(back).items[0].x, 99);
});

test('ids count up per kind', () => {
  const L = createLayout();
  L.items.push(makeItem(L, 'gauge'), makeItem(L, 'text'));
  assert.equal(newId(L, 'gauge'), 'g2');
  assert.equal(newId(L, 'text'), 't2');
  assert.equal(newId(L, 'line'), 'l1');
});

test('rotating a box turns it about its center and swaps width and height', () => {
  const L = createLayout();
  const it = makeItem(L, 'rect', { x: 10, y: 20, w: 40, h: 10 });
  rotateItem(it);
  assert.deepEqual([it.x, it.y, it.w, it.h, it.rot], [25, 5, 10, 40, 90]);
  rotateItem(it, 3);
  assert.deepEqual([it.x, it.y, it.w, it.h, it.rot], [10, 20, 40, 10, 0]);
});

test('rotating a line turns its ends about the middle', () => {
  const L = createLayout();
  const it = makeItem(L, 'line', { x1: 0, y1: 0, x2: 20, y2: 0 });
  rotateItem(it);
  assert.deepEqual([it.x1, it.y1, it.x2, it.y2], [10, -10, 10, 10]);
  assert.deepEqual(bbox(it), { x: 10, y: -10, w: 0, h: 20 });
});

test('hit test finds the topmost item; lines are easy to click', () => {
  const L = createLayout();
  L.items.push(makeItem(L, 'gauge', { x: 0, y: 0, w: 50, h: 50 }), makeItem(L, 'rect', { x: 20, y: 20, w: 10, h: 10 }));
  L.items.push(makeItem(L, 'line', { x1: 100, y1: 100, x2: 150, y2: 100, width: 0.3 }));
  assert.equal(hitTest(L, 25, 25).kind, 'rect');
  assert.equal(hitTest(L, 5, 5).kind, 'gauge');
  assert.equal(hitTest(L, 125, 101.5, 2).kind, 'line');
  assert.equal(hitTest(L, 80, 80), null);
});

test('marquee selects only items fully inside, in any drag direction', () => {
  const L = createLayout();
  L.items.push(makeItem(L, 'gauge', { x: 10, y: 10, w: 20, h: 20 }), makeItem(L, 'gauge', { x: 50, y: 10, w: 20, h: 20 }));
  assert.deepEqual(itemsInRect(L, { x: 40, y: 40, w: -35, h: -35 }).map((i) => i.id), ['g1']);
});

test('setBox scales a line into a new box keeping its direction', () => {
  const L = createLayout();
  const it = makeItem(L, 'line', { x1: 0, y1: 10, x2: 10, y2: 0 });
  setBox(it, { x: 100, y: 100, w: 20, h: 40 });
  assert.deepEqual([it.x1, it.y1, it.x2, it.y2], [100, 140, 120, 100]);
  moveItem(it, -100, -100);
  assert.deepEqual([it.x1, it.y1], [0, 40]);
});

test('normalizeLayout fills defaults, keeps ids unique and explains mistakes plainly', () => {
  const L = normalizeLayout({ name: '  My panel ', panel: { width: 200, height: 100 }, items: [{ kind: 'gauge', type: 'clock', x: 1, y: 2, w: 30, h: 30, id: 'a' }, { kind: 'text', x: 0, y: 0, w: 10, h: 5, id: 'a' }] });
  assert.equal(L.name, 'My panel');
  assert.equal(L.units, 'in');
  assert.equal(L.items[0].profile, null);
  assert.notEqual(L.items[1].id, 'a');
  assert.equal(L.items[1].align, 'center');
  assert.throws(() => normalizeLayout('{nope'), (e) => e instanceof LayoutError && /not valid JSON/.test(e.message));
  assert.throws(() => normalizeLayout({ panel: { width: 2, height: 100 } }), /Panel width/);
  assert.throws(() => normalizeLayout({ items: [{ kind: 'blob' }] }), /kind must be/);
  assert.throws(() => normalizeLayout({ items: [{ kind: 'gauge', type: 'warp-drive', x: 0, y: 0, w: 5, h: 5 }] }, { knownTypes: ['clock'] }), /no gauge called "warp-drive"/);
  assert.throws(() => normalizeLayout({ format: 'something-else' }), /not a cockpit layout/);
  assert.throws(() => normalizeLayout({ items: [{ kind: 'rect', x: 0, y: 'a', w: 5, h: 5 }] }), /y must be a number/);
});

test('findFreeSpot skips occupied space', () => {
  const L = createLayout({ panel: { width: 200, height: 100 } });
  L.items.push(makeItem(L, 'gauge', { x: 0, y: 0, w: 60, h: 100 }));
  const p = findFreeSpot(L, 30, 30, 5, 5);
  assert.ok(p.x >= 60, JSON.stringify(p));
});

test('align and distribute', () => {
  const L = createLayout();
  const a = makeItem(L, 'gauge', { x: 0, y: 0, w: 10, h: 10 });
  const b = makeItem(L, 'gauge', { x: 15, y: 7, w: 10, h: 10 });
  const c = makeItem(L, 'gauge', { x: 60, y: 3, w: 20, h: 20 });
  alignItems([a, b, c], 'top');
  assert.deepEqual([a.y, b.y, c.y], [0, 0, 0]);
  distributeItems([a, b, c], 'x');
  assert.equal(b.x, 30);   // span 0..80, sizes 10 + 10 + 20, two gaps of 20
});
