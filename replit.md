# Infinite Vibes Collective HQ

A private music headquarters for organizing one artist's songs and connecting their creative files from Google Drive.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `HQ_ADMIN_EMAIL`; Clerk keys are managed by Replit

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/infinite-vibes-hq` — React/Vite web app
- `artifacts/api-server/src/routes` — API routes for authentication, songs, lyrics, releases, creative assets, and Drive indexing
- `lib/db/src/schema` — PostgreSQL schema source
- `lib/api-spec/openapi.yaml` — API contract source; run codegen after changes
- `.local/conversation-workspace/files/artist-hq-plan.md` — staged product plan

## Architecture decisions

- The server grants catalog access only to the verified Clerk account matching `HQ_ADMIN_EMAIL`; the address is environment configuration, never source code.
- Google Drive remains the source of originals. The app reads metadata and links catalog records; it never moves, renames, deletes, or copies Drive files.
- Stage 1's Drive index can read only `Infinite Vibes Collective / Tracks (All) / Tracks (All) - WAV Files`. The read-only scan indexed 168 WAVs; conservative filename matching now presents 143 review groups, 19 of which contain multiple files. None are linked to songs yet.
- Stage 2 creative asset links are added one file at a time. The server verifies file metadata and that the file is inside the Infinite Vibes Collective Drive folder; it never downloads or changes the original.
- Keep release and distributor data neutral until the artist chooses a distributor; royalty reporting is the last planned stage.
- The dated distributor comparison and its current unknowns are in `docs/distributor-comparison.md`; no distributor is selected or connected.
- Clerk MFA is configured in Replit's Clerk dashboard, not in application code; enable it before relying on the app for unreleased music.

## Product

Stage 1 provides a private dashboard, editable song catalog, song detail records, and a read-only Google Drive index restricted to the final-music WAV folder. Its scan indexed 168 WAVs and generated 143 conservative review groups; no songs were imported automatically. Stage 2 adds structured song metadata, versioned lyrics, distributor-neutral release records, and a creative-asset library that stores Drive links and file metadata for artwork and video.

## User preferences

- Artist/brand: Infinite Vibes Collective.
- There is one admin.
- The existing archive is in Google Drive and contains roughly 120 songs.
- Distributor choice is still open; remain distributor-neutral until it is decided.
- Royalty reports are the lowest priority.
- No Drive file changes or bulk import without review.

## Gotchas

- Never widen Drive indexing beyond the selected folder path without explicit approval.
- Run `pnpm --filter @workspace/api-spec run codegen` after changing the OpenAPI spec.
- Push database schema changes only to the development database, then run `pnpm run typecheck`.
- The API server is shared by workspace artifacts; do not create a second API service.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
