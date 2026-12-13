# Flyer

Find NYC events on a live map, see which friends are going and build a walkable night around a show.

[Open Flyer](https://flyer-nyc.netlify.app) · [Project overview](docs/vault/overview.md) · [Architecture decisions](docs/vault/decisions.md)

[**Video**](https://drive.google.com/file/d/1-rRFvAAciD-fd5wmXOd5Oz4wmYVRnwAA/view?usp=sharing)

## Team

- [Nitin Mohan](https://github.com/NitinMohan03) built [Bilt Checkout and crawl discovery](https://github.com/anihal/flyer/pull/1), [member personalization](https://github.com/anihal/flyer/pull/2), [pass filters](https://github.com/anihal/flyer/pull/8) and [map pin improvements](https://github.com/anihal/flyer/pull/9).
- [Nihal Ajayakumar](https://github.com/anihal) built the map, event ingestion, account flows, night planning, referral system and creator tools.

## What you can do

- **Discover events.** Filter the map by time, walking distance, neighborhood or vibe. See who's going and save events privately.
- **Plan a night.** Explore events within 1.2 km of a venue. Flyer accounts for walking time before and after a show.
- **Meet friends.** Invite friends, join a crawl and see your stops in chronological order with walking directions.
- **Host an event.** Post a flyer with a location, time and photo. Manage upcoming events and see who's attending.

## How it works

### Discovery and social features

NYC Open Data supplies event permits. NYC Planning GeoSearch finds coordinates. String adds events from the web.
Both sources implement [EventSource](netlify/functions/lib/sources/types.ts). String takes priority when URLs match.

Guests can browse the map. Sign in to post, RSVP or invite friends. Supabase Realtime keeps attendance and event changes in sync.
Profile shows nights out, neighborhood stamps and referral points. Points have no cash value and cannot transfer to Bilt.

### Bilt

Bilt Drops highlight limited-time offers. A Crawl Pass covers multiple stops on one route. The default checkout does not charge a card.
The [staging integration](netlify/functions/lib/biltCheckout.ts) checks the session, item type, item ID and payment status before confirming a hosted checkout.

Local builds can display loyalty tier, points and dining partners from a consented Bilt Member MCP snapshot.
Public builds ignore that snapshot. See [Bilt integration](docs/vault/overview.md#bilt-integration) for the data flow and limitations.

### Whop

Vinyl Club NYC members get access to private set lists. Membership excludes event admission.
Flyer verifies signed payment events and checks current membership before serving protected content.

**Whop checkout charges $5 USD immediately and every 30 days until canceled.**

## Local development

Use Node.js 22.18 or later. The app can run locally without credentials.

```bash
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173).

## Run with Supabase

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`. Set all four Supabase variables for the same project.
3. Enable email and password sign-in in Supabase Auth. Guests can browse without creating an account.
4. In a fresh Supabase project, apply [0001](supabase/migrations/0001_init.sql), [0002](supabase/migrations/0002_referrals.sql), [0004](supabase/migrations/0004_whop_orders.sql) and [0005](supabase/migrations/0005_whop_pending.sql) in numeric order. This branch has no 0003.
5. Start `npx netlify-cli dev` and open [localhost:8888](http://localhost:8888).

### Environment variables

Keep server credentials out of `VITE_*` variables. Never commit `.env`.

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser | Supabase anonymous key |
| `VITE_MAP_STYLE_URL` | Browser | Optional map style override |
| `SUPABASE_URL` | Server | Project URL for backend functions |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Admin access for backend functions |
| `STRING_API_URL` | Server | Optional String API override |
| `STRING_API_KEY` | Server | Enable String |
| `INGEST_SECRET` | Server | Protect manual ingestion |
| `WHOP_API_KEY` | Server | Create Vinyl Club checkout and verify membership |
| `WHOP_WEBHOOK_SECRET` | Server | Verify payment events on `/api/whop-webhook` |
| `BILT_CHECKOUT_CLIENT_ID` | Server | Staging Checkout client |
| `BILT_CHECKOUT_CLIENT_SECRET` | Server | Staging Checkout authentication |
| `BILT_CHECKOUT_API_URL` | Server | Optional staging API override |

## Architecture

```text
React + MapLibre → Backend → local storage or Supabase (Auth, Postgres, Realtime, Storage)
                 → /api/bilt-checkout → Bilt staging
NYC permits + optional String → Netlify ingestion → Supabase
```

## Tests

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

## Deploy

A push to `main` runs the [production workflow](.github/workflows/deploy.yml). See the [deployment playbook](docs/vault/playbooks/deploy.md) for the required GitHub secret and manual fallback.

1. Configure the environment variables in Netlify project settings.
2. Use [netlify.toml](netlify.toml) to build with `npm run build` and publish `dist/`.
3. Check the map on a draft deploy before publishing to production.
4. Check ingestion and expiry in the Netlify Functions logs.

## Data attribution

[NYC Open Data](https://data.cityofnewyork.us/d/tvpp-9vvx) provides event permit records. [NYC Planning GeoSearch](https://geosearch.planninglabs.nyc/) provides coordinates.
