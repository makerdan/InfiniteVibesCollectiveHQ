# Drive Refresh

Scope: Refresh now performs the existing read-only WAV-folder indexing operation
before reloading the displayed records. This is a material change to existing
refresh behavior, authorized by the user's request. No import is triggered.
The server's existing approved-folder validation remains authoritative.

## Regression Guard
**Covers:** Refresh must scan before reloading, resolve only a unique approved
folder when none is selected, and surface scan or reload failures.
**Test location:** `artifacts/infinite-vibes-hq/tests/refresh-drive.test.mjs`.
**What it checks:** Calls occur in find → index → reload order, selected sources
are retained, zero/multiple matches never index, and failures propagate.

## Delivery

The page calls the tested `refreshDrive` orchestration helper with the generated
folder-search query options and existing index mutation. Folder discovery always
uses the approved WAV folder name, never arbitrary search text.
Reload invalidates file/group/dashboard queries and reloads song choices.
The button remains disabled and shows progress throughout the operation.

Validation: six Node tests passed with
`node --experimental-strip-types --test artifacts/infinite-vibes-hq/tests/refresh-drive.test.mjs`.
HQ TypeScript checking and `git diff --check` passed.
These are mocked orchestration tests, not a live Drive scan or signed-in UI test.
Separate verification was not selected.
