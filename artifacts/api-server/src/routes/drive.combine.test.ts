import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { CombineDriveGroupsResponse, ImportDriveGroupResponse, ListDriveGroupsResponse } from "@workspace/api-zod";

const url = new URL(process.env.DRIVE_IMPORT_TEST_DATABASE_URL ?? "https://invalid");
if (url.pathname !== "/drive_import_concurrency_test" ||
    url.hostname !== "localhost" || !url.searchParams.get("host")?.startsWith("/tmp/ivc-drive-sync-")) {
  throw new Error("Use the disposable /tmp/ivc-drive-sync-* database cluster.");
}
process.env.DATABASE_URL = url.toString();
const [{ default: express }, { db, pool, driveAssetsTable }, { default: router }, { syncDriveIndex }] =
  await Promise.all([import("express"), import("@workspace/db"), import("./drive"), import("../lib/driveIndexSync")]);

test("manual Drive review grouping is persistent, atomic, and separate from importing", async (t) => {
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  const originalFetch = global.fetch;
  let remoteCalls = 0;
  global.fetch = ((input, init) => {
    if (!String(input).startsWith(base)) { remoteCalls++; throw new Error("Drive originals must not be contacted by grouping."); }
    return originalFetch(input, init);
  }) as typeof fetch;
  const request = async (path: string, body?: unknown, method = "POST") => {
    const response = await fetch(base + path, {
      method: body === undefined ? "GET" : method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const fixture = (driveFileId: string, groupKey = driveFileId) => ({
    driveFileId, groupKey, rootFolderId: "root", parentFolderId: "parent",
    folderPath: "Tracks/Final", name: `${driveFileId}.wav`, mimeType: "audio/wav", kind: "audio",
    sizeBytes: 123, webViewLink: `https://drive.google.com/file/d/${driveFileId}`,
    suggestedTitle: driveFileId.toUpperCase(),
  });
  const selection = (keys = ["a", "b"]) => keys.map((key) => ({ key, fileIds: [key] }));
  const combine = async (groups = selection(), title = "One song") => {
    const response = await request("/drive/groups/combine", { groups, title });
    return { status: response.status, body: response.status === 200 ? CombineDriveGroupsResponse.parse(response.body) : undefined };
  };
  const importGroup = async (key: string, title = "Imported song") => {
    const response = await request(`/drive/groups/${encodeURIComponent(key)}/import`, { title });
    return { status: response.status, body: response.status < 300 ? ImportDriveGroupResponse.parse(response.body) : undefined };
  };
  const reset = async () => {
    await pool.query("TRUNCATE drive_assets, songs RESTART IDENTITY CASCADE");
    await db.insert(driveAssetsTable).values(["a", "b", "c"].map((key) => fixture(key)));
  };
  const readRows = () => pool.query("SELECT * FROM drive_assets ORDER BY drive_file_id").then((result) => result.rows);
  const race = async <T>(run: () => Promise<T>) => {
    const blocker = await pool.connect();
    await blocker.query("BEGIN");
    await blocker.query("SELECT pg_advisory_xact_lock(hashtextextended('drive-review-mutations', 0))");
    const pending = run();
    try {
      const deadline = Date.now() + 5000;
      let waiting = 0;
      while (Date.now() < deadline) {
        const result = await pool.query(`SELECT count(*)::int count FROM pg_stat_activity
          WHERE datname=current_database() AND pid <> pg_backend_pid()
          AND wait_event_type='Lock' AND state='active'`);
        waiting = result.rows[0].count;
        if (waiting >= 2) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.ok(waiting >= 2, "both mutations must be queued before releasing the lock");
    } finally {
      await blocker.query("ROLLBACK"); blocker.release();
    }
    return pending;
  };
  try {
    await t.test("combines only selected originals; refresh and rename preserve the name and group", async () => {
      await reset();
      const before = await readRows();
      const saved = await combine(selection(), "  My combined group  ");
      assert.equal(saved.status, 200);
      assert.ok(saved.body);
      assert.equal(saved.body.title, "My combined group");
      assert.equal(saved.body.fileCount, 2);
      const key = saved.body.key;
      const after = await readRows();
      for (const [index, row] of after.entries()) {
        const { manual_group_key, manual_group_title, ...unchanged } = row;
        const { manual_group_key: _key, manual_group_title: _title, ...original } = before[index];
        assert.deepEqual(unchanged, original);
        assert.equal(manual_group_key, row.drive_file_id === "c" ? null : key);
      }
      assert.equal((await pool.query("SELECT count(*)::int count FROM songs")).rows[0].count, 0);
      await syncDriveIndex({ id: "root", name: "Final" }, async () => ({
        rows: [fixture("a", "renamed-a"), fixture("b", "renamed-b"), fixture("c")].map((row) => ({ ...row, name: `Renamed ${row.name}`, suggestedTitle: `Renamed ${row.suggestedTitle}` })),
        foldersVisited: 1,
      }));
      const listed = await request("/drive/groups");
      const combined = ListDriveGroupsResponse.parse(listed.body).find((group) => group.key === key);
      assert.ok(combined);
      assert.equal(combined.title, "My combined group");
      assert.equal(combined.fileCount, 2);
      assert.deepEqual(combined.files.map((file: { id: string }) => file.id).sort(), ["a", "b"]);
      assert.equal((await importGroup("renamed-a")).status, 409);
      const imported = await importGroup(key);
      assert.equal(imported.status, 201);
      assert.ok(imported.body);
      assert.equal(imported.body.song.assetCount, 2);
      assert.equal((await importGroup(key)).status, 409);
    });
    await t.test("rejects invalid input and stale membership without partial updates", async () => {
      for (const body of [
        { title: " ", groups: selection() },
        { title: "x".repeat(241), groups: selection() },
        { title: "x", groups: selection(["a"]) },
        { title: "x", groups: [selection()[0], selection()[0]] },
        { title: "x", groups: [{ key: "a", fileIds: ["a", "a"] }, selection()[1]] },
      ]) assert.equal((await request("/drive/groups/combine", body)).status, 400);
      for (const change of ["import", "assign", "delete", "new-file", "merged"]) {
        await reset();
        if (change === "import") await importGroup("a");
        if (change === "assign") {
          const result = await pool.query("INSERT INTO songs(title) VALUES ('Existing song') RETURNING id");
          assert.equal((await request("/drive/assets/a/song", { songId: result.rows[0].id }, "PATCH")).status, 200);
        }
        if (change === "delete") await pool.query("DELETE FROM drive_assets WHERE drive_file_id='a'");
        if (change === "new-file") await db.insert(driveAssetsTable).values(fixture("a-extra", "a"));
        if (change === "merged") assert.equal((await combine(selection(["a", "c"]))).status, 200);
        const before = await readRows();
        assert.equal((await combine()).status, 409, change);
        assert.deepEqual(await readRows(), before, change);
      }
    });
    await t.test("a manual group can be combined again, then imported exactly once concurrently", async () => {
      await reset();
      const first = await combine();
      assert.ok(first.body);
      const next = await combine([{ key: first.body.key, fileIds: ["a", "b"] }, { key: "c", fileIds: ["c"] }], "All versions");
      assert.equal(next.status, 200);
      assert.ok(next.body);
      const combinedKey = next.body.key;
      const results = await race(() => Promise.all([importGroup(combinedKey, "First"), importGroup(combinedKey, "Second")]));
      assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
      assert.equal((await pool.query("SELECT count(*)::int count FROM songs")).rows[0].count, 1);
      const imported = results.find((result) => result.status === 201)?.body;
      assert.ok(imported);
      assert.ok((await readRows()).every((row) => row.song_id === imported.song.id));
    });
    await t.test("competing combine and import never partially combine or import a merged group", async () => {
      await reset();
      const results = await race(() => Promise.all([combine(), importGroup("a")]));
      const rows = await readRows();
      if (results[0].status === 200) {
        assert.equal(results[1].status, 409);
        const combined = results[0].body;
        assert.ok(combined);
        assert.ok(rows.filter((row) => ["a", "b"].includes(row.drive_file_id)).every((row) => row.manual_group_key === combined.key && row.song_id === null));
      } else {
        assert.equal(results[0].status, 409); assert.equal(results[1].status, 201);
        assert.ok(rows.every((row) => row.manual_group_key === null));
        assert.equal(rows.filter((row) => row.song_id !== null).length, 1);
      }
    });
    await t.test("overlapping manual combinations allow exactly one winner", async () => {
      await reset();
      const results = await race(() => Promise.all([combine(), combine(selection(["b", "c"]))]));
      assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
      assert.equal((await readRows()).filter((row) => row.manual_group_key !== null).length, 2);
    });
    assert.equal(remoteCalls, 0, "manual grouping must never call or modify Google Drive");
  } finally {
    global.fetch = originalFetch;
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.end();
  }
});
