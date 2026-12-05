import { jsonb, pgTable, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export type WebsiteSocialLink = {
  label: string;
  url: string;
};

export const websiteContentTable = pgTable("website_content", {
  id: integer("id").primaryKey().default(1),
  homeText: text("home_text").notNull().default(""),
  aboutText: text("about_text").notNull().default(""),
  contactText: text("contact_text").notNull().default(""),
  socialLinks: jsonb("social_links")
    .$type<WebsiteSocialLink[]>()
    .notNull()
    .default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertWebsiteContentSchema = createInsertSchema(
  websiteContentTable,
).omit({ updatedAt: true });

export type InsertWebsiteContent = z.infer<typeof insertWebsiteContentSchema>;
export type WebsiteContent = typeof websiteContentTable.$inferSelect;
