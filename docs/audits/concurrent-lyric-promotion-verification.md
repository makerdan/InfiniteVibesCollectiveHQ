# Concurrent lyric promotion verification

**Finding:** F-001 confirmed. Concurrent PATCH requests that promote different
lyric versions for the same song can make one save fail with HTTP 500.

## Isolated setup

- Created a fresh PostgreSQL 16.10 data directory under `/tmp` and a dedicated
  `lyrics_probe` database; applied the project schema with Drizzle.
- The server accepted only a local Unix socket connection. No TCP listener was
  enabled, and the project's configured database environment variables were
  removed from both setup and API processes. No shared or production database
  was used.
- Seeded one fixture song with two lyric versions: version 1 current and version
  2 not current.
- Used PostgreSQL's default `READ COMMITTED` transaction isolation.
- Mounted the actual lyrics router in a temporary local HTTP harness. The outer
  Clerk/admin middleware was omitted so the probe exercised the PATCH handler
  directly.
- Added a temporary database trigger that paused the transaction while it
  cleared the existing current version. This made the overlap deterministic;
  the trigger and all fixture data lived only in the disposable test cluster.

## Request sequence and results

1. Sent `PATCH /songs/1/lyrics/2` with `{"isCurrent":true}`.
2. Waited until PostgreSQL showed that request executing the current-version
   clearing update, then sent the overlapping
   `PATCH /songs/1/lyrics/1` with `{"isCurrent":true}` before the first
   transaction committed.
3. The version 2 request returned **200** and a response with `isCurrent:true`.
4. The overlapping version 1 request returned **500**. PostgreSQL reported SQL
   state `23505`, duplicate key on `lyrics_one_current_version_idx`.
5. Queried the fixture song after both responses: transaction isolation
   `read committed`; current-version count **1**; current version **2**.

The partial unique index correctly prevented two current rows, but it did not
prevent the losing request from failing. The PATCH transaction currently
clears other current versions and promotes the requested version without taking
the song-row lock used by the lyric creation transaction.

## Recommendation

In a separate implementation change, serialize current-version PATCH
transactions by locking the parent song row before clearing and promoting
versions, consistent with the existing create path. Add a database-backed
regression test that overlaps promotions of two versions and verifies both
requests complete successfully and exactly one version remains current. Also
verify that concurrent creation and promotion share the same serialization
boundary.

No product code or persistent database schema was changed for this verification.
