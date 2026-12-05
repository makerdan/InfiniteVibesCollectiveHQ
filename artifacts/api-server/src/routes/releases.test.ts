import assert from "node:assert/strict";
import { once } from "node:events";
import test, { after } from "node:test";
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

test("release pages, tracklists, and stale metadata updates stay safe", async () => {
  const app = express();
  app.use(express.json());
  app.use(releasesRouter);
  const server = app.listen(0, "127.0.0.1");
  let releaseId: number | undefined;
  let paginationReleaseIds: number[] = [];
  let songIds: number[] = [];

  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    const stamp = Date.now();
    const paginationReleases = await db
      .insert(releasesTable)
      .values([
        { title: `Pagination fixture ${stamp} A` },
        { title: `Pagination fixture ${stamp} B` },
        { title: `Pagination fixture ${stamp} C` },
        {
          title: `Pagination fixture ${stamp} D`,
          type: "album",
          status: "preparing",
        },
      ])
      .returning({ id: releasesTable.id });
    paginationReleaseIds = paginationReleases.map(({ id }) => id);
    const [firstPageResponse, secondPageResponse, filteredPageResponse, oversizedPageResponse] =
      await Promise.all([
        fetch(
          `http://127.0.0.1:${address.port}/releases?search=${encodeURIComponent(`Pagination fixture ${stamp}`)}&type=single&page=1&pageSize=2`,
        ),
        fetch(
          `http://127.0.0.1:${address.port}/releases?search=${encodeURIComponent(`Pagination fixture ${stamp}`)}&type=single&page=2&pageSize=2`,
        ),
        fetch(
          `http://127.0.0.1:${address.port}/releases?search=${encodeURIComponent(`Pagination fixture ${stamp}`)}&status=preparing&page=1&pageSize=2`,
        ),
        fetch(
          `http://127.0.0.1:${address.port}/releases?page=1&pageSize=101`,
        ),
      ]);
    assert.equal(firstPageResponse.status, 200);
    assert.equal(secondPageResponse.status, 200);
    assert.equal(filteredPageResponse.status, 200);
    assert.equal(oversizedPageResponse.status, 400);
    const firstPage = (await firstPageResponse.json()) as {
      items: { id: number }[];
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    const secondPage = (await secondPageResponse.json()) as typeof firstPage;
    const filteredPage = (await filteredPageResponse.json()) as typeof firstPage;
    assert.equal(firstPage.page, 1);
    assert.equal(firstPage.pageSize, 2);
    assert.equal(firstPage.total, 3);
    assert.equal(firstPage.totalPages, 2);
    assert.equal(firstPage.items.length, 2);
    assert.equal(secondPage.page, 2);
    assert.equal(secondPage.items.length, 1);
    assert.equal(filteredPage.total, 1);
    assert.equal(filteredPage.items.length, 1);
    assert.equal(
      new Set([
        ...firstPage.items.map(({ id }) => id),
        ...secondPage.items.map(({ id }) => id),
      ]).size,
      3,
    );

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
    if (paginationReleaseIds.length) {
      await db
        .delete(releasesTable)
        .where(inArray(releasesTable.id, paginationReleaseIds));
    }
    if (songIds.length) {
      await db.delete(songsTable).where(inArray(songsTable.id, songIds));
    }
  }
});

test("release sorting combines with filters and places undated records last", async () => {
  const app = express();
  app.use(express.json());
  app.use(releasesRouter);
  const server = app.listen(0, "127.0.0.1");
  const releaseIds: number[] = [];

  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    const stamp = Date.now();
    const inserted = await db
      .insert(releasesTable)
      .values([
        {
          title: `Sorting regression Alpha ${stamp}`,
          releaseDate: "2026-07-01",
        },
        {
          title: `Sorting regression Beta ${stamp}`,
          releaseDate: "2026-01-01",
        },
        { title: `Sorting regression Undated ${stamp}` },
      ])
      .returning({ id: releasesTable.id });
    releaseIds.push(...inserted.map(({ id }) => id));
    const storedFixtures = await db
      .select({ id: releasesTable.id, title: releasesTable.title })
      .from(releasesTable)
      .where(inArray(releasesTable.id, releaseIds));
    assert.equal(storedFixtures.length, 3, JSON.stringify(storedFixtures));

    const list = async (params: Record<string, string>) => {
      const query = new URLSearchParams(params);
      const response = await fetch(
        `http://127.0.0.1:${address.port}/releases?${query}`,
      );
      return {
        status: response.status,
        body: (await response.json()) as {
          items: {
            title?: string;
            releaseDate?: string | null;
          }[];
        },
      };
    };
    const fixtureOrder = (releases: { title?: string }[]) =>
      releases
        .map(({ title }) => title)
        .filter(
          (title): title is string =>
            title !== undefined && title.endsWith(String(stamp)),
        )
        .map((title) => title.split(" ")[2]);

    const titleSorted = await list({ sort: "title" });
    assert.equal(titleSorted.status, 200);
    assert.deepEqual(fixtureOrder(titleSorted.body.items), [
      "Alpha",
      "Beta",
      "Undated",
    ]);

    const earliestFirst = await list({ sort: "date_asc" });
    assert.deepEqual(fixtureOrder(earliestFirst.body.items), [
      "Beta",
      "Alpha",
      "Undated",
    ]);

    const latestFirst = await list({ sort: "date_desc" });
    assert.deepEqual(fixtureOrder(latestFirst.body.items), [
      "Alpha",
      "Beta",
      "Undated",
    ]);

    const filtered = await list({
      sort: "date_asc",
      dateFrom: "2026-06-01",
    });
    assert.deepEqual(fixtureOrder(filtered.body.items), ["Alpha"]);

    const invalidSort = await list({ sort: "unknown" });
    assert.equal(invalidSort.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (releaseIds.length) {
      await db
        .delete(releasesTable)
        .where(inArray(releasesTable.id, releaseIds));
    }
  }
});

after(async () => {
  await pool.end();
});
