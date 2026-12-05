import { createInsertSchema } from "drizzle-zod";
import {
  date,
  index,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  uniqueIndex,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { songsTable } from "./songs";

export const releaseTypeEnum = pgEnum("release_type", [
  "single",
  "ep",
  "album",
  "deluxe",
  "compilation",
]);

export const releaseStatusEnum = pgEnum("release_status", [
  "draft",
  "preparing",
  "ready",
  "released",
]);

export type WebsiteListeningLink = {
  platform: string;
  url: string;
};

export const releasesTable = pgTable(
  "releases",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    type: releaseTypeEnum("type").notNull().default("single"),
    status: releaseStatusEnum("status").notNull().default("draft"),
    releaseDate: date("release_date", { mode: "string" }),
    notes: text("notes"),
    websitePublished: boolean("website_published").notNull().default(false),
    websiteSlug: text("website_slug"),
    websiteDescription: text("website_description").notNull().default(""),
    websiteImageUrl: text("website_image_url"),
    websiteListeningLinks: jsonb("website_listening_links")
      .$type<WebsiteListeningLink[]>()
      .notNull()
      .default([]),
    websiteOrder: integer("website_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    statusIdx: index("releases_status_idx").on(table.status),
    updatedIdx: index("releases_updated_idx").on(table.updatedAt),
    websiteOrderIdx: index("releases_website_order_idx").on(
      table.websiteOrder,
      table.id,
    ),
    websiteSlugIdx: uniqueIndex("releases_website_slug_idx").on(
      table.websiteSlug,
    ),
  }),
);

export const releaseTracksTable = pgTable(
  "release_tracks",
  {
    id: serial("id").primaryKey(),
    releaseId: integer("release_id")
      .notNull()
      .references(() => releasesTable.id, { onDelete: "cascade" }),
    songId: integer("song_id")
      .notNull()
      .references(() => songsTable.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    websiteLyricsVisible: boolean("website_lyrics_visible")
      .notNull()
      .default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    releasePositionIdx: uniqueIndex("release_tracks_release_position_idx").on(
      table.releaseId,
      table.position,
    ),
    releaseSongIdx: uniqueIndex("release_tracks_release_song_idx").on(
      table.releaseId,
      table.songId,
    ),
  }),
);

export const insertReleaseSchema = createInsertSchema(releasesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertRelease = z.infer<typeof insertReleaseSchema>;
export type Release = typeof releasesTable.$inferSelect;
