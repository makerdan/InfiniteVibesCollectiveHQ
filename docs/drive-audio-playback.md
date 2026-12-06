# Drive review links and playback

Review-file arrows open the indexed file's immediate parent, not the file viewer
or the scan root. Unknown parents have no guessed link; refresh the index first.
One shared, admin-only HTML audio player streams originals through a protected
endpoint. It does not persist audio, modify originals or expose connector tokens.

## Regression Guard
**Covers:** Wrong nested-folder links; exposing private or non-indexed files;
incorrect seeking/range responses; leaked or overlapping players/streams.
**Test location:** `artifacts/api-server/src/lib/driveAudio.test.mjs`,
`artifacts/api-server/src/routes/driveAudio.test.mjs`, and
`artifacts/infinite-vibes-hq/tests/drive-audio-controller.test.mjs`.
**What it checks:** Immediate-parent mapping without root fallback; authorization
before any file access; indexed audio/source validation; correct byte ranges,
errors and cancellation; one media element, switching and unmount cleanup.

## Validation
The API audio route has its own existing `requireAdmin` gate and is mounted
before the shared admin-gated routers, avoiding duplicate identity checks.
Every request, including range/HEAD requests, must pass verified-email admin
authorization. The server checks the indexed record and revalidates current
Drive ancestry against the approved WAV source before serving bytes.

The route streams with backpressure and never writes audio to disk, the
database, or object storage. Responses are private/no-store, and upstream
streams are aborted when the client closes, changes tracks or leaves the page.
Bounded, suffix, and open-ended ranges are normalized and checked against the
live original's size. Invalid or multipart ranges get 416 rather than a
misleading audio response. A 15-minute request deadline also bounds idle streams.

The UI uses one media element shared by all review groups. Native controls
provide seeking, volume and pause. Row buttons play/pause the selected track;
changing tracks releases the old source. Errors remain visible with a retry
action. Closing the player, navigating away, or removing the selected file from
the review results releases the source and listeners. A normal group collapse
keeps the shared player visible and playing.

### Observed checks
- `pnpm --filter @workspace/api-server run test:drive-audio`: 13 tests passed
  (including the parent test). Uses the real admin middleware with synthetic
  test identities and mocked identity lookup/Drive bytes; no test auth bypass
  is added to the application.
- `pnpm --filter @workspace/infinite-vibes-hq run test:drive-audio`: four
  media-controller tests passed.
- `pnpm run typecheck` and `git diff --check` passed.
- A read-only probe against one indexed original revalidated its live source
  and requested only bytes 0–15 through the connected Drive service. It returned
  206, the exact Content-Range matching live metadata, and 16 bytes. No original
  or catalog record was changed and no audio copy was saved.

The controller tests cover switching, pause/resume, errors/retry, stale play
rejections, and close/unmount cleanup. HTTP tests cover authorization before
metadata/media access, exact full/ranged bytes, HEAD, missing/non-audio/moved
files, Drive denial/rate limits/timeouts, inconsistent ranges and cancellation.
Metadata tests cover immediate-parent mapping and live source membership.

The signed-in UI and audible playback were not browser-tested; the screenshot
browser is signed out. Separate independent verification was not selected.
