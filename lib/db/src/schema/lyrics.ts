import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { songsTable } from "./songs";

export const lyricsTable = pgTable(
  "lyrics",
  {
    id: serial("id").primaryKey(),
    songId: integer("song_id")
      .notNull()
      .references(() => songsTable.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    label: text("label").notNull(),
    language: text("language"),
    content: text("content").notNull().default(""),
    explicitFlag: boolean("explicit_flag").notNull().default(false),
    isCurrent: boolean("is_current").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    songVersionIdx: uniqueIndex("lyrics_song_version_idx").on(
      table.songId,
      table.versionNumber,
    ),
    oneCurrentVersionIdx: uniqueIndex("lyrics_one_current_version_idx")
      .on(table.songId)
      .where(sql`${table.isCurrent} = true`),
    songUpdatedIdx: index("lyrics_song_updated_idx").on(
      table.songId,
      table.updatedAt,
    ),
  }),
);

export const insertLyricSchema = createInsertSchema(lyricsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertLyric = z.infer<typeof insertLyricSchema>;
export type Lyric = typeof lyricsTable.$inferSelect;
