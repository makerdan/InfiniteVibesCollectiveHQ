import { createInsertSchema } from "drizzle-zod";
import {
  bigint,
  boolean,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  integer,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const songStatusEnum = pgEnum("song_status", [
  "idea",
  "writing",
  "demo",
  "production",
  "mixing",
  "mastering",
  "approved",
  "released",
]);

export const songsTable = pgTable("songs", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  alternateTitle: text("alternate_title"),
  status: songStatusEnum("status").notNull().default("idea"),
  notes: text("notes"),
  genre: text("genre"),
  mood: text("mood"),
  language: text("language"),
  bpm: integer("bpm"),
  musicalKey: text("musical_key"),
  explicitFlag: boolean("explicit_flag").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const driveAssetsTable = pgTable(
  "drive_assets",
  {
    id: serial("id").primaryKey(),
    driveFileId: text("drive_file_id").notNull(),
    rootFolderId: text("root_folder_id").notNull(),
    parentFolderId: text("parent_folder_id"),
    folderPath: text("folder_path").notNull().default(""),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    kind: text("kind").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    webViewLink: text("web_view_link").notNull(),
    modifiedTime: timestamp("modified_time", { withTimezone: true }),
    suggestedTitle: text("suggested_title").notNull(),
    groupKey: text("group_key").notNull(),
    manualGroupKey: text("manual_group_key"),
    manualGroupTitle: text("manual_group_title"),
    songId: integer("song_id").references(() => songsTable.id, {
      onDelete: "set null",
    }),
    indexedAt: timestamp("indexed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    driveFileIdIdx: uniqueIndex("drive_assets_drive_file_id_idx").on(
      table.driveFileId,
    ),
  }),
);

export const driveIndexRunsTable = pgTable("drive_index_runs", {
  id: serial("id").primaryKey(),
  folderId: text("folder_id").notNull(),
  folderName: text("folder_name").notNull(),
  indexedFiles: integer("indexed_files").notNull(),
  foldersVisited: integer("folders_visited").notNull(),
  totalBytes: bigint("total_bytes", { mode: "number" }).notNull().default(0),
  indexedAt: timestamp("indexed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertSongSchema = createInsertSchema(songsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSong = z.infer<typeof insertSongSchema>;
export type Song = typeof songsTable.$inferSelect;
export type DriveAsset = typeof driveAssetsTable.$inferSelect;
export type DriveIndexRun = typeof driveIndexRunsTable.$inferSelect;
