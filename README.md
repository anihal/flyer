# Flyer

A live map of what's happening around you right now — pop-ups, bar crawls, sample sales, rooftop sets, one-night-only events — built to get you off your phone and out the door.

- **Live app:** `<TODO: Netlify URL>`
- **Demo video:** `<TODO: video URL>`
- **Built at:** NYU EEG x Peri x Bilt hackathon, Dec 11–13, 2026. Full brief: [docs/vault/Flyer.md](docs/vault/Flyer.md).

## Core features

`<TODO: before submission, remove each feature that did not ship.>`

- **Map of digital flyers:** Each event is a paper-style flyer pinned to its location, with a time window and a vibe tag.
- **Built for now:** Filters for "Happening now", "Starting soon", and "Walking distance". Flyers disappear when the event ends.
- **Post in seconds:** Anyone can drop a flyer with a title, vibe, time window, location, and optional photo.
- **I'm going:** One tap to RSVP. See which friends are going, updated live.
- **Crawls:** Join a bar crawl. Its stops show as a route on the map.
- **Retention loop:** A "tonight near you" banner and a nights-out streak bring people back.
- **Live web seeding:** Real NYC events from the live web fill the map, so it is never empty.

## Tech stack

- **App:** TypeScript, React, Vite, Tailwind CSS, MapLibre GL.
- **Data:** Supabase (Postgres, anonymous auth, realtime, Storage).
- **Hosting and jobs:** Netlify, Netlify Functions, Netlify Scheduled Functions.
- **Live web:** String API (usestring.ai), NYC Open Data, NYC Planning GeoSearch.

## Environment variables

Copy `.env.example` to `.env` and fill the values. The app runs on demo data with no variables set.

| Name | Where | Required |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | For live data |
| `VITE_SUPABASE_ANON_KEY` | Browser | For live data |
| `VITE_MAP_STYLE_URL` | Browser | No (free dark map by default) |
| `SUPABASE_URL` | Server | For functions and seeding |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | For functions and seeding |
| `STRING_API_URL` | Server | No (defaults to the String API) |
| `STRING_API_KEY` | Server | For the String source |
| `INGEST_SECRET` | Server | For the manual ingest trigger |

`<TODO: add .env.example to the repo (plan task N1).>`

## Run locally

Requires Node 22.

```bash
npm install
npm run dev              # app only, http://localhost:5173
npx netlify-cli dev      # app + Netlify Functions, http://localhost:8888
```

## Build and check

```bash
npm run lint        # oxlint
npm run typecheck   # tsc -b
npm run build       # tsc -b && vite build → dist/
npm test            # Node test runner
```

## Deploy

Netlify builds with `npm run build` and publishes `dist/` (see `netlify.toml`). Steps: [docs/vault/playbooks/deploy.md](docs/vault/playbooks/deploy.md).

## Tracks

`<TODO: fill after the features ship (plan task N9).>`

- **Best Consumer App (Vert):** the retention loop.
- **Best Use of String:** live web event seeding.
- **Netlify:** Functions and Scheduled Functions for ingest and expiry.
- **Grand Prize (EEG/Bilt):** neighborhood rewards for showing up.
