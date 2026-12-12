# Flyer

A live map of what's happening around you right now — pop-ups, bar crawls, sample sales, rooftop sets, one-night-only events — built to get you off your phone and out the door.

[Open the NYC map](https://flyer-nyc.netlify.app) · [Read the hackathon brief](docs/vault/Flyer.md)

## Tracks

### Bilt (lead track)

Rent Day gives members a reason to open Bilt on the first of the month. Flyer gives them a reason every Friday night.

1. **Bilt Night Out** brings points and nearby partners into tonight’s banner. The profile shows tier progress and offers. Event cards match dining partners by neighborhood in the local demo.
2. **New to the Neighborhood** helps members see where friends are going with the Neighbors filter. Reserve a Welcome Crawl Pass to join the route.
3. **Spontaneous Bilt Drops** let members claim a limited-time offer before the countdown ends.

Bilt can use its existing loyalty and partner data to bring members to neighborhood venues between rent payments.

The public app shows the disconnected fallback. We verified the local banner and profile with a consented Bilt Member MCP snapshot. The demo neighborhood is selected manually.

Drops and Crawl Passes use guest Bilt Checkout in staging. Flyer verifies the session, item type, item ID and `COMPLETED` status before updating the RSVP. Both sessions opened in staging. A password prompt on the hosted page blocked payment and live return verification. Keep the API client secret on the server.

#### Run the Bilt demo locally

1. Set the Checkout client ID and secret in `.env` after installing dependencies. Start `npx netlify-cli dev`.
2. Register Bilt Member MCP in a separate terminal.

   ```bash
   claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp
   ```

3. Open `/mcp` in Claude Code and sign in with your own Bilt account.
4. Request points and tier with `get_loyalty_user`. Search `DINING` in your neighborhood with `omnisearch`.
5. Keep tokens, member IDs and raw responses out of browser storage. Map only the display fields into [BiltMemberContext](src/lib/bilt.ts) with `connected` set to `true`.
6. At [localhost:8888](http://localhost:8888), save the JSON in local storage under `flyer.bilt`. Reload and open the profile.
7. Select a Drop or Crawl Pass to try Checkout.

#### What's Missing from Bilt MCP & Checkout

- Production OAuth redirects or a web SDK beyond `localhost:45454`.
- A link between MCP identity and Checkout for authenticated payments and pay-with-points.
- Multi-merchant catalogs for one-tap crawls across venues.
- A home neighborhood or location shared with consent so members can skip typing their neighborhood.

### Whop creator memberships

Open [Rooftop Vinyl Night](https://flyer-nyc.netlify.app/?flyer=00000000-0000-4000-8000-020000000001) and scroll below the free RSVP.
**Live checkout charges $5 USD now and every 30 days until canceled.** Stop before paying during demos.

Vinyl Club NYC offers private set lists for a fictional event. Membership excludes admission.
Flyer creates a Whop checkout for the visitor, verifies signed payments and checks current membership before returning the set list.
Access follows the anonymous session in the original browser. The profile also shows the set list after the flyer expires.

We verified checkout and Whop test event delivery. A paid round trip remains unverified.

### Consumer / Vert

Find a flyer, go out and post your own. Friends see an in-app banner and can join you. The profile counts consecutive NYC nights with a “Going” RSVP. Neighborhood stamps count distinct nights once events start. A second night earns a regular stamp.

Open **Invite & Earn** on a flyer. A guest’s first eligible Going RSVP through the invite earns both people 25 demo points each. Fictional sponsored events award 50 each. Hosts earn base points for up to five guests, plus 50 at three and another 100 at five.

Check **Profile → Flyer demo rewards** for recent activity. Canceling removes both awards. Rejoining earns nothing. Points expire with activity within seven days after the event. They have no cash value and cannot be redeemed or transferred to Bilt. In local mode, use **Simulate guest RSVP** and **Undo** on one device.

### String / live web

NYC Open Data supplies permits and NYC Planning GeoSearch finds coordinates. Both the permit source and String implement [EventSource](netlify/functions/lib/sources/types.ts). Production enables both sources. For local ingestion, set `STRING_API_KEY` to add String search and extraction. String takes priority when URLs match.

### Netlify

Netlify hosts the app and routes `/api/*` to Functions for Checkout and manual ingestion. Scheduled Functions ingest events hourly and check for expired flyers every 15 minutes.

## Run with no keys

Use Node 22.18+ and leave the Supabase settings empty.

```bash
npm install && npm run dev
```

Open [localhost:5173](http://localhost:5173) for 100 fictional active events, eight routes and three nights of RSVP history. Sponsor activations are illustrative.

1. Search for **Orchard Night Market** and open its stack to choose a stall.
2. Clear filters. Use **For You** to choose vibes or **Friends** to open a friend’s plans.
3. Save a flyer and find it in Profile. Bookmarks stay in this browser independently of public RSVPs.
4. Scroll the filter row to **Crawls** and select a walking route.

## Run with Supabase

Use a fresh project. The migrations change the schema and each seed run moves demo events to tonight.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`. Set all four Supabase variables for the same project.
3. Enable anonymous sign-ins in Supabase Auth.
4. Apply [the initial migration](supabase/migrations/0001_init.sql) and then [the referral migration](supabase/migrations/0002_referrals.sql) in the Supabase SQL editor.
5. Run `node --env-file=.env scripts/seed.ts`.
6. Start `npx netlify-cli dev` and open [localhost:8888](http://localhost:8888).

### Environment variables

Keep server credentials out of `VITE_*` variables. Never commit `.env`.

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser | Supabase anonymous key |
| `VITE_MAP_STYLE_URL` | Browser | Optional map style override |
| `SUPABASE_URL` | Server | Project URL for jobs and seeding |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Admin access for jobs and seeding |
| `STRING_API_URL` | Server | Optional String API override |
| `STRING_API_KEY` | Server | Enable String |
| `INGEST_SECRET` | Server | Protect manual ingestion |
| `WHOP_API_KEY` | Server | Create Vinyl Club checkout and verify membership |
| `WHOP_WEBHOOK_SECRET` | Server | Verify payment events on `/api/whop-webhook` |
| `BILT_CHECKOUT_CLIENT_ID` | Server | Staging Checkout client |
| `BILT_CHECKOUT_CLIENT_SECRET` | Server | Staging Checkout authentication |
| `BILT_CHECKOUT_API_URL` | Server | Optional staging API override |

## S6 night out, Flash Drops and Here Now (feature branch)

- **Night-Out Stitcher:** each flyer pairs with a Bilt dining partner (Member MCP) or an invented demo spot, as a pre-show or late-bite leg. "Add to my night" saves the plan on the device. Profile shows a Bilt Habit strip.
- **Flash Drops:** boosted drops can have seat capacity. Supabase mode holds a seat for 3 minutes around Bilt Checkout and commits it on the confirmed redirect or the webhook. Local mode simulates the claim. Partner Console (in Profile) publishes a capped drop and shows a rotating venue code.
- **Proof of presence:** venue code check-in, simulated card swipes (local) and signed demo POS or ride events verify attendance. Verified friends show "Here Now ✓", trigger a squad nudge, settle demo points and unlock a 14-day demo bounce-back perk.
- Webhooks, yield events, POS and ride signals are simulated demo adapters, not Bilt APIs. Supabase features need migration `0003`, which is not applied. Without it the app behaves exactly as before.
- SQL checks: run `supabase/tests/yield_and_presence.sql` and `PSQL=... supabase/tests/concurrent_seats.sh` against a disposable database after 0001–0003.

## Architecture

```text
React + MapLibre → Backend → local demo data or Supabase (Auth, Postgres, Realtime, Storage)
                 → /api/bilt-checkout → Bilt staging
NYC permits + optional String → Netlify ingestion → Supabase
```

## Tests

Run `npm test` for the Node test suite.

## Deploy

1. Configure the environment variables in Netlify project settings.
2. Use [netlify.toml](netlify.toml) to build with `npm run build` and publish `dist/`.
3. Check the map on a draft deploy before publishing to production.
4. Verify both scheduled jobs in the Netlify Functions logs.

## Data attribution

[NYC Open Data](https://data.cityofnewyork.us/d/tvpp-9vvx) provides event permit records. [NYC Planning GeoSearch](https://geosearch.planninglabs.nyc/) provides coordinates.
