import assert from "node:assert/strict";
import test from "node:test";
import { prepareCoverArtCandidates } from "./coverArtIndex.ts";

test("indexes images as unlinked cover-art candidates and skips video files", () => {
  const result = prepareCoverArtCandidates([
    {
      id: "image-1",
      name: "Single Cover.png",
      mimeType: "image/png",
      size: "1200",
      webViewLink: "https://drive.google.com/file/d/image-1/view",
    },
    {
      id: "video-1",
      name: "Music Video.mp4",
      mimeType: "video/mp4",
      size: "5000",
    },
  ]);

  assert.equal(result.candidates.length, 1);
  assert.equal(result.skippedNonImageFiles, 1);
  assert.equal(result.totalBytes, 1200);
  assert.equal(result.candidates[0]?.type, "cover_art_candidate");
  assert.equal(result.candidates[0]?.songId, null);
  assert.equal(result.candidates[0]?.releaseId, null);
});

test("uses a safe Drive link when metadata has no web view link", () => {
  const result = prepareCoverArtCandidates([
    { id: "cover_2", name: "Album.jpg", mimeType: "image/jpeg" },
  ]);

  assert.equal(
    result.candidates[0]?.driveUrl,
    "https://drive.google.com/open?id=cover_2",
  );
  assert.equal(result.candidates[0]?.sizeBytes, null);
});

test("rejects invalid image byte sizes rather than storing bad metadata", () => {
  assert.throws(
    () =>
      prepareCoverArtCandidates([
        {
          id: "image-3",
          name: "Bad size.png",
          mimeType: "image/png",
          size: "-1",
        },
      ]),
    /invalid image file size/,
  );
});
