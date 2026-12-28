import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../app/version.js';
import { normalizeLayout } from '../app/model.js';
import { buildProfiles } from '../app/profiles.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

test('version: package.json, app/version.js and the changelog agree', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, VERSION);
  assert.match(read('CHANGELOG.md'), new RegExp(`## ${VERSION.replace(/\./g, '\\.')}`));
  assert.equal(pkg.license, 'MIT');
});

test('vendored cockpit library: complete copy with its version and commit', () => {
  const v = read('vendor/avioweave-cockpit/VERSION.md');
  const pkg = JSON.parse(read('vendor/avioweave-cockpit/package.json'));
  assert.match(v, new RegExp(`Version: ${pkg.version.replace(/\./g, '\\.')}`));
  assert.match(v, /Commit: [0-9a-f]{40}/);
  // 0.1.0 kept VERSION in index.js; 0.2.0 moved it to core.js (index.js re-exports it)
  const where = existsSync(join(root, 'vendor/avioweave-cockpit/src/core.js')) ? 'core.js' : 'index.js';
  assert.match(read(`vendor/avioweave-cockpit/src/${where}`), new RegExp(`VERSION = '${pkg.version.replace(/\./g, '\\.')}'`));
  assert.equal(pkg.version, '0.2.0', 'the designer is built against cockpit 0.2.0');
  for (const f of ['src/draw/dial.js', 'src/gauges/index.js', 'LICENSE']) assert.ok(existsSync(join(root, 'vendor/avioweave-cockpit', f)), f);
});

test('vendored Anywhere Store: browser ESM build with its version and commit', () => {
  const v = read('vendor/anywhere-store/VERSION.md');
  assert.match(v, /Version: \d+\.\d+\.\d+/);
  assert.match(v, /Commit: [0-9a-f]{40}/);
  assert.match(read('vendor/anywhere-store/anywhere-store.js'), /export \{[^}]*\bopen\b/);
  assert.ok(existsSync(join(root, 'vendor/anywhere-store/LICENSE')));
});

test('the measured-profile slot is valid JSON, empty until real measurements arrive', () => {
  const slot = JSON.parse(read('profiles/my-panels.json'));
  assert.ok(Array.isArray(slot.profiles));
  const { problems } = buildProfiles(slot.profiles);
  assert.deepEqual(problems, []);
  assert.ok(slot.example && slot.example.id, 'an example entry shows the fields');
});

test('example layouts load', () => {
  for (const f of readdirSync(join(root, 'examples')).filter((x) => x.endsWith('.json'))) {
    assert.doesNotThrow(() => normalizeLayout(read(`examples/${f}`)), f);
  }
});

// Lewis's rule: no alert(), confirm() or prompt() anywhere; confirm inline instead.
test('no native browser dialogs in client code', () => {
  for (const f of readdirSync(join(root, 'app')).filter((x) => x.endsWith('.js'))) {
    const src = read(`app/${f}`);
    assert.ok(!/\b(alert|confirm|prompt)\s*\(/.test(src), `${f} uses a native dialog`);
  }
});

// The repository is public: no local paths, private hosts or addresses in committed text.
test('privacy: no local paths, private hosts or loopback ports in the repository', () => {
  // built from pieces so this file does not match itself
  const bad = new RegExp(['/ho' + 'me/[a-z]', 'tail' + '4cc93a', 'kay' + 'lee', '127\\.0\\.0\\.1:\\d{4}', 'game' + 'maker', '\\.for-' + 'lewis'].join('|'), 'i');
  const walk = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
    const rel = dir ? `${dir}/${name}` : name;
    if (['node_modules', '.git', 'vendor'].includes(name)) return [];
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });
  for (const f of walk('').filter((x) => /\.(js|mjs|json|md|html|css|txt)$/.test(x))) {
    const hit = read(f).match(bad);
    assert.equal(hit, null, `${f}: ${hit && hit[0]}`);
  }
});
