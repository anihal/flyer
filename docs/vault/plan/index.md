# Flyer MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a demo-ready, mobile-first live map of NYC events happening right now, deployed on Netlify, by 8:00am ET Sun Dec 13, 2026. The Bilt Hackathon Track is the #1 priority and leads the demo. The other tracks (Consumer/Vert, Supabase/Realtime, String/NYC live web, Netlify scheduled functions) come after it.

**Architecture:** A Vite + React SPA renders a MapLibre map with paper-flyer pins. It reads data through one `Backend` interface. A local backend serves seed data with no keys. A Supabase backend adds auth, realtime RSVPs, and photo storage. Netlify Functions ingest live NYC web events through an `EventSource` interface, so String's API can replace the first source. Scheduled functions expire old flyers.

**Tech Stack:** TypeScript, Vite 8, React 19, Tailwind 4, MapLibre GL 6, Supabase (Postgres, anonymous auth, realtime, Storage), Netlify Functions v2 + Scheduled Functions, Node 22 built-in test runner.

**Spec:** [docs/vault/Flyer.md](../Flyer.md) (product brief) and the build request in this session (stack, data model, MVP features 1–8, work order). Shared contract: this plan's "Contract" section.

## How to load this plan

1. Read this index, then ONLY the active sprint file. Never load all sprint files into context at once.
2. Give a subagent only the Contract section it needs and its single task block.
3. Tick each step in the sprint file when its commit lands. Update the **Status** column below at each wave end.

**Current** · [Wave M](./s4-s5.md#s5--ship) preparation started on `a0c06a6`. Recheck after S6 merge `dc548d3`. The user plans more changes. U stays deferred.
Keep [Q verification](./s5-features.md#wave-q--integration-and-release) open for connected failed-write rollback, hosted Bilt payment and returns. Repeat release checks after the final changes. Submit only on explicit user instruction.


## Global Constraints

- Deadline: Devpost by 8:00am ET Sun Dec 13, 2026, with a 3-minute video. Code freeze at 4:00am.
- Priority order (strict). Each task header shows its level:
  1. **P0 (must ship and lead the demo):** the live map and the complete end-to-end Bilt Track: Bilt Member MCP personalization, the server-side Bilt Checkout staging flow for Spontaneous Bilt Drops and the Welcome Crawl Pass, and the Neighbors filter.
  2. **P1 (core social and persistence):** filters, one-tap RSVP, posting a flyer, Supabase auth/realtime/storage, and seed data.
  3. **P2 (secondary tracks; build only after P0 works end to end):** live web ingest (NYC Permits, String API) and the Netlify scheduled functions (`ingest-events`, `expire-flyers`, `ingest-now`).
  4. **P3 (stretch):** `R1` neighborhood badges and visual polish beyond the core 20-second map reveal.
- Cut line: if the schedule slips, cut or defer P3 tasks, then P2 tasks. Do not cut or reduce anything in P0.
- Demo priority: the map must look alive within the first 20 seconds.
- Mobile-first. Verify UI at 390x844. Check small screens at 375x667.
- The app must run with no keys (local backend + seed data).
- Tests: `node --test` only. No vitest or jest. UI is verified in a browser with Playwright, not unit tests.
- Files shared with Node (`src/lib/*`, `src/data/*`, `netlify/*`, `scripts/*`) import with explicit `.ts` extensions, use `import type` for type-only imports, and avoid TS `enum` or parameter properties.
- Allowed deps: react, maplibre-gl, @supabase/supabase-js, tailwindcss, @netlify/functions. Any other dep needs user approval.
- Ask the user before applying a migration or running the seed script against Supabase (AGENTS.md).
- Commits: user's git identity only. No `Co-Authored-By` trailer and no AI mention (user's global CLAUDE.md).
- Every task ends with the AGENTS.md verification loop before its commit: `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test` when tests exist. UI tasks add the Playwright MCP check. Where a task step lists only `npx tsc -b` and `npm run lint`, run the full loop.
- Only files at the top level of `netlify/functions/` deploy as functions. Put helpers, tests, and fixtures in `netlify/functions/lib/`.
- MapLibre: keep the map container inside an `absolute inset-0` wrapper. Keep `optimizeDeps.exclude: ['maplibre-gl']` (see vault gotchas). Never apply CSS transforms or animations to MapLibre's outer marker `el`—apply them only to the inner `<button>`.
- Do not impersonate real venues, brands, or people in seed data. Invent names.
- Do not use the NYC Parks JSON feed: its robots.txt disallows `/xml/` and `*json`.
- Never put `BILT_CHECKOUT_CLIENT_SECRET`, Bilt MCP access or refresh tokens, or real Bilt member account data in front-end code, git commits, logs, or screenshots.
- Respect Bilt Member MCP limits: 60 tool calls/min per member, and access tokens expire after 15 min. Do not use tight polling loops.
- Keep Member MCP and Checkout free of new tables. The user approved an isolated Flyer referral migration on Dec 12. See the [referral contract](#referral-contract).
- At the end of every wave/sprint, update `docs/vault/sessions/YYYY-MM-DD.md` (plus `decisions.md` / `overview.md` if anything changed) before starting the next wave.

## Review Focus

1. **Source timestamps are NYC local time with no offset.** Parsing them as UTC shifts every web event by 5 hours. Pinned by N4 `nyLocalToUtcIso` tests (December and July) and N5 String timestamp normalization.
2. **Late-night and timezone boundaries.** At 2am Saturday ET (even when the server is UTC or the browser is PST), the streak must still count Friday night, and a 9pm–1am flyer must stay active at 12:30am. Pinned by D1 `nightKey`/`isActive` tests and the D2 "2am" test.
3. **A failing or duplicate-heavy source run.** Ingest must not wipe the map, block other sources, send empty upserts, or send one URL twice in an upsert batch. Pinned by N6 "one source failing", "all sources fail", "empty batch", and "duplicates" tests.
4. **Geolocation denied or slow.** The app must fall back to the Midtown fallback point within 9 s and show a note, not hang. Pinned by the F1 guard and the F5 no-permission browser check.
5. **A flyer that ends while its card is open, or a deep link to an ended flyer.** The card must close with a toast, not show stale data, and valid deep links must not falsely toast before initial data loads. Pinned by F4 `/?flyer=bogus` + `/?flyer=<valid>` checks and F8 clock fast-forward check.

---

## Contract

Names below are binding for every task. Each task's **Interfaces** block repeats what it needs.

### Decisions
- **Ended flyers:** the app hides flyers with `ends_at <= now`, and re-checks every 60 s. `expire-flyers` deletes both web and user flyers that ended more than 7 days ago. Keeping ended web flyers for 7 days prevents `on delete cascade` on `rsvps` from breaking streaks.
- **Night:** a night runs 5:00pm to 4:59am in `America/New_York`, dated by its start day. Times 5:00am–4:59pm ET map to the same date (the upcoming night).
- **Streak:** consecutive NYC nights, ending tonight or last night, with a 'going' RSVP on a flyer that started that night.
- **Filters:** "Happening now" and "Starting soon" combine with OR. "Walking distance" combines with AND. Inactive flyers are always dropped. Sort: boosted first, then `starts_at` ascending.
- **Starting soon:** starts within 60 minutes. Seed "soon" flyers start 15–55 min after `now`.
- **Join crawl:** sets 'going' RSVPs on every stop. No extra table.
- **Web dedupe:** `flyers.source_url` has a plain `UNIQUE` constraint plus `CHECK ((source = 'web') = (source_url is not null))`. A partial index breaks supabase-js `onConflict`.
- **Deployed demo social graph:** an `after insert on users` trigger befriends existing seed users and copies the demo user's past 'going' RSVPs, so a fresh anonymous visitor sees friends and a 3-night streak. The trigger skips when `new.id` is a seed user and ignores missing seed rows so it never fails before or during seeding.
- **Live web sources:** NYC Open Data "NYC Permitted Event Information" (Socrata `tvpp-9vvx`), geocoded with NYC Planning GeoSearch v2. Both are key-free. The String source (usestring.ai) goes first when `STRING_API_KEY` is set. Sources run concurrently with a 20 s per-source wall-clock budget to stay under Netlify's 30 s limit.
- **Seed graph trigger:** approved by the user (2026-12-11).
- **Seeding Supabase:** run `scripts/seed.ts` in S3 wave J right after D9 (with user approval) so auth, RLS, and trigger behavior are verified before S4, not at 2am Sunday.
- **Fallback location:** keep the approximate Midtown point. Do not change it.
- **Ingest-now header:** `x-ingest-secret`.
- **Bilt Checkout:** runs in staging, in guest mode, pinned to one merchant. Only the server-side Netlify Function `/api/bilt-checkout` calls it. It is a hosted page: the browser leaves for `staging.biltrewards.com`, returns through a redirect, and the app confirms `COMPLETED` and a matching session, item type and item ID through the function before it changes an RSVP. See B1 for the verified API.
- **Bilt Member MCP:** `https://mcp.bilt.com/mcp`, client ID `hackathon-connector`, PKCE OAuth. Redirects are localhost-only (`http://localhost:45454/callback`, `http://127.0.0.1:45454/callback`). Live MCP runs only in local dev and demo mode. The public Netlify URL degrades to the disconnected fallback.
- **Bilt member context in the browser:** the app reads a sanitized `BiltMemberContext` from `localStorage['flyer.bilt']`, only when `import.meta.env.DEV` is true. The developer writes it from a Claude Code MCP session at demo time. It never enters the bundle, git, or the deploy.
- **Bilt track layer:** one layer across three angles. Spontaneous Bilt Drops = `boosted` flyers. Bilt Night Out = MCP personalization. New to the Neighborhood = the "Neighbors" filter and the welcome crawl.

### S5 extension contract

- Keep the existing Backend, schema, Bilt payloads, environment and dependencies. Use local state for the new controls. The lead alone owns `src/App.tsx`.
- B3 exposes `neighborhoodFor(point: LngLat): string | null` from rewards using the stamp boundaries. Match partner neighborhood names exactly after trimming and folding case.
- F12 uses `PinGroup = { primaryId: string, ids: string[] }` for projected pin overlaps. Only the map owns grouping. Counts and lists still refer to individual events.
- F13 adds `DiscoveryQuery = { text: string, neighborhood: string | null, vibes: ReadonlySet<Vibe> }`. Narrow the existing filtered list without reordering. Unknown areas remain visible without an area filter.
- F14 returns `PickReason = 'friends' | 'vibe' | 'nearby'` with each recommended flyer ID. Use a separate list so map ordering stays intact.
- F15 derives `FriendActivity = { kind: 'going' | 'posted', userId: string, flyerId: string }` from current rows. No event log or new subscription.
- R2 keeps private bookmarks on the device. Saved and Going are independent. F15 opens a dedicated Friends sheet.
- Keep extension types in their owning modules. Keep one sheet open. Every selection resolves the current flyer ID and checks expiry.

### Referral contract

- Flyer demo points have no monetary value. Keep them visually and technically separate from Bilt balances, payment status and MCP. No new keys, packages or Bilt calls.
- Use `?flyer=<id>&invite=<opaque UUID>`. A code belongs to one inviter, flyer and occurrence. Regular Share keeps its original URL.
- Add `ReferralSummary` with `flyerId`, `title`, `startsAt`, `endsAt`, `guests` and `joinedByInvite`. Exclude guest identities. Derive totals from current qualifying rows.
- Extend Backend with `createInvite(flyerId)` returning a code, `acceptInvite(flyerId, code)` returning an outcome and `listMyReferrals()` returning summaries.
- A null code or summary list signals unavailability. An empty list means no qualifying credits. Local-only `simulateGuest(flyerId, action)` accepts `add` or `undo`.
- Outcomes are `accepted`, `ineligible` and `unavailable`. Only accepted creates a new Going RSVP. Preserve ordinary RSVP, Share and Checkout paths.
- Supabase RPCs are `create_referral`, `accept_referral` and `my_referrals`. Use the authenticated UID. Never take a user ID, price or points amount from the browser.
- Applied migration 0002 adds private invite and attribution tables. Scope by flyer ID and start time. Keep cancellation history until flyer deletion. No changes to Bilt or public RSVP read policies.
- Local mode simulates distinct guests only on explicit request. Namespace saved demo activity by user, flyer and NYC night for moving seeds. Do not claim cross-device settlement.
- Approved rules and file ownership live in [S5 referrals](./s5-referrals.md). The lead alone edits App.tsx. Keep the baseline releasable if referral services fail.

### Env vars
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_MAP_STYLE_URL` (optional), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRING_API_URL`, `STRING_API_KEY`, `INGEST_SECRET`, `BILT_CHECKOUT_CLIENT_ID` (server only), `BILT_CHECKOUT_CLIENT_SECRET` (server only), `BILT_CHECKOUT_API_URL` (server only, optional).

### File map
| Area | Files |
|---|---|
| Types (exists) | `src/lib/types.ts`, `src/lib/geo.ts` |
| Pure logic | `src/lib/time.ts`, `src/lib/streak.ts`, `src/lib/filters.ts`, `src/lib/share.ts`, `src/lib/pinStyle.ts`, `src/lib/postWindow.ts`, `src/lib/bilt.ts`, `src/lib/rewards.ts` |
| Seed | `src/data/seed.ts`, `src/data/demoCatalog.ts`, `scripts/seed.ts` |
| Backend | `src/lib/backend/{types,local,supabase,index}.ts` |
| State | `src/state/useBookmarks.ts`, `src/state/useFlyerData.ts`, `src/state/useLocation.ts` |
| UI | `src/components/{FlyerMap,FlyerPin,FlyerCard,Avatar,FilterBar,FriendsGoing,PostFlyerSheet,CrawlPanel,TonightBanner,ProfileSheet}.tsx`, `src/App.tsx`, `src/index.css` |
| Schema | `supabase/migrations/0001_init.sql` |
| Functions | `netlify/functions/lib/{supabaseAdmin,normalize,jobs,biltCheckout}.ts`, `netlify/functions/lib/sources/{types,nycPermits,string,index}.ts`, `netlify/functions/{ingest-events,expire-flyers,ingest-now,bilt-checkout}.mts` |
| Production automation | `.github/workflows/deploy.yml` uses the Actions secret `NETLIFY_AUTH_TOKEN`. `scripts/demoWindow.ts` and `netlify/functions/renew-demo.mts` maintain the approved catalog separately. |
| Referral storage | `supabase/migrations/0002_referrals.sql`, `supabase/tests/referrals.sql`, `src/lib/backend/{types,local,supabase,referrals}.ts` |
| Referral logic | `src/lib/{types,inviteLinks,referralRewards,localInvites,share}.ts`, adjacent Node tests, `src/state/useReferrals.ts` |
| Referral UI | `src/components/{InvitePanel,RewardsWallet,FlyerCard,FlyerPin,ProfileSheet,DiscoveryControls}.tsx`, `src/lib/discovery.ts` |
| Docs | `.env.example`, `README.md` |
| S5 logic and matching tests | `src/lib/{partnerOffers,pinGroups,discovery,recommendations,friendActivity,saved}.ts` and adjacent `.test.ts` files |
| S5 UI | `src/components/{PinChooser,DiscoveryControls,ForYou,FriendsSheet,SavedFlyers}.tsx` plus existing UI listed above |

### Backend interface (`src/lib/backend/types.ts`)
```ts
export type GoingVisit = Pick<Flyer, 'starts_at' | 'lat' | 'lng'>
export type BackendEvent = { kind: 'rsvps' } | { kind: 'flyers' } | { kind: 'crawls' }
export interface Backend {
  readonly mode: 'local' | 'supabase'
  me(): Promise<User>                              // supabase: anonymous sign-in on first call
  setDisplayName(name: string): Promise<User>
  listUsers(): Promise<User[]>
  listFriendIds(): Promise<string[]>
  listActiveFlyers(now: Date): Promise<Flyer[]>    // ends_at > now
  createFlyer(input: NewFlyer, photo?: File): Promise<Flyer>
  listRsvps(): Promise<Rsvp[]>                     // rsvps on active flyers + all of mine
  listMyGoingVisits(): Promise<GoingVisit[]>      // starts_at, lat and lng on my Going flyers, including ended events
  listMyGoingNights(): Promise<string[]>           // nightKey of each flyer I am 'going' to, ended ones included
  setRsvp(flyerId: string, status: RsvpStatus | null): Promise<void>   // null removes
  listCrawls(): Promise<{ crawls: Crawl[]; stops: CrawlStop[] }>
  joinCrawl(crawlId: string): Promise<void>
  subscribe(onEvent: (e: BackendEvent) => void): () => void
}
```

---

## Sprints and waves

Tasks in one wave touch separate files, so each one can run as a separate subagent at the same time. The lead (main session) does all `src/App.tsx` wiring, in task order. `→` means serial. `∥` means parallel.

| Sprint (ET) | Wave | Priority | Tasks | Status |
|---|---|---|---|---|
| **[S0](./s0.md)** Fri 7–8pm | — | P0 | N1 (user steps) ∥ T0 | Done |
| **[S1](./s1.md)** Fri 8pm–1am | A | P0 | D1, D4, F1, F3a ∥ B1 (Bilt Checkout function + MCP tool discovery; runs through wave B) | Done (B1 staging session checks passed) |
| *(local map + card tonight; Bilt keys and MCP schemas validated early)* | B | P0/P1 | D2, D3 ∥ B1 (continued) | Done (B1 staging session checks passed) |
| | C | P0 | D5 | Done |
| | D | P0 | D6 | Done |
| | E (serial) | P0 | F2 → F3 → F4 | Done |
| **[S2](./s2.md)** Sat 9am–2pm | F | P0/P1 | F5 ∥ F6 → F9 ∥ F10. F9 waits for F6 (RSVPs) and F5 (both edit `FlyerMap.tsx`). Lead wires `App.tsx` serially. | Done |
| *(full Bilt slice end to end first)* | G | P0 | **B2** (Drops + Checkout, Crawl Pass + Checkout, MCP personalization, Neighbors filter), verified in local and Netlify dev | Done (live sessions opened, payment and return unverified) |
| | H | P1 | D7 ∥ F7 → F8. F7 and F8 both edit `FlyerMap.tsx`. | Done. D7 verified on Flyer production. |
| **[S3](./s3.md)** Sat 2–9pm | I | P1 | D9 (needs keys) ∥ N2 | Done (live verification passed in J) |
| *(Supabase + live web)* | J | P1/P2 | D8 (seed Supabase) ∥ N3 ∥ N4 | Done (production seeded and verified) |
| | K | P2 | N5 ∥ N6 → N7 → N8 *(test live ingest Sat 6–9pm ET and capture the live-web clip)* | Done (verified after midnight ET with approval) |
| **[S4](./s4-s5.md)** Sat 9pm–2am | L | P1/P3 | F11 ∥ N9 ∥ R1 (stretch, cut first) | Done |
| **[S5](./s4-s5.md)** initial release | M | P0 | N10 steps 1–4 | Deployed with String. Paused for N–Q. |
| **[S5 extension](./s5-features.md)** Sat | Preflight | P0 | T1a mocked Checkout session matching | B4 verified live for OPEN sessions. Completed payment pending |
| | N | P0 | B4 purchase check ∥ B3 offers ∥ F12 stacks and icons | Done locally with D10. Hosted payment pending |
| | O | P1 | F13 search and neighborhoods ∥ F14 recommendations | Done locally |
| | P | P1 | F15 Friends sheet ∥ R2 private saves | Done locally |
| | Q | P0 | T1 integration and release checks | Local and live cross-client checks passed. Hosted Checkout pending |
| **[S5 referrals](./s5-referrals.md)** Sat by noon | R | P1 | RF1 data ∥ RF2 rules and links → RF3 backend | Done. Migration applied in S |
| | S | P1 | RF4 invitation and squad ∥ RF5 sponsored map → RF6 lead wiring | Done. Includes production automation and demo renewal |
| | T | P1 | RF7 demo wallet → RF8 release checks | Published in a0c06a6. Live rollback passed |
| | U | P3 | RF9 passport progress | Deferred per parallel session. Revisit only if time permits |
| **[S6](./s6.md)** Sat 3–10pm | V | P1 | V1 stitcher → V2 card ∥ V3 habit strip | Reverted on main 2026-12-12 at the user's request. Code kept in PR #5 |
| | W | P1 | W1 migration 0003 (local only) → W2 holds and demo webhooks → W3 seat UI and Partner Console | Reverted. 0003 never applied |
| | X | P1 | X1 presence and bounce-back ∥ X2 demo presence ingestion → X3 Here Now and wallet split | Reverted |
| | Y | P1 | Y1 concurrency, race and mobile checks | Reverted |
| **[S7](./s7.md)** Optional | Z | P3 | WH1 promoter validation → WH2 checkout API → WH3 webhook and membership → WH4 demo | Live checkout and test webhook passed. Paid access, interview and rehearsal open |
| | AA | Later | WH5 account recovery → WH6 tickets, VIP and organizer onboarding | Deferred until after submission |
| **[S8](./s8.md)** Demo prep | AB | P0 | DM1 accounts → DM2 cast and fixtures | Verified both seeded email accounts through login, reload and logout. Public signup unverified |
| | AC | P0 | DM3 Bilt booking → DM4 dinner and afterparty | Venue map and full list verified locally |
| | AD | P0 | DM5 targeted invites and one accepted referral | Verified in rehearsal |
| | AE | P0 | DM6 host portfolio → DM7 Whop offer | Verified locally. DJ offer preview only |
| | AF | P0 | DM8 reset and three-minute rehearsal | Live walkthrough starts at 7 pm ET with an automatic Alex reply |
| **[S5 verification](./s5-features.md#wave-q--integration-and-release)** | Q resumes | P0 | Repeat T1 on candidate, include referral regressions | Local checks, live session matching and cross-client checks passed. Connected failed-write rollback and hosted Checkout pending |
| **[S5](./s4-s5.md)** Sun 2–8am | M resumes | P0 | N10 repeat release checks, then steps 5–8 | Preparation underway. Final build and submission on hold |

D10 expands local data after F12. Wave S seeded the [expanded catalog](./s5-features.md#d10--nyc-demo-collection) in production with separate approval.

Wave letters K and L moved: S3 now ends with wave K, S4 is wave L, and S5 is wave M.

Status as of 2026-12-12. Production enables String alongside NYC permits. Member OAuth and local personalization passed. Both guest sessions opened, but the staging password prompt blocked payment and live returns. The user owns the video and plans more features before Devpost submission.

---

## Resolved decisions (2026-12-11)

1. **Bilt HQ address:** keep the approximate Midtown point.
2. **Seed-graph trigger:** approved, with seed-user and missing-row guards. Seed Supabase in S3 (D8) right after D9.
3. **String:** usestring.ai web search + fetch API. Free signup credit, no card. The source is built against its docs and verified once a key exists.
4. **`CLAUDE.md`:** not added for now (`AGENTS.md` is the single root file).
5. **Repository:** `https://github.com/anihal/flyer.git` (private as of Dec 12), branch `main`.
