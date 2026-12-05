import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { asc, eq, inArray } from "drizzle-orm";
import {
  db,
  pool,
  releasesTable,
  releaseTracksTable,
  songsTable,
} from "@workspace/db";
import releasesRouter from "./releases";

test("tracklist replacement preserves order and rejects invalid updates safely", async () => {
  const app = express();
  app.use(express.json());
  app.use(releasesRouter);
  const server = app.listen(0, "127.0.0.1");
  let releaseId: number | undefined;
  let songIds: number[] = [];

  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    const stamp = Date.now();
    const [release] = await db
      .insert(releasesTable)
      .values({ title: `Tracklist regression ${stamp}` })
      .returning({ id: releasesTable.id });
    assert.ok(release);
    const fixtureReleaseId = release.id;
    releaseId = fixtureReleaseId;
    const songs = await db
      .insert(songsTable)
      .values([
        { title: `Tracklist test song A ${stamp}` },
        { title: `Tracklist test song B ${stamp}` },
        { title: `Tracklist test song C ${stamp}` },
        { title: `Tracklist missing song ${stamp}` },
      ])
      .returning({ id: songsTable.id });
    songIds = songs.map((song) => song.id);
    const [songA, songB, songC, removedSong] = songIds;
    assert.ok(songA && songB && songC && removedSong);

    const save = async (songIds: number[]) => {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/releases/${fixtureReleaseId}/tracklist`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ songIds }),
        },
      );
      return {
        status: response.status,
        body: (await response.json()) as {
          tracks?: { position: number; songId: number }[];
        },
      };
    };

    const persistedSongIds = async () =>
      (
        await db
          .select({
            position: releaseTracksTable.position,
            songId: releaseTracksTable.songId,
          })
          .from(releaseTracksTable)
          .where(eq(releaseTracksTable.releaseId, fixtureReleaseId))
          .orderBy(asc(releaseTracksTable.position))
      ).map(({ songId }) => songId);

    const assertSavedOrder = async (songIds: number[]) => {
      const result = await save(songIds);
      assert.equal(result.status, 200);
      assert.deepEqual(
        result.body.tracks?.map(({ position, songId }) => [position, songId]),
        songIds.map((songId, index) => [index + 1, songId]),
      );
      assert.deepEqual(await persistedSongIds(), songIds);
    };

    await assertSavedOrder([songA, songB, songC]);
    await assertSavedOrder([songC, songA, songB]);

    const concurrentOrders = [
      [songA, songB, songC],
      [songB, songC, songA],
    ];
    const concurrentResults = await Promise.all(
      concurrentOrders.map((order) => save(order)),
    );
    for (const result of concurrentResults) {
      assert.equal(result.status, 200);
      const responseOrder = result.body.tracks?.map(
        ({ position, songId }) => [position, songId],
      );
      assert.ok(
        concurrentOrders.some(
          (order) =>
            JSON.stringify(responseOrder) ===
            JSON.stringify(
              order.map((songId, index) => [index + 1, songId]),
            ),
        ),
      );
    }
    const concurrentPersistedOrder = await persistedSongIds();
    assert.ok(
      concurrentOrders.some(
        (order) =>
          JSON.stringify(concurrentPersistedOrder) === JSON.stringify(order),
      ),
    );

    const duplicateResult = await save([songA, songA]);
    assert.equal(duplicateResult.status, 400);
    assert.deepEqual(await persistedSongIds(), concurrentPersistedOrder);

    await db.delete(songsTable).where(eq(songsTable.id, removedSong));
    const missingResult = await save([songB, removedSong, songC]);
    assert.equal(missingResult.status, 404);
    assert.deepEqual(await persistedSongIds(), concurrentPersistedOrder);

    await assertSavedOrder([songC, songB]);
    await assertSavedOrder([]);

    const detailResponse = await fetch(
      `http://127.0.0.1:${address.port}/releases/${fixtureReleaseId}`,
    );
    assert.equal(detailResponse.status, 200);
    const detail = (await detailResponse.json()) as {
      release: { updatedAt: string };
    };
    const expectedUpdatedAt = detail.release.updatedAt;

    const updateDetails = async (body: Record<string, unknown>) => {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/releases/${fixtureReleaseId}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      return {
        status: response.status,
        body: (await response.json()) as { error?: string; title?: string },
      };
    };

    const latestTitle = `Metadata update wins ${stamp}`;
    const latestNotes = "The newer release details must be retained.";
    const firstUpdate = await updateDetails({
      expectedUpdatedAt,
      title: latestTitle,
      notes: latestNotes,
    });
    assert.equal(firstUpdate.status, 200);
    assert.equal(firstUpdate.body.title, latestTitle);

    const staleUpdate = await updateDetails({
      expectedUpdatedAt,
      title: `Stale overwrite ${stamp}`,
      notes: "These stale details must not be saved.",
      status: "released",
    });
    assert.equal(staleUpdate.status, 409);
    assert.match(staleUpdate.body.error ?? "", /changed since you opened it/i);

    const [persistedRelease] = await db
      .select({
        title: releasesTable.title,
        notes: releasesTable.notes,
        status: releasesTable.status,
      })
      .from(releasesTable)
      .where(eq(releasesTable.id, fixtureReleaseId))
      .limit(1);
    assert.deepEqual(persistedRelease, {
      title: latestTitle,
      notes: latestNotes,
      status: "draft",
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (releaseId !== undefined) {
      await db.delete(releasesTable).where(eq(releasesTable.id, releaseId));
    }
    if (songIds.length) {
      await db.delete(songsTable).where(inArray(songsTable.id, songIds));
    }
    await pool.end();
  }
});
