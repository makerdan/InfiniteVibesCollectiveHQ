# Passing Drive review groups

Pass hides only the chosen suggestion from Review before import. The account's
client-writable display preferences store passed group keys; these never grant
access or change server-side file, song, import or assignment records.
Passing does not delete files. Existing indexed-file browsing remains available.
Undo is offered per pass for 10 seconds after the account save succeeds.
Each Undo temporarily replaces its own suggestion in the review list, preserving
the original ordering. It is not displayed above the list. Expiration removes
that placeholder; Undo restores the suggestion in that position.

## Regression Guard
**Covers:** A failed pass must not hide a group; Undo must restore only the
chosen group; rapid passes must retain separate Undo windows; expiration must
remove only the Undo notice, not restore the hidden suggestion.
**Test location:** `artifacts/infinite-vibes-hq/tests/drive-pass-preference.test.mjs`.
**What it checks:** The production visibility selector uses saved account
preferences; pass and undo preserve unrelated keys/preferences; independent
notices expire after their own deadlines; save rejection leaves visibility intact.
Row-selector tests additionally assert original ordering with multiple passes,
restoration in place, and the final group's Undo remaining available until expiry.

## Delivery

The new hook saves before hiding, serializes writes from its controls, shows
save failures, and extends a failed Undo's window for retry. Its timeout is
cleared when notices change or the page unmounts. Passing a playing group's
files removes them from the audio controller's available list, so existing
playback cleanup stops that track. Expand all operates only on visible groups.
Account metadata failures are reported, not silently replaced by browser storage.

Tests use an in-memory account adapter and controlled timestamps; they do not
verify a live account save or the signed-in rendered interface.

Validation: HQ typecheck and `git diff --check` passed. Twelve tests passed across
the pass-preference, review-expansion and audio-controller test files. The app
started successfully; the logged-out capture could not show the protected UI.
Separate independent verification was not selected.
