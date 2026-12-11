# Overview

Status: planned design. Only the hello-world map exists in code. Update each line when its code lands.

## Architecture
- **Web app:** Vite + React + TypeScript + Tailwind, mobile-first. Full-screen MapLibre map with flyer pins.
- **Data:** Supabase Postgres. Tables: `users`, `flyers`, `rsvps`, `friendships`, `crawls`, `crawl_stops`.
- **Auth:** Supabase anonymous sign-in plus a display name.
- **Realtime:** Supabase realtime pushes RSVP changes, so "friends going" updates live.
- **API:** Netlify Functions, served at `/api/*`.
- **Jobs:** Netlify Scheduled Functions pull live web events and expire ended flyers.
- **Ingestion:** An event-source interface normalizes web events into flyers. String's API replaces the first source later.

## Key entry points
- `src/main.tsx` — React entry.
- `src/App.tsx` — Map screen.
- `src/lib/geo.ts` — Map style URL, fallback location, distance math.
- `src/lib/types.ts` — Shared types. They mirror the Postgres schema.
- `netlify.toml` — Build, functions folder, `/api/*` redirect.

## Data flow
1. A scheduled function fetches web events, normalizes them, and upserts them as flyers with `source = 'web'`.
2. Users post flyers from the app with `source = 'user'`.
3. The app loads active flyers and filters them by time and distance.
4. A user taps "I'm going". Supabase writes an RSVP and pushes it to friends in realtime.
5. A scheduled function removes flyers after `ends_at`.

## Environments
| Environment | Branch | Database | URL |
|---|---|---|---|
| Local | `main` | Supabase project (not created yet) | http://localhost:5173 |
| Production | `main` | Supabase project (not created yet) | Netlify site (not created yet) |
