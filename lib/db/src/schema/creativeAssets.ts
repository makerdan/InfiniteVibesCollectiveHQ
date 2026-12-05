import { createInsertSchema } from "drizzle-zod";
import { index, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, integer, bigint } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { releasesTable } from "./releases";
import { songsTable } from "./songs";

export const creativeAssetTypeEnum = pgEnum("creative_asset_type", [
  "song_artwork",
  "album_artwork",
  "cover_art_candidate",
  "press_photo",
  "music_video",
  "lyric_video",
  "visualizer",
  "live_video",
  "promo_video",
  "other",
]);

export const creativeAssetStatusEnum = pgEnum("creative_asset_status", [
  "working",
  "approved",
  "archived",
]);

export const creativeAssetsTable = pgTable(
  "creative_assets",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    type: creativeAssetTypeEnum("type").notNull(),
    status: creativeAssetStatusEnum("status").notNull().default("working"),
    driveUrl: text("drive_url").notNull(),
    driveFileId: text("drive_file_id").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    songId: integer("song_id").references(() => songsTable.id, {
      onDelete: "set null",
    }),
    releaseId: integer("release_id").references(() => releasesTable.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    driveFileIdx: uniqueIndex("creative_assets_drive_file_idx").on(
      table.driveFileId,
    ),
    songIdx: index("creative_assets_song_idx").on(table.songId),
    releaseIdx: index("creative_assets_release_idx").on(table.releaseId),
    typeStatusIdx: index("creative_assets_type_status_idx").on(
      table.type,
      table.status,
    ),
  }),
);

export const insertCreativeAssetSchema = createInsertSchema(
  creativeAssetsTable,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertCreativeAsset = z.infer<typeof insertCreativeAssetSchema>;
export type CreativeAsset = typeof creativeAssetsTable.$inferSelect;
