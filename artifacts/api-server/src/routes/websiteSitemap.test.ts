import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicWebsiteSitemap } from "./websiteSitemap";

test("public sitemap lists core pages and safely encoded release URLs", () => {
  const sitemap = buildPublicWebsiteSitemap([
    "thank-ye-yodeling-man",
    "a&b",
  ]);

  assert.match(sitemap, /<loc>https:\/\/www\.infinitevibescollective\.com\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.infinitevibescollective\.com\/about<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.infinitevibescollective\.com\/collectivemusic<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.infinitevibescollective\.com\/contact<\/loc>/);
  assert.match(
    sitemap,
    /<loc>https:\/\/www\.infinitevibescollective\.com\/collectivemusic\/thank-ye-yodeling-man<\/loc>/,
  );
  assert.match(
    sitemap,
    /<loc>https:\/\/www\.infinitevibescollective\.com\/collectivemusic\/a%26b<\/loc>/,
  );
  assert.doesNotMatch(sitemap, /<loc>[^<]*a&b/);
});
