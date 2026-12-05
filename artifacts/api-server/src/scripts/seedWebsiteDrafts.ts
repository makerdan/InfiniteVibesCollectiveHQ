import { readFile } from "node:fs/promises";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  db,
  lyricsTable,
  releasesTable,
  releaseTracksTable,
  songsTable,
  websiteContentTable,
  type WebsiteListeningLink,
  type WebsiteSocialLink,
} from "@workspace/db";
import { pool } from "@workspace/db";

type SeedTrack = {
  title: string;
  lyrics: string;
  listeningLinks: WebsiteListeningLink[];
};

type SeedRelease = {
  title: string;
  slug: string;
  imageUrl: string | null;
  description: string;
  listeningLinks: WebsiteListeningLink[];
  tracks: SeedTrack[];
};

const source = JSON.parse(
  await readFile(new URL("../../scripts/website-seed.json", import.meta.url), "utf8"),
) as { releases: SeedRelease[] };

const homeText =
  "We are a music collective based in the United States, comprising over two dozen members, each bringing expertise in various aspects of the music creation process. Our group includes professional and amateur musicians, songwriters, producers, and audio technicians, all united by a passion for creating music across every genre. We embrace creativity without boundaries—welcome to Infinite Vibes!";

const aboutText = [
  "The Infinite Vibes Collective is a dynamic music collective based in the United States, boasting a diverse group of over two dozen members. This talented ensemble includes musicians, songwriters, producers, and technicians who bring their unique expertise to the table, combining professional skills with a shared passion for creativity.",
  "What sets Infinite Vibes apart is their commitment to making music without boundaries, seamlessly exploring every genre, flavor, and style. From jazz and rock to hip-hop and electronic, their versatility knows no limits. The collective thrives on collaboration, with every track representing the collective effort and ingenuity of the group. As a result, all music is released under the collective's name, symbolizing their unity and shared achievements.",
  'To discover our work, search for "Infinite Vibes Collective".',
  "Infinite Vibes isn't just pushing the envelope in music; they're also pushing the boundaries of technology. Some members are currently experimenting with artificial intelligence to enhance their creative workflows, from generating innovative soundscapes to streamlining production. This forward-thinking approach reflects their ethos of embracing new tools and perspectives to elevate their artistry.",
  "By blending human ingenuity with cutting-edge technology, Infinite Vibes continues to redefine what it means to create music in the modern age. Whether you're looking for soulful melodies or futuristic beats, Infinite Vibes Collective offers a musical journey unlike any other.",
].join("\n\n");

const contactText =
  "We are generally a private group with diverse membership; so it may take some time for us to respond. You can contact us at this email address:\n\ninfinite.vibes.collective@gmail.com";

const socialLinks: WebsiteSocialLink[] = [
  {
    label: "YouTube Music",
    url: "https://music.youtube.com/channel/UCRFh8K-OwkN5c_tnD1VuewQ",
  },
  {
    label: "TikTok",
    url: "https://www.tiktok.com/@infinitevibescollective",
  },
];

function normalizedTitle(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function seedRelease(entry: SeedRelease, order: number) {
  return db.transaction(async (tx) => {
    const allReleases = await tx
      .select()
      .from(releasesTable)
      .orderBy(asc(releasesTable.id));
    let release = allReleases.find(
      (candidate) =>
        candidate.websiteSlug === entry.slug ||
        normalizedTitle(candidate.title) === normalizedTitle(entry.title),
    );
    let created = false;

    if (!release) {
      const [inserted] = await tx
        .insert(releasesTable)
        .values({
          title: entry.title,
          type:
            entry.title === "Kinrowan's Sea Shanties - Volume 01"
              ? "album"
              : "single",
          status: "draft",
          websitePublished: false,
          websiteSlug: entry.slug,
          websiteDescription: entry.description,
          websiteImageUrl: entry.imageUrl,
          websiteListeningLinks: entry.listeningLinks,
          websiteOrder: order,
        })
        .returning();
      release = inserted;
      created = true;
    } else if (!release.websiteSlug) {
      const [updated] = await tx
        .update(releasesTable)
        .set({
          websiteSlug: entry.slug,
          websiteDescription:
            release.websiteDescription || entry.description,
          websiteImageUrl: release.websiteImageUrl ?? entry.imageUrl,
          websiteListeningLinks:
            release.websiteListeningLinks.length > 0
              ? release.websiteListeningLinks
              : entry.listeningLinks,
          websiteOrder: order,
        })
        .where(eq(releasesTable.id, release.id))
        .returning();
      release = updated ?? release;
    }

    const currentTracks = await tx
      .select({
        songId: releaseTracksTable.songId,
        position: releaseTracksTable.position,
      })
      .from(releaseTracksTable)
      .where(eq(releaseTracksTable.releaseId, release.id))
      .orderBy(asc(releaseTracksTable.position));
    const linkedSongs = new Set(currentTracks.map((track) => track.songId));
    let nextPosition =
      currentTracks.reduce((max, track) => Math.max(max, track.position), 0) + 1;

    for (const track of entry.tracks) {
      const normalized = normalizedTitle(track.title);
      const existingSongs = await tx.select().from(songsTable);
      let song = existingSongs.find(
        (candidate) => normalizedTitle(candidate.title) === normalized,
      );
      if (!song) {
        const [insertedSong] = await tx
          .insert(songsTable)
          .values({
            title: track.title,
            status: "released",
          })
          .returning();
        song = insertedSong;
      }

      if (!linkedSongs.has(song.id)) {
        await tx.insert(releaseTracksTable).values({
          releaseId: release.id,
          songId: song.id,
          position: nextPosition,
          websiteLyricsVisible: false,
        });
        linkedSongs.add(song.id);
        nextPosition += 1;
      }

      if (track.lyrics.trim()) {
        const [currentLyric] = await tx
          .select({ id: lyricsTable.id })
          .from(lyricsTable)
          .where(
            and(
              eq(lyricsTable.songId, song.id),
              eq(lyricsTable.isCurrent, true),
            ),
          )
          .limit(1);
        if (!currentLyric) {
          const [latestVersion] = await tx
            .select({ versionNumber: lyricsTable.versionNumber })
            .from(lyricsTable)
            .where(eq(lyricsTable.songId, song.id))
            .orderBy(sql`${lyricsTable.versionNumber} desc`)
            .limit(1);
          await tx.insert(lyricsTable).values({
            songId: song.id,
            versionNumber: (latestVersion?.versionNumber ?? 0) + 1,
            label: "Imported from the live website",
            content: track.lyrics,
            explicitFlag: false,
            isCurrent: true,
          });
        }
      }
    }
    return { created, title: release.title, releaseId: release.id };
  });
}

async function main() {
  let created = 0;
  for (const [index, entry] of source.releases.entries()) {
    const result = await seedRelease(entry, index);
    if (result.created) created += 1;
  }

  await db
    .insert(websiteContentTable)
    .values({
      id: 1,
      homeText,
      aboutText,
      contactText,
      socialLinks,
    })
    .onConflictDoNothing({ target: websiteContentTable.id });

  console.log(
    `Website import finished: ${source.releases.length} entries processed, ${created} releases created; all imported releases remain unpublished.`,
  );
}

try {
  await main();
} finally {
  await pool.end();
}
