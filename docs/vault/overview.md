# Overview

Status: S1 waves A–E done (2026-12-11). The live local map runs on seed data with no keys. B1 step 1 is done: the 3 `BILT_CHECKOUT_*` vars are in `.env.example` and in Netlify. B1 code (Bilt Checkout function and member context) and S2 wave F (filters, RSVP, crawl mode, tonight banner, profile) are done. B1 step 7 (live staging check) is open. B2 (Bilt UI layer) is done: drops with countdown and claim, Neighbors filter, Crawl Pass, member context in the banner and profile. Wave H added posting and pin expiration. The initial migration passed live D7 verification on Flyer production. The Bilt track is P0 and leads the demo. The plan is [[plan/index]]: read it and only the active sprint file. Wave I added the Supabase backend, admin client and event source types. Wave J verified Supabase and added NYC permits and event normalization. Wave K added String, ingestion and expiry. Production schedules await deployment. Mark each line "(planned)" until its code lands.

## Local setup and build
1. Run `npm install`.
2. Copy `.env.example` to `.env`. Get the values from a teammate over a private channel. The app runs on seed data with no values set.
3. Run `npm run dev` for the app only (http://localhost:5173). Run `npx netlify-cli dev` for the app plus functions (http://localhost:8888). Bilt Checkout needs the second one.
4. Before each commit, run `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test`. `AGENTS.md` has the full verification loop.
5. For the Bilt Member MCP, sign in with your own Bilt account: `claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp`, then `/mcp` in Claude Code.
6. Deploy with [[playbooks/deploy]]. Do not run `netlify env:import` where output is logged (see [[gotchas]]).

## Architecture
- **Web app:** Vite + React + TypeScript + Tailwind, mobile-first. Full-screen MapLibre map with paper-flyer pins and a flyer card.
- **Backend interface:** The app reads all data through `Backend` (`src/lib/backend/types.ts`). `getBackend()` selects Supabase when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set. Otherwise it selects local data.
- **Local backend:** Seed data rebuilt from `now` on each load. It persists only my flyers, RSVPs, name, and the save `night` in `localStorage` under `flyer:local:v1`. A friend RSVPs every 20 s to keep the map alive.
- **Data** — Flyer production has the initial Supabase schema. Wave J seeded production and verified the local app against it. Tables: `users`, `flyers`, `rsvps`, `friendships`, `crawls`, `crawl_stops`.
- **Auth** — Supabase anonymous sign-in plus a display name. Anonymous sign-ins are on in the project.
- **Realtime** — The publication includes `rsvps`, `flyers` and `crawl_stops`. One channel listens to all three tables.
- **API:** Netlify Functions v2 with `config.path`. The app uses `/api/bilt-checkout`. Manual ingestion uses `POST /api/ingest-now` with `x-ingest-secret` matching `INGEST_SECRET`.
- **Jobs** — Netlify runs ingestion hourly and checks expiry every 15 minutes after publication.
- **Ingestion** — NYC permits use GeoSearch for coordinates. Normalization filters events by location and time. Set `STRING_API_KEY` to enable String. `STRING_API_URL` defaults to `https://request.usestring.ai`. String wins duplicate URLs.
- **Bilt Checkout (B1 + B2 done; live staging check open):** `/api/bilt-checkout` creates a staging session server-side and returns Bilt's hosted checkout URL. The app confirms `COMPLETED` after the redirect before it sets an RSVP or joins a crawl. The client secret stays server-side.
- **Bilt Member MCP (UI done in B2):** Production MCP with localhost-only OAuth, so it runs in local demo mode. `get_loyalty_user` and `omnisearch` feed a sanitized `BiltMemberContext` through `localStorage['flyer.bilt']` in dev builds only.

## Key entry points
- `src/main.tsx` — React entry.
- `src/App.tsx` — Map screen. Owns selection, deep link (`?flyer=`), filters, posting, map picking, crawl panel, banners, profile, and toasts.
- `src/state/useFlyerData.ts` — Loads all data, refetches on backend events, ticks `now` every 60 s.
- `src/state/useLocation.ts` — GPS origin with the Midtown fallback.
- `src/components/FlyerMap.tsx`, `FlyerPin.tsx`, `FlyerCard.tsx`, `Avatar.tsx` — Map (walk circle, crawl route layers), pins, card.
- `src/components/{FilterBar,FriendsGoing,CrawlPanel,TonightBanner,ProfileSheet}.tsx` — Filters and count chip, RSVP, crawl mode, banners, streak profile.
- `src/components/PostFlyerSheet.tsx` — Posting form with NYC presets from `src/lib/postWindow.ts`, optional photo and map picker.
- `supabase/migrations/0001_init.sql` — Initial tables, access policies, demo trigger, Realtime publication and image bucket. Applied on 2026-12-11.
- `src/lib/bilt.ts` — `BiltMemberContext` parser (dev-only `localStorage['flyer.bilt']`) and the browser calls to `/api/bilt-checkout`.
- `netlify/functions/bilt-checkout.mts` + `lib/biltCheckout.ts` — Server-side Bilt Checkout: `POST` creates a session, `GET ?sessionId=` returns `{ status }`.
- `src/lib/time.ts` — NYC night rule, active/now/soon checks, time labels.
- `src/lib/{streak,filters,share,pinStyle}.ts` — Pure logic with `node --test` tests.
- `src/lib/backend/` — `Backend` interface, local backend and Supabase backend with photo uploads to `flyer-images`.
- `netlify/functions/lib/supabaseAdmin.ts` — Server-only client using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- `netlify/functions/lib/sources/types.ts` — Shared `RawEvent` and `EventSource` interfaces.
- `netlify/functions/{ingest-events,expire-flyers,ingest-now}.mts` — Scheduled jobs and protected manual ingestion.
- `netlify/functions/lib/jobs.ts` — Concurrent source reads, deduplication by URL and seven-day expiry cutoffs.
- `netlify/functions/lib/sources/{index,string}.ts` — Source registry and optional String search and extraction.
- `netlify/functions/lib/sources/nycPermits.ts` — NYC Open Data client, New York time conversion and GeoSearch lookups.
- `netlify/functions/lib/normalize.ts` — Converts eligible events to web flyers.
- `scripts/seed.ts` — Get approval before running `node --env-file=.env scripts/seed.ts`. Reruns move demo events to the current night.
- `src/data/seed.ts` — Deterministic demo seed. `SEED_USER_IDS` must match the D7 trigger.
- `src/lib/geo.ts` — Map style URL, fallback location, distance math.
- `src/lib/types.ts` — Shared types. They mirror the Postgres schema.
- `scripts/ui-check.mjs` — Headless Chrome UI check when Playwright MCP is locked.
- `netlify.toml` — Build, functions folder, `/api/*` redirect.

## Data flow
1. `useFlyerData` loads users, friends, active flyers, RSVPs, crawls, and my going nights from the backend.
2. The app hides flyers with `ends_at <= now` and re-checks every 60 s.
3. A backend event refetches only its slice. A new friend RSVP or flyer sets `lastEvent`.
4. A scheduled function fetches web events, normalizes them, and upserts them as flyers with `source = 'web'`.
5. Users post flyers with `source = 'user'`. Local photos last until reload.
6. A scheduled function deletes flyers that ended more than 7 days ago.

## Environments
| Environment | Branch | Database | URL |
|---|---|---|---|
| Local | `main` | Local seed data or Supabase with both settings | http://localhost:5173 |
| Production | `main` | Supabase seeded. Waves I and J merged. Deployment unverified. Wave K remains local. | https://flyer-nyc.netlify.app |
