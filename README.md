# Flyer

Find NYC events on a live map, see which friends are going and build a walkable night around a show.

[Open the NYC map](https://flyer-nyc.netlify.app) · [Follow the demo](docs/vault/playbooks/rehearse.md) · [Read the hackathon brief](docs/vault/Flyer.md)

## Team

- [Nitin Mohan](https://github.com/NitinMohan03) built [Bilt Checkout and crawl discovery](https://github.com/anihal/flyer/pull/1), [member personalization](https://github.com/anihal/flyer/pull/2), [pass filters](https://github.com/anihal/flyer/pull/8) and [map pin improvements](https://github.com/anihal/flyer/pull/9).
- [Nihal Ajayakumar](https://github.com/anihal) built the map, event ingestion, account flows, night planning, referral system and creator tools.

## Try Afterglow

Open [Tony’s map](https://flyer-nyc.netlify.app/?demo=tony) and claim Afterglow. Find nearby events before and after the set, add dinner and invite friends to the afterparty.
Open [D-Sol’s profile](https://flyer-nyc.netlify.app/?demo=dj) in another tab of the same browser and tap the avatar to see Tony under Hosting.

These shortcuts use fictional data at 7 pm ET. Bookings, invitations and membership previews stay in this browser. No charges or messages go out.
[Exit the shortcut](https://flyer-nyc.netlify.app/?demo=off) to use regular login. [Reset the night](https://flyer-nyc.netlify.app/?demo=reset) clears both profiles’ local plans, passes and posts.

## Tracks

### Bilt (lead track)

Rent Day gives members a reason to open Bilt on the first of the month. Flyer gives them a reason every Friday night.

1. **Bilt Night Out** brings points and nearby partners into tonight’s banner. The profile shows tier progress and offers. Event cards match dining partners by neighborhood in the local demo.
2. **New to the Neighborhood** helps members see where friends are going with the Neighbors filter. Reserve a Welcome Crawl Pass to join the route.
3. **Spontaneous Bilt Drops** let members claim a limited-time offer before the countdown ends.

Bilt can use its existing loyalty and partner data to bring members to neighborhood venues between rent payments.

The public app shows the disconnected fallback. We verified the local banner and profile with a consented Bilt Member MCP snapshot. The demo neighborhood is selected manually.

**Checkout simulates payment by default.** Claiming a Drop or Crawl Pass saves the RSVP and displays a pass. No money changes hands.
Outside rehearsal, use `?checkout=live` for Bilt staging or `?checkout=demo` to restore simulation in that tab.
Flyer verifies the session, item type, item ID and `COMPLETED` status before updating an RSVP after a hosted checkout.
Both staging sessions opened. A hosted password prompt prevented us from verifying payment and the return to Flyer.

#### Run the Bilt demo locally

1. Start `npx netlify-cli dev`. Only staging Checkout requires the Checkout client ID and secret.
2. Register `https://mcp.bilt.com/mcp` in an HTTP MCP client using client ID `hackathon-connector` and localhost callback port `45454`.
3. Sign in with your own Bilt account in the MCP client.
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

Sign in with a regular account outside rehearsal. Open [Rooftop Vinyl Night](https://flyer-nyc.netlify.app/?flyer=00000000-0000-4000-8000-020000000001) and scroll below the free RSVP.
**Live checkout charges $5 USD now and every 30 days until canceled.** Stop before paying during demos.

Vinyl Club NYC offers private set lists for a fictional event. Membership excludes admission.
Flyer creates a Whop checkout for the visitor, verifies signed payments and checks current membership before returning the set list.
Access follows the Supabase user who started checkout. The profile also shows the set list after the flyer expires.

We verified checkout and Whop test event delivery. A paid round trip remains unverified.

### Consumer / Vert

Find a flyer, go out and post your own. Friends see an in-app banner and can join you. The profile counts consecutive NYC nights with a “Going” RSVP. Neighborhood stamps count distinct nights once events start. A second night earns a regular stamp.

Open **Invite & Earn** on a flyer. A guest’s first eligible Going RSVP through the invite earns both people 25 demo points each. Fictional sponsored events award 50 each. Hosts earn base points for up to five guests, plus 50 at three and another 100 at five.

Check **Profile → Flyer demo rewards** for recent activity. Canceling removes both awards. Rejoining earns nothing. Points expire with activity within seven days after the event. They have no cash value and cannot be redeemed or transferred to Bilt. In local mode, use **Simulate guest RSVP** and **Undo** on one device.

### String / live web

NYC Open Data supplies permits and NYC Planning GeoSearch finds coordinates. Both the permit source and String implement [EventSource](netlify/functions/lib/sources/types.ts). Production enables both sources. For local ingestion, set `STRING_API_KEY` to add String search and extraction. String takes priority when URLs match.

### Netlify

Netlify hosts the app and routes `/api/*` to Functions for Checkout and manual ingestion. Scheduled Functions ingest events hourly, check for expired flyers every 15 minutes and renew expired demo listings daily at 05:00 UTC.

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
3. Enable email and password sign-in in Supabase Auth. Guests can browse without creating an account.
4. Apply [0001](supabase/migrations/0001_init.sql), [0002](supabase/migrations/0002_referrals.sql), [0004](supabase/migrations/0004_whop_orders.sql) and [0005](supabase/migrations/0005_whop_pending.sql) in numeric order. This branch has no 0003.
5. Run `node --env-file=.env scripts/seed.ts` for the event catalog. This does not provision the two presentation logins.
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

## Architecture

```text
React + MapLibre → Backend → local demo data or Supabase (Auth, Postgres, Realtime, Storage)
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
4. Verify all three scheduled jobs in the Netlify Functions logs.

## Data attribution

[NYC Open Data](https://data.cityofnewyork.us/d/tvpp-9vvx) provides event permit records. [NYC Planning GeoSearch](https://geosearch.planninglabs.nyc/) provides coordinates.
