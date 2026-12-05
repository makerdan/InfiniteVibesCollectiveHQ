import assert from "node:assert/strict";
import test from "node:test";
import { buildDriveGroupingSuggestions } from "./driveGrouping.ts";

test("groups sibling parenthetical variants under their shared song title", () => {
  const suggestions = buildDriveGroupingSuggestions([
    { id: "a", name: "Still Got The Drive (Pop Rock Style 02).wav" },
    { id: "b", name: "Still Got The Drive (Pop Rock Style 03).wav" },
    { id: "c", name: "Still Got The Drive (Classic Rock Style).wav" },
  ]);

  assert.deepEqual(
    ["a", "b", "c"].map((id) => suggestions.get(id)?.suggestedTitle),
    ["Still Got The Drive", "Still Got The Drive", "Still Got The Drive"],
  );
  assert.equal(new Set(["a", "b", "c"].map((id) => suggestions.get(id)?.groupKey)).size, 1);
});

test("groups one parenthetical variant when the base title is present", () => {
  const suggestions = buildDriveGroupingSuggestions([
    { id: "a", name: "Sail Away, Through Night and Day.wav" },
    { id: "b", name: "Sail Away, Through Night and Day (Florentina Mix).wav" },
  ]);

  assert.equal(
    suggestions.get("a")?.groupKey,
    suggestions.get("b")?.groupKey,
  );
});

test("keeps a single ambiguous parenthetical title intact", () => {
  const suggestions = buildDriveGroupingSuggestions([
    { id: "a", name: "Maneater (Piano Remix).wav" },
  ]);

  assert.equal(
    suggestions.get("a")?.suggestedTitle,
    "Maneater (Piano Remix)",
  );
});

test("removes numeric duplicate suffixes only when a counterpart is confirmed", () => {
  const confirmed = buildDriveGroupingSuggestions([
    { id: "a", name: "Maneater (Piano Remix).wav" },
    { id: "b", name: "Maneater (Piano Remix) (1).wav" },
  ]);
  assert.equal(
    confirmed.get("a")?.groupKey,
    confirmed.get("b")?.groupKey,
  );
  assert.equal(
    confirmed.get("a")?.suggestedTitle,
    "Maneater (Piano Remix)",
  );

  const unconfirmed = buildDriveGroupingSuggestions([
    { id: "c", name: "Song Title (1).wav" },
  ]);
  assert.equal(unconfirmed.get("c")?.suggestedTitle, "Song Title (1)");
});

test("normalizes case, punctuation, and accents for exact title matches", () => {
  const suggestions = buildDriveGroupingSuggestions([
    { id: "a", name: "Café (Final Edit).wav" },
    { id: "b", name: "CAFÉ.wav" },
  ]);

  assert.equal(
    suggestions.get("a")?.groupKey,
    suggestions.get("b")?.groupKey,
  );
});
