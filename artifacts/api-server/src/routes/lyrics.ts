import { and, desc, eq, max, ne } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateSongLyricBody,
  CreateSongLyricParams,
  CreateSongLyricResponse,
  ListSongLyricsParams,
  ListSongLyricsResponse,
  UpdateSongLyricBody,
  UpdateSongLyricParams,
  UpdateSongLyricResponse,
} from "@workspace/api-zod";
import { db, lyricsTable, songsTable } from "@workspace/db";

const router: IRouter = Router();

function lyricDto(lyric: typeof lyricsTable.$inferSelect) {
  return {
    ...lyric,
    createdAt: lyric.createdAt.toISOString(),
    updatedAt: lyric.updatedAt.toISOString(),
  };
}

async function songExists(songId: number): Promise<boolean> {
  const [song] = await db
    .select({ id: songsTable.id })
    .from(songsTable)
    .where(eq(songsTable.id, songId))
    .limit(1);
  return Boolean(song);
}

router.get(
  "/songs/:songId/lyrics",
  async (req, res): Promise<void> => {
    const params = ListSongLyricsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!(await songExists(params.data.songId))) {
      res.status(404).json({ error: "Song not found." });
      return;
    }
    const rows = await db
      .select()
      .from(lyricsTable)
      .where(eq(lyricsTable.songId, params.data.songId))
      .orderBy(desc(lyricsTable.versionNumber));
    res.json(ListSongLyricsResponse.parse(rows.map(lyricDto)));
  },
);

router.post(
  "/songs/:songId/lyrics",
  async (req, res): Promise<void> => {
    const params = CreateSongLyricParams.safeParse(req.params);
    const parsed = CreateSongLyricBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (!parsed.data.label.trim()) {
      res.status(400).json({ error: "Lyric version name cannot be blank." });
      return;
    }
    if (!(await songExists(params.data.songId))) {
      res.status(404).json({ error: "Song not found." });
      return;
    }

    const isCurrent = parsed.data.isCurrent ?? true;
    const [lyric] = await db.transaction(async (tx) => {
      await tx
        .select({ id: songsTable.id })
        .from(songsTable)
        .where(eq(songsTable.id, params.data.songId))
        .for("update");
      const [latest] = await tx
        .select({ versionNumber: max(lyricsTable.versionNumber) })
        .from(lyricsTable)
        .where(eq(lyricsTable.songId, params.data.songId));
      if (isCurrent) {
        await tx
          .update(lyricsTable)
          .set({ isCurrent: false, updatedAt: new Date() })
          .where(
            and(
              eq(lyricsTable.songId, params.data.songId),
              eq(lyricsTable.isCurrent, true),
            ),
          );
      }
      return tx
        .insert(lyricsTable)
        .values({
          songId: params.data.songId,
          versionNumber: Number(latest?.versionNumber ?? 0) + 1,
          label: parsed.data.label.trim(),
          language: parsed.data.language?.trim() || null,
          content: parsed.data.content,
          explicitFlag: parsed.data.explicitFlag ?? false,
          isCurrent,
        })
        .returning();
    });

    res
      .status(201)
      .json(CreateSongLyricResponse.parse(lyricDto(lyric)));
  },
);

router.patch(
  "/songs/:songId/lyrics/:lyricId",
  async (req, res): Promise<void> => {
    const params = UpdateSongLyricParams.safeParse(req.params);
    const parsed = UpdateSongLyricBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (parsed.data.label !== undefined && !parsed.data.label.trim()) {
      res.status(400).json({ error: "Lyric version name cannot be blank." });
      return;
    }
    if (Object.keys(parsed.data).length === 0) {
      res.status(400).json({ error: "Provide at least one field to update." });
      return;
    }

    const existing = await db
      .select({ id: lyricsTable.id })
      .from(lyricsTable)
      .where(
        and(
          eq(lyricsTable.id, params.data.lyricId),
          eq(lyricsTable.songId, params.data.songId),
        ),
      )
      .limit(1);
    if (!existing.length) {
      res.status(404).json({ error: "Lyric version not found for this song." });
      return;
    }

    const [lyric] = await db.transaction(async (tx) => {
      if (parsed.data.isCurrent === true) {
        await tx
          .update(lyricsTable)
          .set({ isCurrent: false, updatedAt: new Date() })
          .where(
            and(
              eq(lyricsTable.songId, params.data.songId),
              eq(lyricsTable.isCurrent, true),
              ne(lyricsTable.id, params.data.lyricId),
            ),
          );
      }
      return tx
        .update(lyricsTable)
        .set({
          ...(parsed.data.label !== undefined
            ? { label: parsed.data.label.trim() }
            : {}),
          ...(parsed.data.language !== undefined
            ? { language: parsed.data.language?.trim() || null }
            : {}),
          ...(parsed.data.content !== undefined
            ? { content: parsed.data.content }
            : {}),
          ...(parsed.data.explicitFlag !== undefined
            ? { explicitFlag: parsed.data.explicitFlag }
            : {}),
          ...(parsed.data.isCurrent !== undefined
            ? { isCurrent: parsed.data.isCurrent }
            : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(lyricsTable.id, params.data.lyricId),
            eq(lyricsTable.songId, params.data.songId),
          ),
        )
        .returning();
    });
    res.json(UpdateSongLyricResponse.parse(lyricDto(lyric)));
  },
);

export default router;
