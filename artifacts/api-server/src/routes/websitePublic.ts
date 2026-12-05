import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetPublicWebsiteContentResponse,
  GetPublicWebsiteReleaseParams,
  GetPublicWebsiteReleaseResponse,
  ListPublicWebsiteReleasesResponse,
} from "@workspace/api-zod";
import {
  db,
  lyricsTable,
  releasesTable,
  releaseTracksTable,
  songsTable,
  websiteContentTable,
} from "@workspace/db";
import { buildPublicWebsiteSitemap } from "./websiteSitemap";

const router: IRouter = Router();
const PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300";

function publicReleaseCard(release: {
  title: string;
  websiteSlug: string | null;
  websiteDescription: string;
  websiteImageUrl: string | null;
  websiteOrder: number;
  websiteListeningLinks: typeof releasesTable.$inferSelect.websiteListeningLinks;
}) {
  return {
    title: release.title,
    slug: release.websiteSlug!,
    description: release.websiteDescription,
    imageUrl: release.websiteImageUrl,
    websiteOrder: release.websiteOrder,
    listeningLinks: release.websiteListeningLinks,
  };
}

router.get("/public/website/releases", async (_req, res): Promise<void> => {
  res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
  const releases = await db
    .select({
      title: releasesTable.title,
      websiteSlug: releasesTable.websiteSlug,
      websiteDescription: releasesTable.websiteDescription,
      websiteImageUrl: releasesTable.websiteImageUrl,
      websiteOrder: releasesTable.websiteOrder,
      websiteListeningLinks: releasesTable.websiteListeningLinks,
    })
    .from(releasesTable)
    .where(
      and(
        eq(releasesTable.websitePublished, true),
        isNotNull(releasesTable.websiteSlug),
      ),
    )
    .orderBy(
      asc(releasesTable.websiteOrder),
      asc(releasesTable.title),
      asc(releasesTable.id),
    );
  res.json(
    ListPublicWebsiteReleasesResponse.parse(
      releases.map((release) => publicReleaseCard(release)),
    ),
  );
});

router.get("/public/website/sitemap.xml", async (_req, res): Promise<void> => {
  res.set({
    "Cache-Control": PUBLIC_CACHE_CONTROL,
    "Content-Type": "application/xml; charset=utf-8",
  });
  const releases = await db
    .select({ websiteSlug: releasesTable.websiteSlug })
    .from(releasesTable)
    .where(
      and(
        eq(releasesTable.websitePublished, true),
        isNotNull(releasesTable.websiteSlug),
      ),
    )
    .orderBy(
      asc(releasesTable.websiteOrder),
      asc(releasesTable.title),
      asc(releasesTable.id),
    );
  const slugs = releases
    .map((release) => release.websiteSlug)
    .filter((slug): slug is string => slug !== null)
  res.send(buildPublicWebsiteSitemap(slugs));
});

router.get(
  "/public/website/releases/:slug",
  async (req, res): Promise<void> => {
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    const params = GetPublicWebsiteReleaseParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const [release] = await db
      .select({
        title: releasesTable.title,
        websiteSlug: releasesTable.websiteSlug,
        websiteDescription: releasesTable.websiteDescription,
        websiteImageUrl: releasesTable.websiteImageUrl,
        websiteOrder: releasesTable.websiteOrder,
        websiteListeningLinks: releasesTable.websiteListeningLinks,
        id: releasesTable.id,
      })
      .from(releasesTable)
      .where(
        and(
          eq(releasesTable.websitePublished, true),
          eq(releasesTable.websiteSlug, params.data.slug),
        ),
      )
      .limit(1);
    if (!release) {
      res.status(404).json({ error: "Published release not found." });
      return;
    }

    const trackRows = await db
      .select({
        position: releaseTracksTable.position,
        title: songsTable.title,
        lyrics: lyricsTable.content,
        websiteLyricsVisible: releaseTracksTable.websiteLyricsVisible,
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
      .where(eq(releaseTracksTable.releaseId, release.id))
      .orderBy(asc(releaseTracksTable.position));
    res.json(
      GetPublicWebsiteReleaseResponse.parse({
        ...publicReleaseCard(release),
        tracks: trackRows.map((track) => ({
          position: track.position,
          title: track.title,
          lyrics:
            track.websiteLyricsVisible && track.lyrics !== null
              ? track.lyrics
              : null,
        })),
      }),
    );
  },
);

router.get("/public/website/content", async (_req, res): Promise<void> => {
  res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
  const [content] = await db
    .select({
      homeText: websiteContentTable.homeText,
      aboutText: websiteContentTable.aboutText,
      contactText: websiteContentTable.contactText,
      socialLinks: websiteContentTable.socialLinks,
    })
    .from(websiteContentTable)
    .where(eq(websiteContentTable.id, 1))
    .limit(1);
  res.json(
    GetPublicWebsiteContentResponse.parse(
      content ?? {
        homeText: "",
        aboutText: "",
        contactText: "",
        socialLinks: [],
      },
    ),
  );
});

export default router;
