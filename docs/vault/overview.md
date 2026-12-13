# Overview

Flyer combines a live NYC event map, social planning and creator tools. Production imports NYC permits and String results. See the [demo walkthrough](playbooks/rehearse.md) and [[plan/index]] for release status.

## Local setup and build
1. Use Node 22.18+ and run `npm install`.
2. Copy `.env.example` to `.env`. Get the values from a teammate over a private channel. The app runs on seed data with no values set.
3. Run `npm run dev` for the app only (http://localhost:5173). Run `npx netlify-cli dev` for the app plus functions (http://localhost:8888). Live Bilt staging Checkout needs Netlify Functions.
4. Before each commit, run `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test`. `AGENTS.md` has the full verification loop.
5. Follow the [local Bilt demo](../../README.md#run-the-bilt-demo-locally) to load a sanitized member snapshot on port 8888.
6. Deploy with [[playbooks/deploy]]. Do not run `netlify env:import` where output is logged (see [[gotchas]]).

## Architecture
- **Web app:** Vite + React + TypeScript + Tailwind, mobile-first. Full-screen MapLibre map with paper-flyer pins and a flyer card.
- **Backend interface:** The app reads all data through `Backend` (`src/lib/backend/types.ts`). `getBackend()` selects Supabase when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set. Otherwise it selects local data.
- **Local backend:** Seed data rebuilt from `now` on each load. It persists only my flyers, RSVPs, name, and the save `night` in `localStorage` under `flyer:local:v1`. A friend RSVPs every 20 s to keep the map alive.
- **Data** — Flyer production has migrations 0001, 0002, 0004 and 0005. Wave J seeded production and verified the local app against it. Core tables include `users`, `flyers`, `rsvps`, `friendships`, `crawls` and `crawl_stops`.
- **Auth** — Guests browse without signup. Email signup and login unlock writes. Existing Supabase sessions, including anonymous ones, persist. Two admin-tagged Supabase accounts use normal login and logout with browser-local scripted activity and a fixed 7 pm ET clock. The legacy links select the same fixtures without changing Supabase sessions.
- **Realtime** — The publication includes `rsvps`, `flyers` and `crawl_stops`. One channel listens to all three tables.
- **API:** Netlify Functions v2 with `config.path`. The app uses `/api/bilt-checkout`. Manual ingestion uses `POST /api/ingest-now` with `x-ingest-secret` matching `INGEST_SECRET`.
- **Vinyl Club NYC** — Sign in with a regular Supabase account to see the offer. `GET /api/whop-club` verifies access. POST opens or reopens checkout for a live $5 subscription every 30 days. `POST /api/whop-webhook` associates signed payments with private orders.
  - Netlify production uses `WHOP_API_KEY` and `WHOP_WEBHOOK_SECRET`. Never expose these in Vite. Migration 0004 creates `whop_orders`. Migration 0005 limits each user to one pending order.
- **Jobs** — Netlify runs ingestion hourly and checks expiry every 15 minutes. `renew-demo` runs daily at 05:00 UTC.
- **Ingestion** — NYC permits use GeoSearch for coordinates. Normalization filters events by location and time. Set `STRING_API_KEY` to enable String. `STRING_API_URL` defaults to `https://request.usestring.ai`. String wins duplicate URLs.
- **Bilt Checkout** — Flyer simulates payment by default. Outside rehearsal, `?checkout=live` enables the staging redirect in that tab. Both guest sessions opened in staging. A separate staging password prompt blocked payment and live returns. `/api/bilt-checkout` creates a staging session server-side and returns Bilt's hosted checkout URL. The app checks the item and confirms `COMPLETED` after the redirect before it sets an RSVP or joins a crawl. The client secret stays server-side.
- **Bilt Member MCP (verified locally):** Production MCP with localhost-only OAuth, so it runs in local demo mode. `get_loyalty_user` and `omnisearch` feed a sanitized `BiltMemberContext` through `localStorage['flyer.bilt']` in dev builds only.

## Key entry points
- Wave R adds `src/lib/{inviteLinks,referralRewards,localInvites}.ts` and `src/lib/backend/referrals.ts`. The backend methods are lazy. Wave S added InvitePanel, useReferrals and sponsored discovery.
- Profile renders `src/components/RewardsWallet.tsx`. It scores the caller’s current referral summaries separately from Bilt and drops events seven days after they end.
- `supabase/migrations/0002_referrals.sql` defines private invitation records and authenticated RPCs. Applied in Wave S after dry run. Verified role grants.
- `src/components/FriendsSheet.tsx` lists friends’ active posts and Going plans. `src/state/useBookmarks.ts` stores device bookmarks for FlyerCard and ProfileSheet independently of RSVPs.
- `src/components/DiscoveryControls.tsx` filters visible flyers by text, neighborhood and vibe. `ForYou.tsx` ranks three filtered picks using `src/lib/recommendations.ts`.
- `src/main.tsx` — React entry.
- `src/App.tsx` — Map screen. Owns selection, deep link (`?flyer=`), filters, posting, map picking, crawl panel, banners, profile, and toasts.
- `src/state/useFlyerData.ts` — Loads all data, refetches on backend events, ticks `now` every 60 s.
- `src/state/useLocation.ts` — GPS origin with the Midtown fallback.
- `src/components/FlyerMap.tsx`, `FlyerPin.tsx`, `FlyerCard.tsx`, `Avatar.tsx` — Map, stacked pins with category icons, PinChooser and event card with neighborhood offers.
- `src/components/{FilterBar,FriendsGoing,CrawlPanel,TonightBanner,ProfileSheet}.tsx` — Filters and count chip, RSVP, crawl mode, banners, profile streak and neighborhood stamps.
- `src/components/PostFlyerSheet.tsx` — Posting form with NYC presets from `src/lib/postWindow.ts`, optional photo and map picker.
- `supabase/migrations/0001_init.sql` — Initial tables, access policies, demo trigger, Realtime publication and image bucket. Applied on 2026-12-11.
- `src/lib/bilt.ts` — `BiltMemberContext` parser (dev-only `localStorage['flyer.bilt']`) and the browser calls to `/api/bilt-checkout`.
- `netlify/functions/bilt-checkout.mts` + `lib/biltCheckout.ts` — Server-side Bilt Checkout: `POST` creates a session, `GET ?sessionId=…&itemType=…&id=…` returns `{ status, matched }` for a matching purchase.
- `src/lib/time.ts` — NYC night rule, active/now/soon checks, time labels.
- `src/lib/{streak,filters,share,pinStyle}.ts` — Pure logic with `node --test` tests.
- `src/lib/rewards.ts` — Counts distinct NYC nights by neighborhood. `App.tsx` passes only Going events that have started.
- `src/lib/backend/index.ts` — Selects `local.ts` or `supabase.ts`. The Supabase backend uploads photos to `flyer-images`.
- `netlify/functions/lib/supabaseAdmin.ts` — Server-only client using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- `netlify/functions/lib/sources/types.ts` — Shared `RawEvent` and `EventSource` interfaces.
- `netlify/functions/{ingest-events,expire-flyers,renew-demo,ingest-now}.mts` — Scheduled jobs and protected manual ingestion.
- `netlify/functions/lib/jobs.ts` — Concurrent source reads, deduplication by URL and seven-day expiry cutoffs.
- `netlify/functions/lib/sources/{index,string}.ts` — Source registry and optional String search and extraction.
- `netlify/functions/lib/sources/nycPermits.ts` — NYC Open Data client, New York time conversion and GeoSearch lookups.
- `netlify/functions/lib/normalize.ts` — Converts eligible events to web flyers.
- `scripts/seed.ts` — Get approval before running `node --env-file=.env scripts/seed.ts`. Reruns change occurrence starts and invalidate existing invitations. Never seed on deploy.
- `src/data/seed.ts` — Original fixtures. `src/data/demoCatalog.ts` expands the local demo and future seed runs to 100 active listings and eight crawls. Production received the expanded catalog in S. `SEED_USER_IDS` must match the D7 trigger.
- `src/lib/geo.ts` — Map style URL, fallback location, distance math.
- `src/lib/types.ts` — Shared types. They mirror the Postgres schema.
- `scripts/ui-check.mjs` — Headless Chrome UI check when Playwright MCP is locked.
- `netlify.toml` — Build, functions folder, `/api/*` redirect.

## Data flow
1. `useFlyerData` loads users, friends, active flyers, RSVPs, crawls, and my Going history from the backend.
2. The app hides flyers with `ends_at <= now` and re-checks every 60 s.
3. A backend event refetches only its slice. A new friend RSVP or flyer sets `lastEvent`.
4. A scheduled function fetches web events, normalizes them, and upserts them as flyers with `source = 'web'`.
5. Users post flyers with `source = 'user'`. Local photos last until reload.
6. A scheduled function deletes flyers that ended more than 7 days ago.

## Environments
| Environment | Data and integrations | URL |
|---|---|---|
| Vite | Local demo or Supabase. Dev builds can read a Bilt member snapshot. | http://localhost:5173 |
| Netlify Dev | Same backend choices plus Functions and staging Checkout with credentials. Store the snapshot on this origin for Checkout. | http://localhost:8888 |
| Production | GitHub Actions on main publishes to Netlify with Supabase, NYC permits and String. Public builds ignore member snapshots. | https://flyer-nyc.netlify.app |

## S8 rehearsal
Use `/?demo=login` or open `/?demo=tony` and `/?demo=dj` in two tabs of one browser profile. Use `/?demo=reset` for a fresh take. Use `/?demo=off` to clear the tab shortcut. Use **Profile → Log out** to leave a signed-in rehearsal account. These routes use local fixtures and mock Bilt checkout. Supabase stays separate.

The Hosting section lists the member's flyers. The form accepts exact NYC times and updates through the original owner. The Whop function accepts the optional flyer query parameter and checks its live registration.
