# Overview

Status: S1 done (2026-12-11). The live local map runs on seed data with no keys. Supabase, posting, filters, and web ingestion are planned. Mark each line "(planned)" until its code lands.

## Architecture
- **Web app:** Vite + React + TypeScript + Tailwind, mobile-first. Full-screen MapLibre map with paper-flyer pins and a flyer card.
- **Backend interface:** The app reads all data through `Backend` (`src/lib/backend/types.ts`). `getBackend()` always returns the local backend until D9.
- **Local backend:** Seed data rebuilt from `now` on each load. It persists only my flyers, RSVPs, and name in `localStorage` under `flyer:local:v1`. A friend RSVPs every 20 s to keep the map alive.
- **Data (planned):** Supabase Postgres. Tables: `users`, `flyers`, `rsvps`, `friendships`, `crawls`, `crawl_stops`.
- **Auth (planned):** Supabase anonymous sign-in plus a display name. Anonymous sign-ins are on in the project.
- **Realtime (planned):** Supabase realtime pushes RSVP changes, so "friends going" updates live.
- **API (planned):** Netlify Functions, served at `/api/*`.
- **Jobs (planned):** Netlify Scheduled Functions pull live web events and expire ended flyers.
- **Ingestion (planned):** An event-source interface normalizes web events into flyers. String's API goes first when its key is set.

## Key entry points
- `src/main.tsx` — React entry.
- `src/App.tsx` — Map screen. Owns selection, deep link (`?flyer=`), and toasts.
- `src/state/useFlyerData.ts` — Loads all data, refetches on backend events, ticks `now` every 60 s.
- `src/state/useLocation.ts` — GPS origin with the Midtown fallback.
- `src/components/FlyerMap.tsx`, `FlyerPin.tsx`, `FlyerCard.tsx`, `Avatar.tsx` — Map, pins, card.
- `src/lib/time.ts` — NYC night rule, active/now/soon checks, time labels.
- `src/lib/{streak,filters,share,pinStyle}.ts` — Pure logic with `node --test` tests.
- `src/lib/backend/` — `Backend` interface and the local backend.
- `src/data/seed.ts` — Deterministic demo seed. `SEED_USER_IDS` must match the D7 trigger.
- `src/lib/geo.ts` — Map style URL, fallback location, distance math.
- `src/lib/types.ts` — Shared types. They mirror the Postgres schema.
- `scripts/ui-check.mjs` — Headless Chrome UI check when Playwright MCP is locked.
- `netlify.toml` — Build, functions folder, `/api/*` redirect.

## Data flow
1. `useFlyerData` loads users, friends, active flyers, RSVPs, crawls, and my going nights from the backend.
2. The app hides flyers with `ends_at <= now` and re-checks every 60 s.
3. A backend event refetches only its slice. A new friend RSVP or flyer sets `lastEvent`.
4. (Planned) A scheduled function fetches web events, normalizes them, and upserts them as flyers with `source = 'web'`.
5. (Planned) Users post flyers from the app with `source = 'user'`.
6. (Planned) A scheduled function deletes flyers that ended more than 7 days ago.

## Environments
| Environment | Branch | Database | URL |
|---|---|---|---|
| Local | `main` | Local backend (seed data) | http://localhost:5173 |
| Production | `main` | Local backend until D9; Supabase project is created | https://flyer-nyc.netlify.app |
