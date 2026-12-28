import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../vendor/anywhere-store/anywhere-store.js';
import { openPanelStore, LOCAL_KEY } from '../app/storage.js';
import { vehicleLayout } from '../app/vehicles.js';
import { normalizeLayout } from '../app/model.js';

class FakeLocalStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

test('memory backend: save, list, load, overwrite, remove', async () => {
  const store = await openPanelStore({ open, backend: 'memory', localStorage: null });
  assert.equal(store.backend, 'memory');
  const a = vehicleLayout('balloon');
  const id = await store.save(a);
  const b = vehicleLayout('car');
  const id2 = await store.save(b);
  let list = await store.list();
  assert.deepEqual(list.map((x) => x.name).sort(), ['Car', 'Hot-air balloon']);
  assert.equal(list.find((x) => x.id === id).items, a.items.length);
  const back = await store.load(id);
  assert.deepEqual(back, a);                                   // exact round trip
  assert.deepEqual(normalizeLayout(back), a);                  // and still a valid layout
  a.name = 'Balloon, renamed';
  assert.equal(await store.save(a, id), id);                   // overwrite keeps the id
  assert.equal((await store.load(id)).name, 'Balloon, renamed');
  assert.equal((await store.list()).length, 2);
  await store.remove(id2);
  list = await store.list();
  assert.deepEqual(list.map((x) => x.id), [id]);
  assert.equal(await store.load(id2), null);
  store.close();
});

test('no IndexedDB: falls back to localStorage and survives a reopen (a page reload)', async () => {
  const lsFake = new FakeLocalStorage();
  const s1 = await openPanelStore({ open, backend: 'indexeddb', localStorage: lsFake });
  assert.equal(s1.backend, 'localstorage');                    // Node has no indexedDB
  const id = await s1.save(vehicleLayout('quadcopter'));
  assert.ok(lsFake.getItem(LOCAL_KEY).includes('Quadcopter drone'));
  s1.close();
  const s2 = await openPanelStore({ open, backend: 'indexeddb', localStorage: lsFake });
  assert.equal((await s2.load(id)).name, 'Quadcopter drone');
  await s2.remove(id);
  s2.close();
  const s3 = await openPanelStore({ open, backend: 'indexeddb', localStorage: lsFake });
  assert.deepEqual(await s3.list(), []);
  s3.close();
});

test('export all and import into a fresh store', async () => {
  const s1 = await openPanelStore({ open, backend: 'memory', localStorage: null });
  const id = await s1.save(vehicleLayout('steamboat'));
  const text = await s1.exportAll();
  assert.equal(JSON.parse(text).appId, 'avioweave-cockpit-designer');
  const s2 = await openPanelStore({ open, backend: 'memory', localStorage: null });
  assert.ok(await s2.importAll(text) >= 1);
  assert.equal((await s2.load(id)).name, 'Steamboat');
  assert.equal(await s2.importAll(text), 0);                   // importing twice adds nothing
  s1.close(); s2.close();
});

test('list is newest first', async () => {
  const s = await openPanelStore({ open, backend: 'memory', localStorage: null });
  const first = await s.save(vehicleLayout('car'));
  await new Promise((r) => setTimeout(r, 5));
  const second = await s.save(vehicleLayout('blimp'));
  assert.deepEqual((await s.list()).map((x) => x.id), [second, first]);
  s.close();
});
