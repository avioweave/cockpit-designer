// storage.js - saved panels, kept with Anywhere Store (Lewis Moten's storage library).
//
// In a browser the panels live in IndexedDB. If IndexedDB is missing or refuses (some private windows, file://
// pages in some browsers), the panels live in Anywhere Store's memory backend and every change is copied into
// localStorage, so they still survive a reload. Either way the page sees the same small API:
//
//   const store = await openPanelStore({ open });          // `open` = Anywhere Store's open()
//   const id = await store.save(layout)                     // new panel -> its id
//   await store.save(layout, id)                            // overwrite that panel
//   await store.list()        -> [{ id, name, updatedAt, items }] newest first
//   await store.load(id)      -> layout (or null)
//   await store.remove(id)
//   await store.exportAll()   -> JSON text of every saved panel (an Anywhere Store archive)
//   await store.importAll(text) -> how many new revisions it added
//   store.backend             -> 'indexeddb' | 'localstorage' | 'memory'

export const APP_ID = 'avioweave-cockpit-designer';
export const COLLECTION = 'panels';
export const LOCAL_KEY = `${APP_ID}:panels-archive`;

export async function openPanelStore({ open, backend = 'indexeddb', localStorage = globalThis.localStorage } = {}) {
  let store, kind = backend;
  if (backend === 'indexeddb') {
    try {
      if (!globalThis.indexedDB) throw new Error('no IndexedDB');
      store = await open({ appId: APP_ID, backend: 'indexeddb', collections: { [COLLECTION]: 'json' } });
    } catch {
      store = null;
    }
  }
  if (!store) {
    store = await open({ appId: APP_ID, backend: 'memory', collections: { [COLLECTION]: 'json' } });
    kind = localStorage ? 'localstorage' : 'memory';
    if (localStorage) {
      const saved = localStorage.getItem(LOCAL_KEY);
      if (saved) { try { await store.import(saved); } catch { /* a damaged copy: start empty, keep the old text */ } }
    }
  }
  const panels = store.collection(COLLECTION);

  // memory backend: mirror the whole archive into localStorage after every change
  const mirror = async () => {
    if (kind !== 'localstorage') return;
    const blob = await store.export({ format: 'json' });
    localStorage.setItem(LOCAL_KEY, await blob.text());
  };

  return {
    backend: kind,
    async list() {
      const out = [];
      let cursor = null;
      do {
        const page = await panels.list({ limit: 100, cursor, sort: (a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0) });
        out.push(...page.items);
        cursor = page.cursor;
      } while (cursor);
      return out.map((r) => ({ id: r.id, name: r.data?.name || 'Untitled panel', updatedAt: r.updatedAt, items: r.data?.items?.length || 0 }));
    },
    async load(id) {
      const r = await panels.get(id);
      return r ? r.data : null;
    },
    async save(layout, id) {
      const existing = id ? await panels.get(id) : null;
      const r = await panels.put(existing ? { id, rev: existing.rev, type: 'panel', data: layout } : { type: 'panel', data: layout });
      await mirror();
      return r.id;
    },
    async remove(id) {
      const existing = await panels.get(id);
      if (existing) await panels.delete(id, existing.rev);
      await mirror();
    },
    async exportAll() {
      return (await store.export({ format: 'json' })).text();
    },
    async importAll(text) {
      const added = await store.import(text);
      await mirror();
      return added;
    },
    close() { store.close(); },
  };
}
