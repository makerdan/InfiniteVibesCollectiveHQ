# Infinite Vibes Collective

The public Infinite Vibes Collective website and private music headquarters live in this project.

- `/` — public website with Home, Collective Music, About, and Contact pages. Keep it publicly accessible; it must not load Clerk or call private HQ APIs.
- `/hq` — private music headquarters for organizing songs, releases, and creative files. Sign-in, account creation, and all HQ navigation stay under this path.

## Run & Operate

- `pnpm --filter @workspace/infinite-vibes-website run dev` — run the public website
- `pnpm --filter @workspace/infinite-vibes-hq run dev` — run the private HQ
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
- `artifacts/infinite-vibes-website` — public React/Vite website
- `artifacts/api-server/src/routes` — API routes for authentication, songs, lyrics, releases, creative assets, and Drive indexing
- `lib/db/src/schema` — PostgreSQL schema source
- `lib/api-spec/openapi.yaml` — API contract source; run codegen after changes
- `.local/conversation-workspace/files/artist-hq-plan.md` — staged product plan

## Custom skills

- Project-authored custom skills are canonically maintained in `.agents/skills/<skill-id>/`.
- Platform-managed and runtime skill definitions, including copies under `.local/skills/` and `.local/custom_skills/`, are separate from the canonical project sources. Do not treat them as authoritative or change them when editing a project-authored skill unless a task explicitly asks for it.

## Architecture decisions

- The server grants catalog access only to the verified Clerk account matching `HQ_ADMIN_EMAIL`; the address is environment configuration, never source code.
- Google Drive remains the source of originals. The app reads metadata, links catalog records, and streams private audio previews; it never moves, renames, deletes, or stores copies of Drive files.
- Drive indexing is limited to two exact sources: `Infinite Vibes Collective / Tracks (All) / Tracks (All) - WAV Files` for audio, and `Infinite Vibes Collective / Website Images / Tracks Cover Art` for images only.
- The WAV scan indexed 168 files and produced 143 review groups, 19 of which contain multiple files. None are linked to songs yet.
- The cover-art scan indexed 199 images as unlinked review candidates and skipped one MP4. Creative assets now has a review queue for the working candidates; artwork classification, links, and archiving happen only after an explicit admin action. Music videos must be linked individually; the server verifies each file is inside the Infinite Vibes Collective Drive folder and never downloads or changes originals.
- Keep release and distributor data neutral until the artist chooses a distributor; royalty reporting is the last planned stage.
- The dated distributor comparison and its current unknowns are in `docs/distributor-comparison.md`; no distributor is selected or connected.
- Follow `docs/website-domain-move.md` when moving InfiniteVibesCollective.com from Squarespace to Replit.
- Clerk MFA is configured in Replit's Clerk dashboard, not in application code; enable it before relying on the app for unreleased music.

## Product

Stage 1 provides a private dashboard, editable song catalog, song detail records, and a read-only Google Drive index for the approved WAV folder. Its scan indexed 168 WAVs and generated 143 conservative review groups; no songs were imported automatically. Stage 2 adds structured song metadata, versioned lyrics, distributor-neutral release records, and a creative-asset library. The approved cover-art folder contains 199 unlinked image candidates; music videos remain individual links.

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
