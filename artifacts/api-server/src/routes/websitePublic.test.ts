import assert from "node:assert/strict";
import { once } from "node:events";
import test, { after } from "node:test";
import express from "express";
import { eq, inArray } from "drizzle-orm";
import {
  db,
  lyricsTable,
  pool,
  releasesTable,
  releaseTracksTable,
  songsTable,
} from "@workspace/db";
import websiteAdminRouter from "./websiteAdmin";
import websitePublicRouter from "./websitePublic";

async function startServer(app: express.Express) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

test("public website routes hide drafts and expose only configured release fields", async () => {
  const app = express();
  app.use(express.json());
  app.use(websitePublicRouter);
  const { server, baseUrl } = await startServer(app);
  const stamp = Date.now();
  let releaseIds: number[] = [];
  let songIds: number[] = [];

  try {
    const insertedReleases = await db
      .insert(releasesTable)
      .values([
        {
          title: `Private draft ${stamp}`,
          notes: `Draft-private-note-${stamp}`,
          websitePublished: false,
          websiteSlug: `private-draft-${stamp}`,
          websiteDescription: "This release is still a draft.",
        },
        {
          title: `Public release ${stamp}`,
          notes: `Archive-private-note-${stamp}`,
          websitePublished: true,
          websiteSlug: `public-release-${stamp}`,
          websiteDescription: "Public release copy.",
          websiteImageUrl: "/images/public-cover.png",
          websiteListeningLinks: [
            { platform: "YouTube Music", url: "https://music.youtube.com/example" },
          ],
        },
        {
          title: `Incomplete public release ${stamp}`,
          websitePublished: true,
          websiteSlug: `incomplete-public-release-${stamp}`,
          websiteDescription: "",
          websiteImageUrl: null,
          websiteListeningLinks: [],
        },
      ])
      .returning({ id: releasesTable.id });
    releaseIds = insertedReleases.map(({ id }) => id);
    const [draftRelease, publicRelease, incompletePublicRelease] = releaseIds;
    assert.ok(draftRelease && publicRelease && incompletePublicRelease);

    const [song] = await db
      .insert(songsTable)
      .values({
        title: `Private song ${stamp}`,
        notes: `Song-private-note-${stamp}`,
      })
      .returning({ id: songsTable.id });
    assert.ok(song);
    songIds = [song.id];
    const [lyric] = await db
      .insert(lyricsTable)
      .values({
        songId: song.id,
        versionNumber: 1,
        label: "Current",
        content: `Current-public-lyrics-${stamp}`,
        isCurrent: true,
      })
      .returning({ id: lyricsTable.id });
    assert.ok(lyric);

    await db.insert(releaseTracksTable).values({
      releaseId: publicRelease,
      songId: song.id,
      position: 1,
      websiteLyricsVisible: false,
    });

    const listResponse = await fetch(`${baseUrl}/public/website/releases`);
    assert.equal(listResponse.status, 200);
    assert.match(
      listResponse.headers.get("cache-control") ?? "",
      /public.*max-age=60/,
    );
    const list = (await listResponse.json()) as {
      title: string;
      slug: string;
      [key: string]: unknown;
    }[];
    assert.deepEqual(
      list.map(({ slug }) => slug).sort(),
      [`incomplete-public-release-${stamp}`, `public-release-${stamp}`].sort(),
    );
    assert.equal(JSON.stringify(list).includes(`Draft-private-note-${stamp}`), false);

    const sitemapResponse = await fetch(
      `${baseUrl}/public/website/sitemap.xml`,
    );
    assert.equal(sitemapResponse.status, 200);
    assert.match(
      sitemapResponse.headers.get("content-type") ?? "",
      /application\/xml/,
    );
    assert.match(
      sitemapResponse.headers.get("cache-control") ?? "",
      /public.*max-age=60/,
    );
    const sitemap = await sitemapResponse.text();
    assert.match(
      sitemap,
      new RegExp(
        `https://www\\.infinitevibescollective\\.com/collectivemusic/public-release-${stamp}`,
      ),
    );
    assert.equal(
      sitemap.includes(`private-draft-${stamp}`),
      false,
      "draft releases must not appear in the public sitemap",
    );

    const draftResponse = await fetch(
      `${baseUrl}/public/website/releases/private-draft-${stamp}`,
    );
    assert.equal(draftResponse.status, 404);
    const draftBody = await draftResponse.text();
    assert.equal(draftBody.includes(`Draft-private-note-${stamp}`), false);
    assert.equal(draftBody.includes(`Song-private-note-${stamp}`), false);
    const unknownResponse = await fetch(
      `${baseUrl}/public/website/releases/unknown-${stamp}`,
    );
    assert.equal(unknownResponse.status, 404);

    const detailResponse = await fetch(
      `${baseUrl}/public/website/releases/public-release-${stamp}`,
    );
    assert.equal(detailResponse.status, 200);
    const detail = (await detailResponse.json()) as {
      title: string;
      slug: string;
      description: string;
      imageUrl: string | null;
      listeningLinks: { platform: string; url: string }[];
      tracks: { position: number; title: string; lyrics: string | null }[];
      [key: string]: unknown;
    };
    assert.equal(detail.slug, `public-release-${stamp}`);
    assert.equal(detail.imageUrl, "/images/public-cover.png");
    assert.deepEqual(detail.tracks, [
      { position: 1, title: `Private song ${stamp}`, lyrics: null },
    ]);
    assert.equal("notes" in detail, false);
    assert.equal("releaseDate" in detail, false);
    assert.equal("id" in detail, false);
    assert.equal("songId" in detail.tracks[0]!, false);
    const publicJson = JSON.stringify(detail);
    assert.equal(publicJson.includes(`Archive-private-note-${stamp}`), false);
    assert.equal(publicJson.includes(`Song-private-note-${stamp}`), false);
    assert.equal(publicJson.includes(`Current-public-lyrics-${stamp}`), false);

    const incompleteDetailResponse = await fetch(
      `${baseUrl}/public/website/releases/incomplete-public-release-${stamp}`,
    );
    assert.equal(incompleteDetailResponse.status, 200);
    const incompleteDetail = (await incompleteDetailResponse.json()) as {
      imageUrl: string | null;
      listeningLinks: { platform: string; url: string }[];
    };
    assert.equal(incompleteDetail.imageUrl, null);
    assert.deepEqual(incompleteDetail.listeningLinks, []);

    await db
      .update(releaseTracksTable)
      .set({ websiteLyricsVisible: true })
      .where(
        eq(releaseTracksTable.releaseId, publicRelease),
      );
    const lyricsResponse = await fetch(
      `${baseUrl}/public/website/releases/public-release-${stamp}`,
    );
    const lyricsDetail = (await lyricsResponse.json()) as typeof detail;
    assert.equal(lyricsDetail.tracks[0]?.lyrics, `Current-public-lyrics-${stamp}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (releaseIds.length) {
      await db
        .delete(releasesTable)
        .where(inArray(releasesTable.id, releaseIds));
    }
    if (songIds.length) {
      await db.delete(songsTable).where(inArray(songsTable.id, songIds));
    }
  }
});

test("admin website updates validate slugs and reject duplicate addresses", async () => {
  const app = express();
  app.use(express.json());
  app.use(websitePublicRouter);
  app.use(websiteAdminRouter);
  const { server, baseUrl } = await startServer(app);
  const stamp = Date.now();
  let releaseIds: number[] = [];
  let songIds: number[] = [];

  try {
    const inserted = await db
      .insert(releasesTable)
      .values([
        {
          title: `Existing website address ${stamp}`,
          websiteSlug: `taken-${stamp}`,
        },
        {
          title: `Website update target ${stamp}`,
        },
      ])
      .returning({ id: releasesTable.id });
    releaseIds = inserted.map(({ id }) => id);
    const [existingId, targetId] = releaseIds;
    assert.ok(existingId && targetId);

    const [song] = await db
      .insert(songsTable)
      .values({ title: `Website update song ${stamp}` })
      .returning({ id: songsTable.id });
    assert.ok(song);
    songIds = [song.id];
    await db.insert(releaseTracksTable).values({
      releaseId: targetId,
      songId: song.id,
      position: 1,
    });
    await db.insert(lyricsTable).values({
      songId: song.id,
      versionNumber: 1,
      label: "Current",
      content: "Track lyrics",
      isCurrent: true,
    });

    const update = (
      slug: string,
      websitePublished = true,
      allowIncompletePublication = false,
    ) =>
      fetch(`${baseUrl}/website/releases/${targetId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          websitePublished,
          allowIncompletePublication,
          websiteSlug: slug,
          websiteDescription: "Public description",
          websiteImageUrl: "/images/cover.png",
          websiteListeningLinks: [],
          websiteOrder: 2,
          lyricVisibleSongIds: [song.id],
        }),
      });

    const duplicateResponse = await update(`taken-${stamp}`, true, true);
    assert.equal(duplicateResponse.status, 409);
    assert.match(
      ((await duplicateResponse.json()) as { error: string }).error,
      /already in use/i,
    );

    const invalidResponse = await update("not a valid slug");
    assert.equal(invalidResponse.status, 400);

    const draftResponse = await update(`draft-${stamp}`, false);
    assert.equal(draftResponse.status, 200, "incomplete release metadata remains saveable as a draft");
    const blockedPublishResponse = await update(`public-${stamp}`);
    assert.equal(blockedPublishResponse.status, 400);
    assert.match(
      ((await blockedPublishResponse.json()) as { error: string }).error,
      /cover artwork and a valid listening destination/i,
    );
    const savedResponse = await update(`public-${stamp}`, true, true);
    assert.equal(savedResponse.status, 200);
    const saved = (await savedResponse.json()) as {
      websitePublished: boolean;
      websiteSlug: string;
      tracks: {
        songId: number;
        websiteLyricsVisible: boolean;
        hasCurrentLyrics: boolean;
      }[];
      [key: string]: unknown;
    };
    assert.equal(saved.websitePublished, true);
    assert.equal(saved.websiteSlug, `public-${stamp}`);
    assert.deepEqual(
      saved.tracks.map((track) => [
        track.songId,
        track.websiteLyricsVisible,
        track.hasCurrentLyrics,
      ]),
      [[song.id, true, true]],
    );
    assert.equal("notes" in saved, false);

    const publicResponse = await fetch(
      `${baseUrl}/public/website/releases/public-${stamp}`,
    );
    assert.equal(publicResponse.status, 200);
    const publicDetail = (await publicResponse.json()) as {
      title: string;
      tracks: { lyrics: string | null }[];
    };
    assert.equal(publicDetail.title, `Website update target ${stamp}`);
    assert.equal(publicDetail.tracks[0]?.lyrics, "Track lyrics");

    const unpublishResponse = await update(`public-${stamp}`, false);
    assert.equal(unpublishResponse.status, 200);
    const hiddenResponse = await fetch(
      `${baseUrl}/public/website/releases/public-${stamp}`,
    );
    assert.equal(hiddenResponse.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (releaseIds.length) {
      await db
        .delete(releasesTable)
        .where(inArray(releasesTable.id, releaseIds));
    }
    if (songIds.length) {
      await db.delete(songsTable).where(inArray(songsTable.id, songIds));
    }
  }
});

test("a seeded website draft appears only while its HQ publication switch is on", async (context) => {
  const [release] = await db
    .select()
    .from(releasesTable)
    .where(eq(releasesTable.websiteSlug, "wherethundermeetsemerald"))
    .limit(1);
  if (!release) {
    context.skip("Run the website draft import before this integration check.");
    return;
  }

  const app = express();
  app.use(express.json());
  app.use(websitePublicRouter);
  app.use(websiteAdminRouter);
  const { server, baseUrl } = await startServer(app);

  type WebsiteSettings = {
    websitePublished: boolean;
    websiteSlug: string | null;
    websiteDescription: string;
    websiteImageUrl: string | null;
    websiteListeningLinks: { platform: string; url: string }[];
    websiteOrder: number;
    tracks: {
      songId: number;
      websiteLyricsVisible: boolean;
      hasCurrentLyrics: boolean;
    }[];
  };

  let original: WebsiteSettings | null = null;
  try {
    const settingsResponse = await fetch(
      `${baseUrl}/website/releases/${release.id}`,
    );
    assert.equal(settingsResponse.status, 200);
    original = (await settingsResponse.json()) as WebsiteSettings;
    assert.equal(original.websitePublished, false);
    const payload = (websitePublished: boolean) => ({
      websitePublished,
      websiteSlug: original!.websiteSlug,
      websiteDescription: original!.websiteDescription,
      websiteImageUrl: original!.websiteImageUrl,
      websiteListeningLinks: original!.websiteListeningLinks,
      websiteOrder: original!.websiteOrder,
      lyricVisibleSongIds: original!.tracks
        .filter((track) => track.websiteLyricsVisible && track.hasCurrentLyrics)
        .map((track) => track.songId),
    });

    const publishResponse = await fetch(
      `${baseUrl}/website/releases/${release.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload(true)),
      },
    );
    assert.equal(publishResponse.status, 200);
    const publicResponse = await fetch(
      `${baseUrl}/public/website/releases/wherethundermeetsemerald`,
    );
    assert.equal(publicResponse.status, 200);
    const publicRelease = (await publicResponse.json()) as {
      title: string;
      slug: string;
    };
    assert.equal(publicRelease.title, "Where Thunder Meets Emerald");
    assert.equal(publicRelease.slug, "wherethundermeetsemerald");

    const unpublishResponse = await fetch(
      `${baseUrl}/website/releases/${release.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload(false)),
      },
    );
    assert.equal(unpublishResponse.status, 200);
    const hiddenResponse = await fetch(
      `${baseUrl}/public/website/releases/wherethundermeetsemerald`,
    );
    assert.equal(hiddenResponse.status, 404);
  } finally {
    if (original) {
      await db
        .update(releasesTable)
        .set({ websitePublished: original.websitePublished })
        .where(eq(releasesTable.id, release.id));
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

after(async () => {
  await pool.end();
});
