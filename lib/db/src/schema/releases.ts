import { createInsertSchema } from "drizzle-zod";
import {
  date,
  index,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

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

export const releasesTable = pgTable(
  "releases",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    type: releaseTypeEnum("type").notNull().default("single"),
    status: releaseStatusEnum("status").notNull().default("draft"),
    releaseDate: date("release_date", { mode: "string" }),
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
    statusIdx: index("releases_status_idx").on(table.status),
    updatedIdx: index("releases_updated_idx").on(table.updatedAt),
  }),
);

export const insertReleaseSchema = createInsertSchema(releasesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertRelease = z.infer<typeof insertReleaseSchema>;
export type Release = typeof releasesTable.$inferSelect;
