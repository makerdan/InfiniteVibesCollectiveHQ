import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetWebsiteContentResponse,
  GetWebsiteReleaseParams,
  GetWebsiteReleaseResponse,
  ListWebsiteReleasesResponse,
  UpdateWebsiteContentBody,
  UpdateWebsiteContentResponse,
  UpdateWebsiteReleaseBody,
  UpdateWebsiteReleaseParams,
  UpdateWebsiteReleaseResponse,
} from "@workspace/api-zod";
import {
  db,
  lyricsTable,
  releasesTable,
  releaseTracksTable,
  songsTable,
  websiteContentTable,
} from "@workspace/db";

const router: IRouter = Router();

function websiteReleaseDto(
  release: typeof releasesTable.$inferSelect,
  tracks: {
    songId: number;
    title: string;
    websiteLyricsVisible: boolean;
    hasCurrentLyrics: boolean;
  }[],
) {
  return {
    releaseId: release.id,
    title: release.title,
    websitePublished: release.websitePublished,
    websiteSlug: release.websiteSlug,
    websiteDescription: release.websiteDescription,
    websiteImageUrl: release.websiteImageUrl,
    websiteListeningLinks: release.websiteListeningLinks,
    websiteOrder: release.websiteOrder,
    tracks,
  };
}

async function readWebsiteReleases(releaseId?: number) {
  const releases = await db
    .select()
    .from(releasesTable)
    .where(releaseId === undefined ? undefined : eq(releasesTable.id, releaseId))
    .orderBy(
      asc(releasesTable.websiteOrder),
      sql`lower(${releasesTable.title}) asc`,
      asc(releasesTable.id),
    );
  if (!releases.length) return [];

  const releaseIds = releases.map(({ id }) => id);
  const trackRows = await db
    .select({
      releaseId: releaseTracksTable.releaseId,
      songId: songsTable.id,
      title: songsTable.title,
      websiteLyricsVisible: releaseTracksTable.websiteLyricsVisible,
      currentLyricId: lyricsTable.id,
    })
    .from(releaseTracksTable)
    .innerJoin(songsTable, eq(songsTable.id, releaseTracksTable.songId))
    .leftJoin(
      lyricsTable,
      and(
        eq(lyricsTable.songId, songsTable.id),
        eq(lyricsTable.isCurrent, true),
      ),
    )
    .where(inArray(releaseTracksTable.releaseId, releaseIds))
    .orderBy(asc(releaseTracksTable.releaseId), asc(releaseTracksTable.position));
  const tracksByRelease = new Map<number, {
    songId: number;
    title: string;
    websiteLyricsVisible: boolean;
    hasCurrentLyrics: boolean;
  }[]>();
  for (const track of trackRows) {
    const list = tracksByRelease.get(track.releaseId) ?? [];
    list.push({
      songId: track.songId,
      title: track.title,
      websiteLyricsVisible: track.websiteLyricsVisible,
      hasCurrentLyrics: track.currentLyricId !== null,
    });
    tracksByRelease.set(track.releaseId, list);
  }
  return releases.map((release) =>
    websiteReleaseDto(release, tracksByRelease.get(release.id) ?? []),
  );
}

function contentDto(content?: typeof websiteContentTable.$inferSelect) {
  return {
    homeText: content?.homeText ?? "",
    aboutText: content?.aboutText ?? "",
    contactText: content?.contactText ?? "",
    socialLinks: content?.socialLinks ?? [],
  };
}

function isUniqueConflict(error: unknown): boolean {
  let current: unknown = error;
  while (current && typeof current === "object") {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

router.get("/website/releases", async (_req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const releases = await readWebsiteReleases();
  res.json(ListWebsiteReleasesResponse.parse(releases));
});

router.get("/website/releases/:releaseId", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const params = GetWebsiteReleaseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [release] = await readWebsiteReleases(params.data.releaseId);
  if (!release) {
    res.status(404).json({ error: "Release not found." });
    return;
  }
  res.json(GetWebsiteReleaseResponse.parse(release));
});

router.patch("/website/releases/:releaseId", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const params = UpdateWebsiteReleaseParams.safeParse(req.params);
  const parsed = UpdateWebsiteReleaseBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const input = parsed.data;
  const slug = input.websiteSlug?.trim().toLowerCase() || null;
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    res.status(400).json({
      error: "Use lowercase letters, numbers, and single hyphens in the address name.",
    });
    return;
  }
  if (input.websitePublished && !slug) {
    res.status(400).json({
      error: "Add a valid address name before publishing this release.",
    });
    return;
  }
  const hasCoverImage = Boolean(input.websiteImageUrl?.trim());
  const hasListeningDestination = input.websiteListeningLinks.some(
    (link) =>
      Boolean(link.platform.trim()) &&
      /^https?:\/\//i.test(link.url.trim()),
  );
  if (
    input.websitePublished &&
    (!hasCoverImage || !hasListeningDestination) &&
    input.allowIncompletePublication !== true
  ) {
    res.status(400).json({
      error:
        "Add cover artwork and a valid listening destination, or explicitly confirm publishing this incomplete release.",
    });
    return;
  }
  if (
    input.websiteImageUrl &&
    !input.websiteImageUrl.startsWith("/") &&
    !/^https?:\/\//i.test(input.websiteImageUrl)
  ) {
    res.status(400).json({ error: "The cover image must use an HTTP(S) URL or a local site path." });
    return;
  }

  const trackRows = await db
    .select({ songId: releaseTracksTable.songId })
    .from(releaseTracksTable)
    .where(eq(releaseTracksTable.releaseId, params.data.releaseId));
  if (!trackRows.length && input.lyricVisibleSongIds.length) {
    res.status(400).json({ error: "Lyrics can only be enabled for linked release tracks." });
    return;
  }
  const linkedSongIds = new Set(trackRows.map(({ songId }) => songId));
  if (input.lyricVisibleSongIds.some((songId) => !linkedSongIds.has(songId))) {
    res.status(400).json({ error: "Lyrics can only be enabled for linked release tracks." });
    return;
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const [release] = await tx
        .update(releasesTable)
        .set({
          websitePublished: input.websitePublished,
          websiteSlug: slug,
          websiteDescription: input.websiteDescription,
          websiteImageUrl: input.websiteImageUrl?.trim() || null,
          websiteListeningLinks: input.websiteListeningLinks.map((link) => ({
            platform: link.platform.trim(),
            url: link.url.trim(),
          })),
          websiteOrder: input.websiteOrder,
          updatedAt: sql`greatest(clock_timestamp(), ${releasesTable.updatedAt} + interval '1 millisecond')`,
        })
        .where(eq(releasesTable.id, params.data.releaseId))
        .returning();
      if (!release) return null;

      await tx
        .update(releaseTracksTable)
        .set({ websiteLyricsVisible: false })
        .where(eq(releaseTracksTable.releaseId, release.id));
      if (input.lyricVisibleSongIds.length) {
        await tx
          .update(releaseTracksTable)
          .set({ websiteLyricsVisible: true })
          .where(
            and(
              eq(releaseTracksTable.releaseId, release.id),
              inArray(releaseTracksTable.songId, input.lyricVisibleSongIds),
            ),
          );
      }
      return release;
    });
    if (!updated) {
      res.status(404).json({ error: "Release not found." });
      return;
    }
  } catch (error) {
    if (isUniqueConflict(error)) {
      res.status(409).json({ error: "That website address name is already in use." });
      return;
    }
    throw error;
  }

  const [saved] = await readWebsiteReleases(params.data.releaseId);
  res.json(UpdateWebsiteReleaseResponse.parse(saved));
});

router.get("/website/content", async (_req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const [content] = await db
    .select()
    .from(websiteContentTable)
    .where(eq(websiteContentTable.id, 1))
    .limit(1);
  res.json(GetWebsiteContentResponse.parse(contentDto(content)));
});

router.patch("/website/content", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const parsed = UpdateWebsiteContentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [content] = await db
    .insert(websiteContentTable)
    .values({
      id: 1,
      ...parsed.data,
    })
    .onConflictDoUpdate({
      target: websiteContentTable.id,
      set: {
        ...parsed.data,
        updatedAt: sql`greatest(clock_timestamp(), ${websiteContentTable.updatedAt} + interval '1 millisecond')`,
      },
    })
    .returning();
  res.json(UpdateWebsiteContentResponse.parse(contentDto(content)));
});

export default router;
