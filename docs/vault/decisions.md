# Decisions

Architecture decision log. Newest first. Copy `_templates/decision.md`.

- **2026-12-12 | "Bilt events" and "My passes" are narrowing filters**
  - Bilt events are boosted flyers (Drops) and crawl stops (covered by a Crawl Pass). My passes are events covered by a bought pass while I am going, the same rule as the card's PassTicket.
  - Both narrow like "walk" and "neighbors" (AND), so they combine with the time filters. See `src/lib/filters.ts` and `src/App.tsx` (`biltIds`, `paidIds`).

- **2026-12-12 | Demo checkout shows the payment-successful state and a pass**
  - Bilt's hosted staging page needs a password the team lacks. The user asked to skip simulating checkout and show only the success state and what the app does next.
  - The user made this the default on the deployed site. `?checkout=live` switches a tab to the real redirect (`flyer.checkoutMode` in sessionStorage), and `?checkout=demo` switches back. The success flow makes no `/api/bilt-checkout` call. To restore the redirect as the default, flip `demoCheckoutEnabled` in `src/lib/bilt.ts`.
  - The user asked for no "demo" wording in this UI, so disclosure that payment was simulated belongs in the video and Devpost copy. Flyer styling only, no Bilt branding.
  - "Back to Flyer" runs the same claim steps as a confirmed return (`applyBiltClaim`) without the server check. Claims are free RSVPs and crawl joins, so this grants nothing extra.
  - The purchase is saved in sessionStorage (`flyer.demoPaid`) for each covered event: the Drop's event, or every crawl stop. Those cards show PassTicket while I am going. Its QR pattern (`src/lib/passCode.ts`) is decorative and does not scan, which avoids adding a dependency. Real returns record no pass yet.

- **2026-12-12 | Tonight’s plan routes events by start time**
  - Combine manually saved events with the user's active Going RSVPs. Keep each event once and prefer its saved dining pairing.
  - Canceling an RSVP leaves manual saves intact. Join friends with Going RSVPs for each event.
  - Dining suggestions have no coordinates. Only events get numbered pins and direct lines. Walking links open Google Maps for each leg.
  - See `src/lib/nightPlan.ts` and `src/components/NightPlanPanel.tsx`.

- **2026-12-12 | Vinyl Club NYC uses per-user Whop checkout**
  - The user approved real recurring checkout. Bind one pending order to each anonymous Supabase account. Reuse it across tabs.
  - Only a signed payment can associate a membership. Check current Whop access before serving the set list. Keep RSVP independent.
  - Access follows the browser session. Recoverable accounts and additional sellers remain deferred. See [[plan/s7]].

- **2026-12-12 | Desktop discovery shares the map's filtered flyers**
  - At 64rem and wider, reserve a sidebar for the list and reuse the mobile sheets inside it.
  - Keep the map mounted across layout changes. Resize its canvas before framing selections, search results and crawl routes.
  - Keep `src/state/useDesktop.ts`, Tailwind's `lg` breakpoint and the media query in `src/index.css` aligned.

- **2026-12-12 | Publish main independently of the demo catalog**
  - GitHub Actions serializes production releases to the existing Netlify site. Only the deploy step receives the Netlify token. Keep application settings on Netlify.
  - The approved seed extends 100 demo listings for at least 48 hours through Sunday evening ET. Daily renewal touches expired catalog rows and associated stop times only. Stable IDs preserve RSVPs. A new start creates a new referral occurrence. Three historical events stay in the past.
  - Incoming invitations remain in memory for the matching card. Strip the URL code before processing Checkout, require explicit acceptance and keep simulation local.

- **2026-12-12 | Derive demo rewards from qualifying RSVPs**
  - The RSVP key serializes competing invitations. A trigger records the first Going transition, including ordinary RSVPs. Cancellation keeps a record until the account or flyer disappears.
  - The original event start identifies a connected occurrence. Local seed times shift on reload, so the device uses the NYC night. Keep up to 200 demo records per device user.
  - The approved rate is 25 each or 50 for eligible sponsor IDs. Host credit caps at five guests, plus 50 at three and another 100 at five.
  - See `supabase/migrations/0002_referrals.sql`, `src/lib/referralRewards.ts` and `src/lib/localInvites.ts`.

- **2026-12-12 | Plan Flyer referral attribution separately from Bilt loyalty**
  - **Reason:** A copied link cannot establish an RSVP or attendance. Qualify an explicit invited Going action atomically and count each guest once per event occurrence.
  - **Tradeoff:** The user approved writing, testing and applying a referral migration. It remains unapplied. Two private tables isolate codes and cancellation history from public RSVP rows.
  - Keep wallet calculations in Flyer. Avoid real point issuance, Bilt identifiers and payment changes. Local simulations never reach Supabase.
  - Anonymous identities limit abuse prevention. A new account can look like another guest. Never describe these demo rewards as redeemable.
  - **Source:** [Referral contract](plan/index.md#referral-contract-planned) and [scope and proposed rates](plan/s5-referrals.md).

- **2026-12-12 | Confirm the item on Bilt returns**
  - Compare the authenticated session ID and original partner order with the requested type and ID. Bilt puts its own internal order ID in redirects.
  - Require a positive match and COMPLETED status before RSVP changes. Retry an expired OPEN launch once before handoff using the original key.
  - The session check does not establish guest identity across devices. See `netlify/functions/lib/biltCheckout.ts`.

- **2026-12-12 | Group projected flyer bounds**
  - Retain individual MapLibre markers and hide secondary pins behind a stack. Recompute groups after motion and size changes. Counts still refer to events.
  - The chooser can reach distinct events at one address. See `src/components/FlyerMap.tsx`.

- **2026-12-12 | Use existing data for discovery and friend activity**
  - **Reason:** The approved [S5 extension](plan/s5-features.md) must run without keys and preserve the Bilt demo. Keep ranking separate from map filters and grouping.
  - **Tradeoff:** Partner offers use approximate event neighborhoods because the snapshot lacks coordinates. Recommendations use current Going rows and selected vibes. Friend activity shows current plans without a permanent history.
  - **Tradeoff:** Approved private bookmarks live on the device. Store up to 200 per user and backend. Seed bookmarks expire on NYC night rollover. Bookmarks never affect RSVPs or sync across devices. Friends use a separate sheet.
  - **Source:** [S5 contract](plan/index.md#s5-extension-contract), `src/lib/bilt.ts`, `src/lib/rewards.ts`, `supabase/migrations/0001_init.sql`.

- **2026-12-12 | Reuse RSVP history for neighborhood stamps**
  - Both backends return start time and coordinates through `listMyGoingVisits()`. The streak and stamps share one history request.
  - A Going RSVP counts toward a stamp once its event starts. This estimates attendance without tracking the user.
  - Count each NYC night once per neighborhood. Use eight approximate seed areas. Award regular status on the second distinct night.
  - Supabase expiry limits this history. No separate rewards table stores stamps.

- **2026-12-12 | Use structured JSON and stable destination URLs for String**
  - [String extraction](https://docs.usestring.ai/fetch/structured-extraction) requires JSON format with `jsonSchema`. Markdown produces HTTP 400.
  - Use the final page URL for deduplication. The source registry puts String first when configured.
  - Both sources run concurrently. One failed source leaves the other source’s valid rows available for ingestion.

- **2026-12-12 | Verify seed identities before upserting profiles**
  - A duplicate email can belong to another account. Check the existing Auth ID and email before writing related rows.
  - Use each table’s primary key for repeatable upserts in `scripts/seed.ts`.

- **2026-12-12 | Share profile initialization across concurrent reads**
  - The app requests users, friendships and RSVPs in parallel. Each waits for the same profile promise so the demo trigger finishes first.
  - Clear the promise after a failure to allow another attempt. Replace it after a display name change.
  - See `src/lib/backend/supabase.ts`.

- **2026-12-11 | Web flyers use a unique source URL**
  - PostgREST can upsert on `source_url` with a plain unique constraint. A partial index would require an extra predicate.
  - A check requires a URL for web flyers and keeps it null for user flyers.
  - See `supabase/migrations/0001_init.sql`.

- **2026-12-11 | New profiles inherit demo connections and past attendance**
  - An insert trigger links new profiles to existing seed users. It copies the demo user's going RSVPs for ended flyers.
  - The trigger skips seed profiles. Visitors who arrive before seeding can sign in but receive no backfill.
  - Keep the eight IDs in `supabase/migrations/0001_init.sql` aligned with `SEED_USER_IDS` in `src/data/seed.ts`.

- **2026-12-11 | Bilt checkout return is confirmed in an effect, not during render**
  - **Reason:** `confirmBiltCheckout` is async. The F4 deep link must keep adjusting state during render.
  - **Tradeoff:** A ref guards the effect, so it runs once after `loaded`. It strips `bilt_claimed` and `sessionId` (and `crawl`) before the confirm. An ended drop skips the RSVP, because F4 already toasts. The claim button hides once I am going.
  - **Source:** `src/App.tsx` (`readBiltReturn`, `stripBiltReturn`, the return effect).

- **2026-12-11 | One bottom sheet at a time**
  - **Reason:** The flyer card, crawl panel, and profile are all `z-20` bottom sheets, so two at once overlap.
  - **Tradeoff:** Opening one closes the others in `App.tsx`. Tapping a crawl stop closes the panel and opens the card, so the route line hides while the card is open.
  - **Source:** `src/App.tsx` (`onOpenCrawls`, `onSelectStop`, Profile button).

- **2026-12-11 | "Part of {crawl}" renders through `rsvpSlot`**
  - **Reason:** F9 did not list `FlyerCard.tsx`, and the slot already sits in the right spot.
  - **Tradeoff:** `App.tsx` passes a fragment with the crawl line and `FriendsGoing`. B2 edits `FlyerCard.tsx` anyway and may move the line there.
  - **Source:** `src/App.tsx` (`selectedCrawlTitle`).

- **2026-12-11 | The map re-centers on GPS moves over 100 m**
  - **Reason:** `watchPosition` jitter would re-ease the map on every fix. The first fix from the Midtown fallback still eases.
  - **Tradeoff:** Small real moves do not follow the user. The crawl route re-fits only when its active stop ids change, not on the 60 s tick.
  - **Source:** `src/components/FlyerMap.tsx` (`RECENTER_MIN_M`); `src/App.tsx` (`routeKey`).

- **2026-12-11 | Banners: one at a time, dismissals in sessionStorage**
  - **Reason:** F10 asks for one banner and a stored dismissal.
  - **Tradeoff:** A friend event replaces any banner. The tonight banner never replaces a friend banner. The 6 s auto-hide also stores a dismissal under `flyer:banner:<key>`.
  - **Source:** `src/App.tsx` (`friendBanner`, `dismissBanner`).

- **2026-12-11 | The plan lives in the vault, one file per sprint**
  - **Reason:** The 1,019-line plan filled agent context. Agents need the Contract and one sprint only.
  - **Tradeoff:** `docs/vault/plan/index.md` holds the shared parts and a Status column. Task text moved verbatim to `s0.md`, `s1.md`, `s2.md`, `s3.md`, and `s4-s5.md`.
  - **Source:** `AGENTS.md` (Memory vault); [[plan/index]].

- **2026-12-11 | Vault update is a phase-exit gate**
  - **Reason:** Agents skipped session logs between waves, so the next session lost context.
  - **Tradeoff:** Each wave ends with a small docs commit. Session logs are one file per day (`sessions/YYYY-MM-DD.md`), not one file per topic.
  - **Source:** `AGENTS.md` (Phase-exit gate); plan Global Constraints.

- **2026-12-11 | Saved local RSVPs are scoped to a night**
  - **Reason:** Seed flyer ids stay fixed, but their times move to each new night. Old RSVPs on seed flyers inflated the streak.
  - **Tradeoff:** `flyer:local:v1` adds a `night` field (`nightKey`). A save from another night keeps only RSVPs on my own flyers.
  - **Source:** `src/lib/backend/local.ts` (`initialRsvps`)

- **2026-12-11 | Source links allow only http and https**
  - **Reason:** `source_url` comes from scraped pages. A `javascript:` URL in `href` would run script.
  - **Tradeoff:** Other schemes, such as `mailto:`, do not render. N3 must also check the scheme at ingest.
  - **Source:** `src/components/FlyerCard.tsx` (`safeHttpUrl`)

- **2026-12-11 | App adds UI state only when a task uses it**
  - **Reason:** Unused `filters`, `sheet`, and `pickMode` state fails `noUnusedLocals`. F5, F7, and F9 add them.
  - **Tradeoff:** The App skeleton differs from the F3 step 4 text.
  - **Source:** `src/App.tsx`

- **2026-12-11 | Store seed friendships in both directions**
  - **Reason:** `listFriendIds` reads only rows where `user_id` is me, and each side can see the row under RLS.
  - **Tradeoff:** Two rows per friendship. The D7 trigger and D9 queries must not assume one direction.
  - **Source:** `src/data/seed.ts` (`buildFriendships`)

- **2026-12-11 | Deterministic seed ids**
  - **Reason:** Seed ids use `00000000-0000-4000-8000-<kind><n>`, so the D7 trigger can hardcode `SEED_USER_IDS`. Users use kind `01`, flyers `02`, crawls `03`.
  - **Tradeoff:** Changing the id scheme needs a matching migration change.
  - **Source:** `src/data/seed.ts` (`seedId`)

- **2026-12-11 | Local backend persists only my data**
  - **Reason:** Seed data rebuilds from `now` on each load, so it stays fresh. Only my flyers, RSVPs, and name persist under `flyer:local:v1`.
  - **Tradeoff:** Photos are `blob:` URLs, so they do not survive a reload.
  - **Source:** `src/lib/backend/local.ts`

- **2026-12-11 | Supabase uses the new key format**
  - **Reason:** Legacy anon and service_role keys retire in early 2027. supabase-js v2 accepts `sb_publishable_` and `sb_secret_` keys.
  - **Tradeoff:** None. The env var names stay `VITE_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.
  - **Source:** `.env.example`

- **2026-12-11 | Bilt Checkout uses the hosted page and a confirmed redirect**
  - **Reason:** The Checkout SDK is a server API plus a hosted page, with no front-end SDK. A redirect is not proof of payment, so the app reads the session status before it changes an RSVP.
  - **Tradeoff:** The browser leaves the map during checkout. We skip webhooks because they need Bilt-side registration.
  - **Source:** developers.bilt.com Checkout SDK quick start; plan Task B1. A staging token mint and session create returned `200 OPEN` on 2026-12-11.

- **2026-12-11 | Bilt member context comes from 2 MCP tools**
  - **Reason:** `get_loyalty_user` gives points and tier. `omnisearch` (DINING, neighborhood) gives Bilt partner venues with earn offers and merchant links. Nothing else is needed for the banner and profile.
  - **Tradeoff:** The MCP has no member home-neighborhood field, so the demo passes the neighborhood by name. Only mapped fields go to `localStorage['flyer.bilt']`, never `loyaltyId` or raw responses.
  - **Source:** Plan Task B1 Step 6; live MCP calls on 2026-12-11.

- **2026-12-12 | Dinner is a private stop**
  - Store each dinner by user, backend and flyer occurrence. Merge with RSVP stops for the map. Saving never reserves a table.

- **2026-12-12 | Named demo invitations**
  - Store Tony’s invitations per bar occurrence. Derive accepted RSVPs and reward summaries from the same records. No external messages are sent.

- **2026-12-12 | Offer eligibility**
  - The DJ’s optional Afterglow Club is a local preview. Only registered live event and host pairs can initiate Whop checkout.
  - Keep the existing live Vinyl Club restricted to unboosted events. Never sell a real membership under the rehearsal identity.

## S8 live presentation

Keep existing Supabase identities when introducing guest browsing and email login. Only the demo backend supplies a fixed 7 pm ET timestamp for the current NYC event night. Both tabs use this for discovery and scheduling while the public map follows real time.

## S8 production login

Supabase Auth owns both presentation sessions. The admin-managed app_metadata.flyer_persona tag selects a local scenario after session resolution. It grants no permissions. Keep user-editable fields out of selection. The rehearsal backend exposes sign-out but no live payment token, and ignores hosted checkout returns. Use one browser profile across the two logins for shared fictional attendance.
