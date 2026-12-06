# Drive Import All

Import All sits beside Expand all and snapshots only the currently visible,
unpassed review groups. A confirmation states the count, catalog effects, and
that Google Drive originals stay unchanged. No import occurs on page load,
button render, or confirmation cancellation.

Requests use the existing protected single-group import API, sequentially,
without automatic retries. Successful imports remain committed if a later
group fails, the user stops, or they navigate away. Stop and page unmount
prevent starting the next request; they do not abort an in-flight write.
Failed groups and unattempted groups remain available when the lists refresh.
The existing server import still handles title matching and stale groups.

While running, other page import, pass, refresh, and assignment controls are
disabled. A ref guards duplicate clicks. Completion refreshes review groups,
indexed files, song lists/details and dashboard counts. Refetch failures are
reported and block another batch until the user retries the list refresh.

## Regression Guard
**Covers:** Bulk import must not include passed groups, issue duplicate or
parallel writes, abandon later groups on one failure, or start more writes
after Stop. Counts must distinguish successful, failed, and unattempted groups.
**Test location:** `artifacts/infinite-vibes-hq/tests/drive-import-all.test.mjs`.
**What it checks:** Production batch execution consumes the visibility
selector's result; mocked writes assert single concurrency, deduplication,
accurate counters, continued processing on failure, and bounded Stop behavior.

The tests use controlled import callbacks, not real catalog mutations.
Live account UI and bulk creation of artist records are not exercised.

Validation: thirteen tests passed across batch import, Pass preferences and
review expansion; HQ typecheck and whitespace checks passed. The app restarted
successfully. A logged-out screenshot confirmed the public auth boundary loads,
not the protected controls. No artist records were imported during validation.
