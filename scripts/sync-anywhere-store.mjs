// sync-anywhere-store.mjs - copy the browser ESM build of Anywhere Store (Lewis Moten's storage library: IndexedDB,
// memory, folder, JSON/ZIP export) into vendor/anywhere-store/.
//
//   npm run sync-anywhere-store -- --from ../anywhere-store [--ref v0.1.0]
//
// Uses `git archive` of the tag, so uncommitted work in that clone is never copied. Do not edit the copy by hand.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const to = join(root, 'vendor', 'anywhere-store');
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const from = arg('--from');
if (!from) { console.error('Usage: npm run sync-anywhere-store -- --from <anywhere-store clone> [--ref vX.Y.Z]'); process.exit(1); }
const dir = resolve(from);
const ref = arg('--ref') || git(['-C', dir, 'describe', '--tags', '--abbrev=0']);
const commit = git(['-C', dir, 'rev-parse', `${ref}^{commit}`]);
const work = mkdtempSync(join(tmpdir(), 'store-sync-'));
try {
  execFileSync('sh', ['-c', `git -C "${dir}" archive "${commit}" dist/anywhere-store.js LICENSE README.md package.json | tar -x -C "${work}"`]);
  if (!existsSync(join(work, 'dist', 'anywhere-store.js'))) throw new Error(`no dist/anywhere-store.js at ${ref}`);
  const pkg = JSON.parse(readFileSync(join(work, 'package.json'), 'utf8'));
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(join(work, 'dist', 'anywhere-store.js'), join(to, 'anywhere-store.js'));
  cpSync(join(work, 'LICENSE'), join(to, 'LICENSE'));
  cpSync(join(work, 'README.md'), join(to, 'README.md'));
  writeFileSync(join(to, 'VERSION.md'), [
    '# Vendored Anywhere Store', '',
    'Browser ESM build copied by `npm run sync-anywhere-store`. Do not edit it here.', '',
    `- Package: ${pkg.name}`, `- Version: ${pkg.version}`, `- Ref: ${ref}`, `- Commit: ${commit}`,
    `- License: ${pkg.license}`, `- Author: ${pkg.author}`, '',
  ].join('\n'));
  console.log(`Copied ${pkg.name} ${pkg.version} (${ref}, ${commit.slice(0, 7)}) into vendor/anywhere-store/`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
