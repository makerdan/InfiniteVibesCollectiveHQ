import assert from "node:assert/strict";
import test from "node:test";

const socket = process.env.DRIVE_SYNC_TEST_SOCKET;
if (!socket?.startsWith("/tmp/ivc-drive-sync-")) {
  throw new Error("Use an isolated /tmp/ivc-drive-sync-* PostgreSQL test cluster.");
}
process.env.DATABASE_URL = `postgresql://runner@localhost:55442/drive_sync_test?host=${encodeURIComponent(socket)}`;
const { db, pool, driveAssetsTable } = await import("@workspace/db");
const { syncDriveIndex } = await import("./driveIndexSync");
const { parseDriveIndexPage } = await import("./driveIndexPage");

test("Drive synchronization reconciles complete snapshots safely", async (t) => {
  try {
    await pool.query(`
      CREATE TABLE songs (id serial PRIMARY KEY, title text NOT NULL);
      CREATE TABLE drive_assets (
        id serial PRIMARY KEY, drive_file_id text NOT NULL UNIQUE,
        root_folder_id text NOT NULL, parent_folder_id text, folder_path text NOT NULL DEFAULT '',
        name text NOT NULL, mime_type text NOT NULL, kind text NOT NULL,
        size_bytes bigint NOT NULL DEFAULT 0, web_view_link text NOT NULL,
        modified_time timestamptz, suggested_title text NOT NULL, group_key text NOT NULL,
        song_id integer REFERENCES songs(id) ON DELETE SET NULL,
        manual_group_key text, manual_group_title text,
        indexed_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE drive_index_runs (
        id serial PRIMARY KEY, folder_id text NOT NULL, folder_name text NOT NULL,
        indexed_files integer NOT NULL, folders_visited integer NOT NULL,
        total_bytes bigint NOT NULL DEFAULT 0, indexed_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    const folder = { id: "approved", name: "Tracks (All) - WAV Files" };
    const row = (id: string, name = `${id}.wav`, root = folder.id) => ({
      driveFileId: id, rootFolderId: root, name,
      mimeType: "audio/wav", kind: "audio", suggestedTitle: name,
      groupKey: name, webViewLink: `https://drive.google.com/open?id=${id}`,
      indexedAt: new Date(),
    });
    const song = (await pool.query("INSERT INTO songs(title) VALUES ('Catalog title') RETURNING id")).rows[0].id;
    await db.insert(driveAssetsTable).values([
      { ...row("renamed"), songId: song },
      { ...row("deleted"), songId: song },
      row("other-source", "keep.wav", "other"),
    ]);
    const originalId = (await pool.query("SELECT id FROM drive_assets WHERE drive_file_id='renamed'")).rows[0].id;

    await t.test("rename retains stable identity/link; deletion removes only index entry", async () => {
      await syncDriveIndex(folder, async () => ({
        rows: [row("renamed", "New title.wav"), row("added")], foldersVisited: 1,
      }));
      const records = (await db.select().from(driveAssetsTable));
      const renamed = records.find((asset) => asset.driveFileId === "renamed")!;
      assert.equal(renamed.name, "New title.wav");
      assert.equal(renamed.id, originalId);
      assert.equal(renamed.songId, song);
      assert.ok(!records.some((asset) => asset.driveFileId === "deleted"));
      assert.ok(records.some((asset) => asset.driveFileId === "added"));
      assert.ok(records.some((asset) => asset.rootFolderId === "other"));
      assert.equal((await pool.query("SELECT title FROM songs WHERE id=$1", [song])).rows[0].title, "Catalog title");
    });

    await t.test("failed or malformed listing preserves the entire last index", async () => {
      const before = await db.select().from(driveAssetsTable);
      for (const malformed of [{}, { files: null }, { files: [{}] }, { files: [], incompleteSearch: true }]) {
        await assert.rejects(syncDriveIndex(folder, async () => {
          parseDriveIndexPage(malformed);
          return { rows: [], foldersVisited: 1 };
        }));
        assert.deepEqual(await db.select().from(driveAssetsTable), before);
      }
      await assert.rejects(syncDriveIndex(folder, async () => { throw new Error("page two failed"); }));
      assert.deepEqual(await db.select().from(driveAssetsTable), before);
    });

    await t.test("a database failure rolls back updates and pruning", async () => {
      const before = await db.select().from(driveAssetsTable);
      await pool.query(`CREATE FUNCTION reject_index_run() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'test failure'; END $$;
        CREATE TRIGGER reject_run BEFORE INSERT ON drive_index_runs
        FOR EACH ROW EXECUTE FUNCTION reject_index_run();`);
      try {
        await assert.rejects(syncDriveIndex(folder, async () => ({
          rows: [row("renamed", "Must roll back.wav")], foldersVisited: 1,
        })));
        assert.deepEqual(await db.select().from(driveAssetsTable), before);
      } finally {
        await pool.query("DROP TRIGGER reject_run ON drive_index_runs; DROP FUNCTION reject_index_run();");
      }
    });

    await t.test("same-folder scans serialize before reading Drive", async () => {
      let started!: () => void;
      let release!: () => void;
      const hasStarted = new Promise<void>((resolve) => { started = resolve; });
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const calls: string[] = [];
      const first = syncDriveIndex(folder, async () => {
        calls.push("first-read"); started(); await gate;
        return { rows: [row("renamed", "Older.wav")], foldersVisited: 1 };
      });
      await hasStarted;
      const second = syncDriveIndex(folder, async () => {
        calls.push("second-read");
        return { rows: [row("renamed", "Newest.wav")], foldersVisited: 1 };
      });
      release();
      await Promise.all([first, second]);
      assert.deepEqual(calls, ["first-read", "second-read"]);
      assert.equal((await pool.query("SELECT name FROM drive_assets WHERE drive_file_id='renamed'")).rows[0].name, "Newest.wav");
    });

    await t.test("a verified empty source removes only that source's index entries", async () => {
      assert.deepEqual(parseDriveIndexPage({ files: [] }).files, []);
      await syncDriveIndex(folder, async () => ({ rows: [], foldersVisited: 1 }));
      const records = await db.select().from(driveAssetsTable);
      assert.deepEqual(records.map((asset) => asset.driveFileId), ["other-source"]);
      assert.equal((await pool.query("SELECT count(*) FROM songs")).rows[0].count, "1");
    });
  } finally {
    await pool.end();
  }
});
