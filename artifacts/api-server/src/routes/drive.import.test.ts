import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { eq, inArray } from "drizzle-orm";

type ImportResult = {
  status: number;
  body: {
    error?: string;
    song?: { id: number; title: string; assetCount: number };
    assets?: { id: string }[];
  };
};

const testDatabaseUrl = process.env.DRIVE_IMPORT_TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error(
    "DRIVE_IMPORT_TEST_DATABASE_URL must point to the isolated local regression-test database.",
  );
}

const parsedTestDatabaseUrl = new URL(testDatabaseUrl);
if (
  !["localhost", "127.0.0.1", "::1"].includes(parsedTestDatabaseUrl.hostname) ||
  parsedTestDatabaseUrl.pathname !== "/drive_import_concurrency_test"
) {
  throw new Error(
    "The Drive import regression test only runs against the local drive_import_concurrency_test database.",
  );
}

parsedTestDatabaseUrl.searchParams.set(
  "application_name",
  "drive-import-concurrency-test",
);
process.env.DATABASE_URL = parsedTestDatabaseUrl.toString();

const [{ default: express }, dbModule, { default: driveRouter }] =
  await Promise.all([
    import("express"),
    import("@workspace/db"),
    import("./drive"),
  ]);

const {
  db,
  driveAssetsTable,
  pool,
  songsTable,
} = dbModule;

test("concurrent Drive group imports create one linked song", async () => {
  const app = express();
  app.use(express.json());
  app.use(driveRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  const stamp = Date.now();
  const groupKey = `drive-import-concurrency-${stamp}`;
  const titleA = `Concurrent Drive import A ${stamp}`;
  const titleB = `Concurrent Drive import B ${stamp}`;
  const driveFileIds = [`test-drive-file-a-${stamp}`, `test-drive-file-b-${stamp}`];
  let releaseBlocker: (() => Promise<void>) | undefined;
  let requests: Promise<ImportResult[]> | undefined;

  try {
    await db.insert(driveAssetsTable).values(
      driveFileIds.map((driveFileId, index) => ({
        driveFileId,
        rootFolderId: `test-root-${stamp}`,
        parentFolderId: `test-folder-${stamp}`,
        folderPath: "Test",
        name: `test-track-${index + 1}.wav`,
        mimeType: "audio/wav",
        kind: "audio",
        webViewLink: `https://drive.google.com/open?id=${driveFileId}`,
        suggestedTitle: `Concurrent Drive group ${stamp}`,
        groupKey,
      })),
    );

    const blocker = await pool.connect();
    releaseBlocker = async () => {
      await blocker.query("ROLLBACK").catch(() => undefined);
      blocker.release();
    };
    await blocker.query(
      "SET application_name = 'drive-import-concurrency-blocker'",
    );
    await blocker.query("BEGIN");
    await blocker.query(
      "SELECT id FROM drive_assets WHERE group_key = $1 FOR UPDATE",
      [groupKey],
    );

    const importGroup = async (title: string) =>
      fetch(
        `http://127.0.0.1:${address.port}/drive/groups/${encodeURIComponent(groupKey)}/import`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title }),
        },
      ).then(async (response) => ({
        status: response.status,
        body: (await response.json()) as {
          error?: string;
          song?: { id: number; title: string; assetCount: number };
          assets?: { id: string }[];
        },
      }));

    requests = Promise.all([importGroup(titleA), importGroup(titleB)]);
    const lockWaitDeadline = Date.now() + 10_000;
    let blockedImportCount = 0;
    while (Date.now() < lockWaitDeadline) {
      const result = await pool.query<{ count: number }>(
        `SELECT count(*)::int AS count
         FROM pg_stat_activity
         WHERE datname = current_database()
           AND application_name = 'drive-import-concurrency-test'
           AND state = 'active'
           AND wait_event_type = 'Lock'`,
      );
      blockedImportCount = result.rows[0]?.count ?? 0;
      if (blockedImportCount >= 2) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.ok(
      blockedImportCount >= 2,
      "both import requests must be waiting inside their database work before the blocker is released",
    );

    await blocker.query("COMMIT");
    blocker.release();
    releaseBlocker = undefined;

    const results = (await requests) as Awaited<typeof requests>;
    assert.equal(results.filter(({ status }) => status === 201).length, 1);
    assert.equal(results.filter(({ status }) => status === 409).length, 1);
    const winner = results.find(({ status }) => status === 201);
    const rejected = results.find(({ status }) => status === 409);
    assert.ok(winner?.body.song);
    assert.equal(winner.body.song.assetCount, driveFileIds.length);
    assert.equal(winner.body.assets?.length, driveFileIds.length);
    assert.match(rejected?.body.error ?? "", /already been imported/i);

    const linkedAssets = await db
      .select({
        driveFileId: driveAssetsTable.driveFileId,
        songId: driveAssetsTable.songId,
      })
      .from(driveAssetsTable)
      .where(eq(driveAssetsTable.groupKey, groupKey));
    assert.equal(linkedAssets.length, driveFileIds.length);
    assert.ok(linkedAssets.every(({ songId }) => songId === winner.body.song?.id));
    assert.deepEqual(
      linkedAssets.map(({ driveFileId }) => driveFileId).sort(),
      [...driveFileIds].sort(),
    );

    const createdSongs = await db
      .select({ id: songsTable.id, title: songsTable.title })
      .from(songsTable)
      .where(inArray(songsTable.title, [titleA, titleB]));
    assert.deepEqual(createdSongs, [
      { id: winner.body.song.id, title: winner.body.song.title },
    ]);
  } finally {
    await releaseBlocker?.();
    if (requests) {
      await Promise.allSettled([requests]);
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await db
      .delete(driveAssetsTable)
      .where(eq(driveAssetsTable.groupKey, groupKey));
    await db
      .delete(songsTable)
      .where(inArray(songsTable.title, [titleA, titleB]));
    await pool.end();
  }
});
