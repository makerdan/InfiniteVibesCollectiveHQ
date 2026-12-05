# Infinite Vibes Collective HQ — Product & Build Plan (v6)

A private, mobile-friendly web app for Infinite Vibes Collective, run by a single admin. It is the single source of truth for every song, version, lyric, artwork, video, credit, release, and deal, and the place where releases are prepared, approved, and handed off for distribution.

---

## How this plan evolved

| Pass | Focus | What changed |
|---|---|---|
| v1 | Baseline | Dashboard, catalog, release workspace, asset library, search, team access, exports |
| v2 – Structure | Data model and workflows | Defined core records and how they relate; added version lineage, the release pipeline, and statuses |
| v3 – Business depth | Money, rights, and promotion | Added rights and splits, registrations, royalty tracking, distribution hand-off, campaigns, EPK, and analytics |
| v4 – Execution | Making it buildable and safe | Set the MVP cut, storage and file-handling strategy, security, backups, migration, risks, and success metrics |
| v5 – ONCE distribution | Real distributor connection | Documented ONCE (once.app): REST API inside the app for submission, status, webhooks, and royalties; ONCE MCP for agent-assisted release prep |
| v6 – Your setup | Fitted to Infinite Vibes Collective | Single admin; Google Drive import based on the real archive; distributor-neutral design with ONCE as the first candidate; royalties moved to last |

---

## 1. Purpose and principles

**Purpose:** Give the artist one organized, trustworthy home for their catalog and creative work so releases go out complete, correct, and on time.

**Principles**
- **One record, many views.** A song exists once; releases, assets, credits, and campaigns link to it.
- **Approved vs. in-progress is always obvious.** No one should send a demo instead of the master.
- **Nothing gets lost.** Every upload is versioned, nothing is hard-deleted without confirmation, and backups are automatic.
- **Hand-off ready.** Any release can be exported as a complete package for a distributor, label, sync agent, or press contact.
- **Mobile-first for capture, desktop-first for admin.** Lyrics, voice memos, and photos can be added from a phone; metadata and release work are comfortable on a laptop.

**Out of scope for the first build:** public fan site, team accounts, payment processing, royalty reporting, and a full accounting system. Store delivery always goes through a distributor (section 12), never directly to stores.

---

## 2. Users and roles (simplified in v6)

- **One admin (you)** has full access to everything. There are no other accounts in the first build.
- **Share links** (phase 2) let you send a single song, release, or press kit to someone outside the app. Links expire, can be revoked, and can be view-only or streaming-only for unreleased audio.
- **Invited roles** such as collaborator or viewer are a later option. The data model keeps an owner field on every record so roles can be added without rework.

---|---|
| Owner (artist) | Everything, including access control, rights data, and deletion |
| Manager | Everything except changing owner or permanently deleting |
| Collaborator (producer, writer, engineer) | View and upload to songs they are attached to; comment |
| Creative (designer, video director) | Upload and manage artwork/video for assigned releases |
| Viewer (publicist, label contact) | Read-only access to shared releases or press kits |
| Share link (no account) | Time-limited, revocable access to a single package |

Rights, splits, and financial data are visible to Owner and Manager only by default.

---

## 3. Core data model (added in v2)

- **Song** — the composition: title, alternate titles, writers, lyrics, language, genre, mood, BPM, key, ISWC, notes.
- **Recording** — a specific recording of a song: version type (demo, rough mix, mix, master, instrumental, a cappella, clean, radio edit, live, remix, sped-up), ISRC, duration, engineer/producer credits, approval status.
- **Version lineage** — each recording keeps its history (Mix v1 → v2 → Final master) with who uploaded it, when, and why.
- **Lyrics** — versioned text per song, with explicit-content flags, translations, and time-synced lyrics (LRC) when available.
- **Release** — single, EP, album, deluxe, or remix pack: title, type, UPC, label, release date, territories, tracklist (ordered recordings), artwork, credits, genre, copyright lines (℗ and ©).
- **Asset** — any file: audio, stems, cover art, alternate art, photos, music videos, visualizers, Canvas loops, lyric videos, press PDFs, contracts. Each asset links to songs, releases, or campaigns.
- **Person** — collaborators and contacts with roles, PRO affiliation, IPI number, publisher, and contact info.
- **Credit** — person + role + recording/song (writer, producer, featured artist, mix engineer, mastering engineer, musician, and others).
- **Split** — percentage ownership per person for composition and master, with agreement status.
- **Campaign** — release promotion plan with dates, deliverables, channels, and results.
- **Task** — assigned work with due date and link to a song, release, or campaign.

---

## 4. Feature areas

### 4.1 Dashboard
- Next release countdown with checklist completion percentage.
- Open tasks by due date.
- Items needing approval (mixes, artwork, video cuts).
- Recently added or changed files.
- Warnings: missing ISRC, unsigned split sheet, artwork below spec, missing credits.

### 4.2 Song catalog
- Grid and list views with filters for status, era/album, collaborator, mood, key, BPM, and release state.
- Song page: lyrics, every recording and version, credits, splits, linked releases, assets, notes, and activity history.
- Status pipeline: **Idea → Writing → Demo → Production → Mixing → Mastering → Approved → Released**.
- Built-in audio player with version comparison (switch between Mix v2 and v3 at the same timestamp).
- Timestamped comments on audio ("vocal too loud at 1:42").

### 4.3 Lyrics
- Rich editor with sections (verse, chorus, bridge), revision history, and side-by-side compare.
- Full-text search across all lyrics.
- Explicit-content flag and a clean-version tracker.
- Printable lyric sheets and lyric export for distributors and lyric sites.

### 4.4 Asset repository
- Drag-and-drop and mobile uploads, with large-file resumable uploads.
- Previews: audio waveform player, image viewer, video player, PDF viewer.
- Automatic metadata capture: file type, size, duration, resolution, sample rate, bit depth, checksum.
- **Spec checks:** cover art at least 3000×3000 px, square, RGB, JPG/PNG; audio WAV/FLAC at 16- or 24-bit, 44.1 kHz or higher; video resolution and format flags.
- "Approved" badge and a single designated final master and final artwork per release.
- Collections: Press photos, Era 1 visuals, Live footage, Behind the scenes.

### 4.5 Music videos and visual content
- Video projects with treatment, shot list, director and crew, budget notes, cuts (rough, fine, final), thumbnails, and captions.
- Short-form clips for social, vertical edits, Spotify Canvas, and visualizers, each linked to its song.
- Upload status tracking for YouTube and other platforms (manually recorded at first).

### 4.6 Release workspace (expanded in v2)
- Release builder: choose recordings, order tracks, attach artwork, set metadata.
- **Pre-release checklist** that blocks "Ready for distribution" until complete:
  - final masters approved
  - artwork passes spec
  - ISRC/UPC assigned
  - credits and splits complete
  - lyrics and explicit flags set
  - release date set, with recommended lead time of at least 3–4 weeks for editorial pitching
- Timeline with milestones: master delivery, artwork lock, distributor upload, pitch deadline, pre-save launch, release day, post-release.
- Approval steps with named approvers and history.

### 4.7 Rights, credits, and registrations (added in v3)
- Split sheets per song with percentages, signatures/approval status, and a downloadable PDF.
- Registration tracker per song: PRO (ASCAP/BMI/etc.), publishing administrator, The MLC, SoundExchange, Content ID, and lyric services. Each shows Not started → Submitted → Confirmed.
- Contracts and agreements stored as private assets linked to songs, releases, and people.
- Alerts for incomplete splits or unregistered released songs.

### 4.8 Distribution (added in v3, connected to ONCE in v5)
- **Primary path: submit to ONCE from the release workspace.** The app maps the release to ONCE's release schema, sends approved assets, shows a price quote, and submits only after the Owner confirms. Details in section 12.
- **Fallback path:** one-click distribution package (masters, artwork, metadata CSV/PDF, lyrics, credits, explicit flags) for a label or any other distributor.
- Store selection per release (Spotify, Apple Music, YouTube Music, TikTok, Amazon, Tidal, and others ONCE lists).
- Post-release record of per-store status, store links, and the final UPC and ISRCs, filled in automatically from ONCE.

### 4.9 Promotion and campaigns (added in v3)
- Campaign plan per release: content calendar, assets per channel, pitch notes, press list, and playlist targets.
- **EPK / press kit page:** bio, approved photos, latest releases, videos, and contact info, shared through a revocable link.
- Content tracker: each social post or clip linked to its song and asset.

### 4.10 Royalties and analytics (added in v3)
- Pull royalties and daily streams from ONCE's reporting endpoints automatically; import CSV statements from any other sources.
- Per-song and per-release earnings and streams over time.
- Split-based earnings estimates per collaborator, clearly labeled as estimates.
- This is reporting only; payments and tax handling stay outside the app.

### 4.11 Search and organization
- Global search across songs, lyrics, people, releases, assets, and notes.
- Tags, eras, and smart collections (for example "Approved but unreleased" or "Missing credits").

### 4.12 Collaboration and sharing
- Comments and @mentions on songs, recordings, assets, and releases.
- Notifications for approvals, task assignments, and deadlines.
- Expiring, revocable, optionally password-protected share links, with watermarking or streaming-only access for unreleased audio.

---

## 5. Execution plan (added in v4)

### MVP — first usable version
Goal: the Infinite Vibes Collective catalog is imported from Google Drive and one real release can be prepared end to end.

1. Single-admin sign-in with two-factor authentication.
2. Google Drive import of the Infinite Vibes Collective folder, with a review screen that groups files into songs (section 13).
3. Song catalog with lyrics, recordings, version history, and status pipeline.
4. Asset uploads with previews, approval badges, and basic spec checks.
5. Release builder with tracklist, metadata, artwork, and pre-release checklist.
6. Credits and split percentages.
7. Global search.
8. Distribution package export.
9. Automated database and file backups.
10. Distributor-neutral release record, so the chosen distributor can be connected later without restructuring.

### Phase 2 — collaboration and rights
- Timestamped audio comments and version comparison.
- Approval workflows and notifications.
- Registration tracker and split sheet PDFs.
- Expiring share links.
- Music video and lyric video projects.
- **Connect the chosen distributor** (ONCE or another): draft sync, quote, confirmed submission, live status, and automatic UPC/ISRC capture.

### Phase 3 — promotion
- Campaign planner and content calendar.
- EPK page.
- Agent-assisted release prep (ONCE MCP, if ONCE is chosen).
- Optional: calendar sync, invited collaborator roles.

### Phase 4 — royalties (lowest priority)
- Stream analytics and royalty reports from the chosen distributor, plus CSV import for other sources.
- Split-based earnings estimates.

---

## 6. Technical approach (added in v4)

- **App:** React web app with an API backend and Postgres database, hosted as a Replit project with a private live URL.
- **Files:** object storage for audio, video, and images. Large files use resumable chunked uploads. Thumbnails, waveforms, and low-bitrate preview audio are generated after upload, while originals stay untouched.
- **Video:** store originals and serve compressed previews. If the video library grows large, move playback to a dedicated video host.
- **Auth:** single admin login with two-factor authentication; every request and file download is checked on the server.
- **Storage strategy (v6):** Google Drive stays the archive. The app indexes every Drive file (name, type, size, link, song match) without copying it, and copies only **approved** masters, cover art, and lyric videos into app storage. This keeps app storage near 5–15 GB instead of about 100 GB, and nothing in Drive is moved or deleted.
- **Integrity:** checksums on upload to detect duplicates and corrupted files.
- **Deletion:** soft delete with a 30-day trash; permanent deletion is Owner-only.
- **Backups:** daily database backups and object-storage versioning; quarterly restore test.
- **Audit log:** who uploaded, approved, changed, downloaded, or shared what, and when.

---

## 7. Migration plan (rewritten in v6)

Source: the **Infinite Vibes Collective** folder in Google Drive (details in section 13).

1. **Connect Google Drive read-only** and index the Infinite Vibes Collective folder only. Nothing outside it is read.
2. **Import lyrics** from the two lyric Google Docs and split them into one lyric record per song title.
3. **Pilot with about 10 songs**, starting with the songs in "Tracks (All) - WAV Files (Mastered)", to test how versions, remixes, and covers group together.
4. **Group the remaining files into about 120 songs.** The app suggests a song for each file from its name and folder, and you confirm in a review screen. Filename tags such as Remastered, Remix, Instrumental, Cover, and In Progress set the version type.
5. **Mark approved versions**: one approved master per recording and one cover per release.
6. **Link lyric videos and website images** to their songs.
7. **Fill gaps** using the missing-data warnings: credits, release dates, and any existing ISRC/UPC codes.
8. Drive remains untouched. The app never moves, renames, or deletes Drive files.

---

## 8. Security and privacy (added in v4)

- Unreleased music is the highest-risk data: private by default, signed short-lived download URLs, and no public file links.
- Only the admin account exists; two-factor sign-in is required.
- Google Drive access is read-only and limited to the Infinite Vibes Collective folder.
- Share links can be revoked immediately.
- The audit log can show who downloaded a leaked file.

---

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Storage costs grow quickly with video and stems | Previews for browsing, originals on demand, and storage usage on the dashboard |
| Migration stalls because the old archive is messy | Pilot first, bulk matching tool, and missing-data warnings rather than requiring completeness up front |
| Wrong file sent to distributor | Single approved master per track, a blocking checklist, and package exports built only from approved assets |
| Leak of unreleased music | Private storage, expiring links, watermarking/streaming-only shares, and audit log |
| Scope creep into a full label system | Phase gates; accounting, payments, and fan-facing features remain out of scope |
| Distributor requirements change | Read the distributor's rules live (ONCE publishes them as an API) instead of hard-coding them |
| Covers and remixes of other artists' songs | Track a license/permission field on every cover and remix; the release checklist blocks release until it's recorded |
| AI-generation disclosure | Record how each track was made; distributors (including ONCE) require disclosure and may price AI tracks differently |
| Archive is about 1,900 audio files for about 120 songs | Suggested grouping plus a review screen, piloted on 10 songs first |
| Accidental or duplicate paid submission | Owner confirmation, quote before submit, ONCE's built-in duplicate protection, and submission logged in the audit trail |
| ONCE is in beta and its API may change | Isolate all ONCE calls in one service module, pin to /v1, and keep the export package as a fallback |
| ONCE rejects a release | Run ONCE's release check on the draft first and show findings in the checklist before submitting |

---

## 10. Success measures

- A song's latest approved master, lyrics, and artwork can be found in under 30 seconds.
- All ~120 songs exist in the catalog, each linked to its Drive files and lyrics.
- Every song has exactly one approved master or is clearly marked unfinished.
- One real release goes from tracklist to distribution package without leaving the app.
- Zero incorrect files sent to a distributor after adoption.
- You find files through the app instead of browsing Drive folders.

---

## 11. Decisions

**Settled (v6)**
1. Artist: **Infinite Vibes Collective**.
2. Access: **one admin only**.
3. Files: **Google Drive**, Infinite Vibes Collective folder.
4. Distributor: **still exploring**. The app is built distributor-neutral, and the connection is in phase 2.
5. Archive: **about 120 songs**.
6. Royalty reports: **lowest priority**, moved to phase 4.

**Still open**
7. Which distributor. Selection criteria are in section 12.
8. Approve every paid submission individually (recommended: yes, once a distributor is connected).
9. Whether app storage holds only approved files (recommended) or a full copy of the archive.

---

## 12. Distribution (distributor-neutral since v6)

The app keeps one distributor-neutral release record and connects to a distributor through a small adapter: `check account`, `load rules`, `upload assets`, `save draft`, `quote`, `submit`, `get status`, and `get reports`. Until a distributor is picked, the export package covers distribution.

### Criteria for choosing
| Criterion | Why it matters for Infinite Vibes Collective |
|---|---|
| Pricing model (per song vs yearly subscription) and royalty cut | About 120 songs, so per-song costs and yearly fees add up differently |
| Policy on AI-assisted music and how it's disclosed or priced | Needed if any tracks were made with AI tools |
| Cover song licensing (mechanical licenses) and remix permissions | The archive contains covers and remixes of other artists' songs |
| API or MCP access | Decides whether submission and status can be automated or stays manual export |
| Store coverage, YouTube Content ID, and lyric delivery | Lyric videos and lyrics are a large part of the catalog |
| Takedowns and edits after release | Many tracks have multiple remasters |

### Candidate 1: ONCE (documented in v5)
ONCE is the first candidate because it has both a REST API and an MCP server. The integration details below apply if it is chosen.

## 12a. ONCE distribution integration (added in v5)

ONCE (once.app) is a pay-per-song distributor: 1 credit ($1) per human song and 2 credits per AI-detected song, paid once at first distribution. It takes no royalty cut and charges no yearly fee. It offers two connection surfaces backed by the same platform, billing, and validation. Both public endpoints responded live when this plan was written (Dec 4, 2026), and ONCE is still labeled beta.

### Which surface does what

| Surface | Use in this project | Why |
|---|---|---|
| **REST API** (`https://once.app/v1`, OpenAPI 3.1 spec) | The app's backend: drafts, quotes, submission, status, webhooks, royalties, analytics | Built for apps and backends, supports webhooks and a Personal Access Token |
| **MCP server** (`https://beta.once.app/api/mcp`, Streamable HTTP, OAuth sign-in) | Agent-assisted work: an AI assistant checks metadata rules, drafts a release, runs AI/rights checks, and reports performance | Gives assistants tool discovery and handles sign-in; same capabilities as REST |

The app itself should use **REST only**. MCP is an optional layer for asking an assistant to prepare or review a release; it must never be the only place a release is recorded.

### Authentication
- **Phase 1:** one ONCE **Personal Access Token** (`once_pat_…`, scope `once:mcp`) created in ONCE under Account → Developer, stored as a server-side secret. It has full account access, so it never reaches the browser.
- Set a token expiration (e.g. 1 year) and add a reminder before it expires. Revoking it in ONCE cuts access immediately.
- **Later (only if needed):** OAuth 2.1 PKCE so the artist signs in to ONCE from the app instead of pasting a token. Partner server-to-server provisioning is not needed for a single artist.

### Data mapping (HQ → ONCE)

| HQ record | ONCE field |
|---|---|
| Release title, type, date, genre/sub-genre | `release.title`, `release_date`, `genre`, `sub_genre` |
| Artist + Spotify/Apple profile links | `primary_artist_name`, `spotify_artist_url`, `apple_music_artist_url` (or `primary_artists[]` for collaborations) |
| Label, ℗ and © lines | `label`, `pline_year/owner`, `cline_year/owner` |
| Store selection | `distribution_store_ids` (IDs from `/v1/distribution-stores`; `null` = all stores) |
| Approved cover art | `cover_art_file_url` (from upload) |
| Approved master per track | `tracks[].audio_file_url` |
| Writers, producers, engineers, featured artists | `tracks[].writers`, `contributors[]` with roles |
| Explicit flag, language, preview start | `explicit_flag`, `language`, `preview_start_seconds` |
| Remix / version | `title_version` + `Remixer` contributor (not `track_type: remix`) |
| Non-Latin titles | `language_and_script_code`, `title_locals`, `artist_locals` |
| UPC / ISRC | Captured from the `release.approved` webhook after approval |

### Release flow inside the HQ
1. **Connect and check** — `GET /v1/me` and `/v1/me/credits` confirm the token and show the credit balance in Settings.
2. **Load rules** — fetch `/v1/metadata-rules`, `/v1/release-schema`, and `/v1/distribution-stores` and use them to drive the release checklist, so ONCE policy problems (generic artist names, title casing, writers, AI disclosure, covers) appear before submission.
3. **Upload approved assets** — use `POST /v1/files/from-url` with a short-lived signed URL from the HQ's private storage. There's no size limit and nothing passes through the browser. Use chunked `/v1/uploads` only if signed URLs aren't possible.
4. **Sync a draft** — `POST /v1/drafts` (`mode: "delta"`, store the returned `releaseId`) so ONCE's release check runs and its findings show in the HQ checklist.
5. **Optional checks** — `/v1/audio/ai-detection` (sets billing class) and `/v1/audio/acr-check` (registry matches) on each master.
6. **Quote** — `POST /v1/releases/quote`. Show total credits, dollar cost, balance, and any blockers. The submit button is enabled only when ONCE reports `submittable` and `balance.covered`; never estimate cost client-side.
7. **Owner confirmation** — a confirm screen showing the price, stores, release date, and tracklist. Credits are debited only at this step.
8. **Submit** — `POST /v1/releases` with the stored `release_id`. ONCE de-duplicates repeat sends within a minute and returns `409 duplicate_submission` later. Show that as "already submitted", not as an error.
9. **Track delivery** — register a webhook (`POST /v1/webhooks`) for `release.status_changed` and `release.approved`; verify the signing secret on every request. Use `/v1/releases/:id/status` and `/job` for on-demand checks and to diagnose stuck releases.
10. **Close the loop** — on `release.approved`, save the final UPC, ISRCs, store links, and artist profile IDs to the release and its recordings, then mark the release **Released**.

### Credits
- Show balance and pricing (`/v1/pricing`) in Settings.
- **Buying credits stays manual in phase 1.** The app can open a ONCE Stripe checkout (`POST /v1/credits/checkout`) only when the Owner presses Buy. Auto-reload stays off unless the Owner turns it on.

### Reporting
- **Streams:** `/v1/analytics/summary` and `/v1/releases/:id/analytics` (daily, per store, per track) feed the dashboard and song pages.
- **Royalties:** `/v1/royalties/summary` and `/lines` (by month, release, track, store, territory). These may return `403 royalty_exports_not_enabled` until ONCE enables them for the account, so the UI should show "not available yet" rather than zero.
- Split-based collaborator estimates use `amountDueUsd` and must state that payout fees and currency conversion can reduce what's received.

### Agent-assisted mode (ONCE MCP)
- Connect the ONCE MCP server to an AI assistant (Replit Agent custom MCP, Claude, ChatGPT, or Cursor) using the endpoint above. Sign-in uses the artist's ONCE account.
- Good uses: "check this release against ONCE's metadata rules", "generate three cover art options", "summarize last month's streams by store".
- Required guardrails: the assistant must read `mcp://docs/metadata-rules-hitlist` first. It may draft and check but **must not call `submit_release`, `create_credit_checkout_session`, or `set_autoreload` without the Owner's explicit approval.** Anything submitted through MCP must be pulled back into the HQ through `GET /v1/releases`.

### Engineering notes
- Put every ONCE call in one server-side module with typed requests generated from `/v1/openapi.json`.
- Handle ONCE's error envelope (`type`, `code`, `message`): retry `429` using `Retry-After` and `502` with backoff; show `422` validation findings in the checklist.
- Log every paid action (quote, submit, credit purchase) in the audit log with the user and amount.
- Use a separate test ONCE account or draft-only mode during development so building and testing never debits real credits.

### ONCE-specific success checks
- The ONCE connection shows the real account and credit balance.
- A release draft syncs to ONCE and its release-check findings appear in the HQ checklist.
- A quote matches what ONCE charges, and submission cannot happen without Owner confirmation.
- After approval, UPC, ISRCs, and store links appear on the release automatically.
- Streams for a released title display on its song page.

### Open questions for ONCE
- Whether a dedicated sandbox or test mode exists for submissions. Not found in the docs; ask tech@once.app before testing paid submissions.
- Whether takedowns and post-release edits are available through the API. The docs list them under the user guide, not as REST endpoints.


---

## 13. Google Drive archive snapshot (added in v6)

Read-only scan of the **Infinite Vibes Collective** Drive folder on Dec 4, 2026. File counts include every version, remix, and export, not unique songs.

| Content | Files | Size |
|---|---|---|
| Audio (WAV 1,686 / MP3 204) | 1,890 | ~78 GB |
| Video (mostly MP4, in Lyric Videos and Tracks) | ~456 | ~19 GB |
| Images (Website Images and lyric video stills) | ~766 | ~1.2 GB |
| Lyrics (Google Docs) | 2 | — |
| Subfolders | 200 | — |

**Folder layout**
- **Tracks (All)** — Downloaded Workspaces (09.03.2026) holds most of the audio, about 1,445 files and 65 GB in 91 project folders. Also contains Tracks (All) - WAV Files (168 files), Tracks (All) - WAV Files (Mastered) (5 files), Tracks in Progress (96 files), song cover video folders, and TrackDuel.Audio tests.
- **Lyric Videos** — 48 subfolders, about 437 videos.
- **Website Images** — about 500 images.
- Lyrics are in two docs: "Track Lyrics (Only Lyrics)" and "Track Lyrics (All)".

**What this means for the build**
- About 16 audio files per song on average, so grouping versions into songs is the main migration task.
- Filenames carry useful tags: about 309 remastered, 176 remix, 95 cover, 42 instrumental, and 57 in progress or to edit. Many end in long ID suffixes that the importer should strip when suggesting song titles.
- Only a handful of files are in the Mastered folder, so most songs will need an approved master chosen during review.
- "Downloaded Workspaces (12.30.2025)" is empty and can be ignored.
