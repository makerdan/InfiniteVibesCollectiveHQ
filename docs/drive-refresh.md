# Drive Refresh

Scope: Refresh now performs the existing read-only WAV-folder indexing operation
before reloading the displayed records. This is a material change to existing
refresh behavior, authorized by the user's request. No import is triggered.
The server's existing approved-folder validation remains authoritative.

## Regression Guard
**Covers:** Refresh must scan before reloading, resolve only a unique approved
folder when none is selected, and surface scan or reload failures. Complete scans
must reflect renames and removals without deleting songs or other sources;
failed scans must preserve the last index.
**Test location:** `artifacts/infinite-vibes-hq/tests/refresh-drive.test.mjs`
and `artifacts/api-server/src/lib/driveIndexSync.test.ts`.
**What it checks:** Calls occur in find → index → reload order, selected sources
are retained, zero/multiple matches never index, and failures propagate.
Real isolated PostgreSQL assertions verify renamed rows retain IDs/song links,
missing rows disappear, songs and other sources survive, malformed/failed scans
preserve records, transaction failure rolls back all changes, same-source scans
serialize before collection, and a valid empty snapshot clears only its source.

## Delivery

The page calls the tested `refreshDrive` orchestration helper with the generated
folder-search query options and existing index mutation. Folder discovery always
uses the approved WAV folder name, never arbitrary search text.
Reload invalidates file/group/dashboard/song-list/song-detail queries.
The button remains disabled and shows progress throughout the operation.

The button is labeled **Refresh from Drive**. Synchronization removes app-side
metadata and file-to-song links for originals no longer in the selected source.
Song titles, lyrics, creative assets, releases and Drive originals are unchanged.
Renaming a Drive file does not rename its associated song record.
**Refresh from Drive** is the single indexing action; the redundant
**Index this folder** button and its confirmation dialog were removed.

The backend collects a validated complete listing under a per-folder transaction
lock, upserts by stable Drive ID, prunes only that root's absent IDs, and records
the run in the same transaction. Missing file arrays, invalid metadata, partial
search results and repeated pagination tokens abort instead of pruning.

Validation: six frontend orchestration tests passed with
`node --experimental-strip-types --test artifacts/infinite-vibes-hq/tests/refresh-drive.test.mjs`.
Six backend tests (parent plus five cases) passed using an isolated disposable
PostgreSQL cluster and `tsx --test src/lib/driveIndexSync.test.ts`, with
`DRIVE_SYNC_TEST_SOCKET` restricted to `/tmp/ivc-drive-sync-*`.
The complete workspace typecheck and `git diff --check` passed.
The backend used real SQL with synthetic Drive snapshots; no live artist Drive
files were changed for testing. Signed-in UI was not visually verified.
Separate verification was not selected.
