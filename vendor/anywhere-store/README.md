# anywhere-store

Keep a small web tool working when its server is unavailable. On a MacBook, save records in the browser and back them up to a folder. On a public computer, open the portable app from a USB stick and save to the stick. When a PHP server is available, the same collection API can use SQLite or sync local changes to it.

The browser library has no runtime dependencies, CDN requests, or framework requirements. The repository includes the ESM and classic bundles, a dependency-free Node CLI, a PHP 8.5 library, and a notes/tasks example. MIT licensed.

![The notes example with a writable folder selected](docs/screenshots/chromium-folder.png)

## Choose a storage location

| Environment | Read and write | Folder access | Transfer |
| --- | --- | --- | --- |
| Desktop Chromium with a directory picker | IndexedDB, memory, user-selected folder | Read and write with permission | JSON, ZIP, folder sync, configured server |
| Firefox | IndexedDB, memory | Load a read-only directory snapshot | JSON, ZIP, configured server |
| Safari | IndexedDB, memory | Load a read-only directory snapshot where directory input is available | JSON, ZIP, configured server |
| USB app opened with a file URL | Memory by default, writable folder when offered | Pick the drive explicitly | JSON, ZIP, read-only folder load |
| PHP 8.5 with PDO SQLite | SQLite in WAL mode | PHP import/export or CLI sync | HTTP changes, push, JSON archives |

Folder selection needs browser support, a secure context, and a user gesture. Browser storage belongs to the browser profile and origin. File URL behavior varies by browser and file location. The picker checks the running environment. The verification report identifies the desktop browser engines actually exercised. [Directory picker documentation](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker) · [Chrome file access guide](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access) · [Verification report](REPORT.md)

## Static site

Use Node 22 or later to build the example.

```sh
npm ci
npm run build:pages
```

Publish the contents of `build/pages/` at any subpath. Open the site and save an entry in **This browser**. Choose **Export ZIP** or **Export JSON** to keep an independent backup. The Pages workflow builds and publishes this directory when enabled for GitHub Actions in the repository's Pages settings.

An app with an existing web root can vendor `dist/` directly.

```js
import {open, sync} from './vendor/anywhere-store/dist/anywhere-store.js'

const config = {appId:'field-notes', collections:{notes:'md'}}
const browser = await open({...config, backend:'indexeddb'})
const notes = browser.collection('notes')
const entry = await notes.put({type:'Note', data:{text:'Check the trail map'}})
await notes.put({...entry, data:{text:'Check the revised trail map'}})
const {items, cursor} = await notes.list({limit:25})
```

The `rev` on an edited record identifies the version the user saw. An edit made from an older version can therefore surface as a conflict.

## Static site plus folder or USB

```sh
npm run build:portable
```

Copy the contents of `build/portable/` to the drive. Open `app/index.html`, select **Writable folder**, click **Open storage**, and choose `data/`. Use **Sync with folder** to copy entries already saved in the current store. Switching storage opens another collection view. Sync or export temporary entries before leaving a memory session.

The portable HTML uses a classic script. Applications can load `dist/anywhere-store.iife.js` with a regular script tag and call `AnywhereStore.open(config)` directly. For a hosted app, append `?shared` to the example URL to enter shared-computer mode before browser storage opens.

```js
// Inside a click handler.
const handle = await showDirectoryPicker({mode:'readwrite'})
const folder = await AnywhereStore.open({...config, backend:'folder', handle})
const diff = await AnywhereStore.sync(browser, folder, {dryRun:true})
// Display diff.changes for review. After the user accepts:
await AnywhereStore.sync(browser, folder)
```

On a personal computer, the library saves the selected handle in the app's IndexedDB. After reloading, use **Reconnect saved folder**. If the browser revoked access or the USB drive moved, select the folder again. Shared-computer mode skips handle storage. Firefox and Safari users can select **Read-only folder**, export the snapshot, then import it into an editable store.

## PHP and SQLite

Use the example HTML and JavaScript with `examples/notes/api.php` on an existing PHP 8.5 host. Keep the included `php/` library and the writable SQLite database outside the public document root in a deployment. Configure the wrapper's require path to match the deployed layout. Set `ANYWHERE_DATABASE` to the database file. Its parent directory must already exist and allow SQLite's WAL and SHM files.

Configure authenticated `REMOTE_USER` in the web server for interactive users, or set `ANYWHERE_TOKEN` for a CLI using a bearer token. The example denies unauthenticated requests. The host can substitute its own authorization callback for a trusted identity proxy, password session, or scoped agent token. Serve the authenticated app over HTTPS and forward PHP path info for routes such as `api.php/info`. Select **Server** for direct storage, or **Sync with server** for a local copy.

```js
const server = await open({...config, backend:'server', url:'./api.php'})
await sync(browser, server)
```

## CLI

```sh
bin/anywhere init --app field-notes --folder ./data --collection notes --format md
bin/anywhere put --app field-notes --folder ./data --data '{"text":"Check the trail map"}'
bin/anywhere list --app field-notes --folder ./data
bin/anywhere sync --app field-notes --folder ./data --url "$STORE_URL" --token-env STORE_TOKEN --dry-run
```

Remove `--dry-run` to apply the exchange. Set `STORE_URL` to the host app's API base. For encrypted folders, supply `--passphrase-env STORE_PASSPHRASE` at initialization and on subsequent commands. The option takes an environment variable name. Run `bin/anywhere --help` for the other commands.

## Sync, history, and conflicts

Every change has an immutable revision and a per-record vector clock. A later edit of the same branch supersedes its ancestor. Concurrent branches remain in the journal, including competing edits and deletions. The visible record comes from the newest concurrent head by UTC timestamp, with revision ID as a deterministic tie breaker. Deletion writes a tombstone.

`store.conflicts()` returns the current heads and every version involved in concurrency, including resolved conflicts. To accept or merge competing heads, review them, then write a new record with the same ID and the chosen data. Omit the base revision to acknowledge all heads currently present. To edit just the snapshot the user originally opened, pass that snapshot's `rev`. The example displays both the competing versions and the resolution controls.

Sync exchanges immutable revisions and checks both directions. Completed revisions survive a disconnect. Run the same sync again to transfer the remainder. A read-only endpoint can contribute changes. The result lists revisions it could not receive in `skipped`. Offline copies must share an app ID. Large archives and long histories require memory proportional to the journal. This release targets small tools.

## Security and recovery

- Static mode has no authentication. Records stay in the browser or chosen folder. Nothing is uploaded by the static build. Configuring a server enables network access, and server writes or an explicit sync send records to it.
- Use a dedicated data directory. The library writes records, revisions, attachments, and a manifest there. Removing a note leaves a tombstone so disconnected replicas can learn of the deletion.
- Pass `passphrase` when creating an encrypted IndexedDB store or folder. Configure `ANYWHERE_DB_PASSPHRASE` for database encryption in the PHP example. Encryption uses PBKDF2-SHA-256 with 600,000 iterations and AES-256-GCM. A lost passphrase means lost data. To change a passphrase, transfer the records to a freshly initialized store and verify the copy.
- **JSON and ZIP exports contain plaintext**, including attachments and historical edits. Protect exports separately. Sync exposes plaintext to the selected peer. Store encryption protects data at rest.
- Shared-computer mode permits memory and folder backends. **Forget this computer** removes the app's IndexedDB, saved handle, and app-prefixed localStorage and Cache Storage entries. Close other app tabs if deletion is blocked. Files on the USB drive and downloaded backups remain under your control. A public computer can still observe data while an app is open.
- Back up the entire folder, including underscore-prefixed directories. A SQLite backup should use SQLite's backup facilities or a consistent offline copy. The JSON export is a portable logical backup.

## Reference

- [Folder format, encryption, and recovery](docs/FOLDER-FORMAT.md)
- [HTTP sync protocol and PHP integration](docs/PROTOCOL.md)
- [API summary, verification, and vendoring](REPORT.md)
- [Runnable notes example](examples/notes/index.html)
