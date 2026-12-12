# Flyer MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a demo-ready, mobile-first live map of NYC events happening right now, deployed on Netlify, by 8:00am ET Sun Dec 13, 2026. The Bilt Hackathon Track is the #1 priority and leads the demo. The other tracks (Consumer/Vert, Supabase/Realtime, String/NYC live web, Netlify scheduled functions) come after it.

**Architecture:** A Vite + React SPA renders a MapLibre map with paper-flyer pins. It reads data through one `Backend` interface. A local backend serves seed data with no keys. A Supabase backend adds auth, realtime RSVPs, and photo storage. Netlify Functions ingest live NYC web events through an `EventSource` interface, so String's API can replace the first source. Scheduled functions expire old flyers.

**Tech Stack:** TypeScript, Vite 8, React 19, Tailwind 4, MapLibre GL 6, Supabase (Postgres, anonymous auth, realtime, Storage), Netlify Functions v2 + Scheduled Functions, Node 22 built-in test runner.

**Spec:** [docs/vault/Flyer.md](../../vault/Flyer.md) (product brief) and the build request in this session (stack, data model, MVP features 1–8, work order). Shared contract: this plan's "Contract" section.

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
- Add zero new Supabase tables for the Bilt track. Reuse `flyers.boosted`, `crawls`, `friendships`, and `FilterBar`.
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
- **Bilt Checkout:** runs in staging, in guest mode, pinned to one merchant. Only the server-side Netlify Function `/api/bilt-checkout` calls it. It is a hosted page: the browser leaves for `staging.biltrewards.com`, returns through a redirect, and the app confirms `COMPLETED` through the function before it changes an RSVP. See B1 for the verified API.
- **Bilt Member MCP:** `https://mcp.bilt.com/mcp`, client ID `hackathon-connector`, PKCE OAuth. Redirects are localhost-only (`http://localhost:45454/callback`, `http://127.0.0.1:45454/callback`). Live MCP runs only in local dev and demo mode. The public Netlify URL degrades to the disconnected fallback.
- **Bilt member context in the browser:** the app reads a sanitized `BiltMemberContext` from `localStorage['flyer.bilt']`, only when `import.meta.env.DEV` is true. The developer writes it from a Claude Code MCP session at demo time. It never enters the bundle, git, or the deploy.
- **Bilt track layer:** one layer across three angles. Spontaneous Bilt Drops = `boosted` flyers. Bilt Night Out = MCP personalization. New to the Neighborhood = the "Neighbors" filter and the welcome crawl.

### Env vars
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_MAP_STYLE_URL` (optional), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRING_API_URL`, `STRING_API_KEY`, `INGEST_SECRET`, `BILT_CHECKOUT_CLIENT_ID` (server only), `BILT_CHECKOUT_CLIENT_SECRET` (server only), `BILT_CHECKOUT_API_URL` (server only, optional).

### File map
| Area | Files |
|---|---|
| Types (exists) | `src/lib/types.ts`, `src/lib/geo.ts` |
| Pure logic | `src/lib/time.ts`, `src/lib/streak.ts`, `src/lib/filters.ts`, `src/lib/share.ts`, `src/lib/pinStyle.ts`, `src/lib/postWindow.ts`, `src/lib/bilt.ts` |
| Seed | `src/data/seed.ts`, `scripts/seed.ts` |
| Backend | `src/lib/backend/{types,local,supabase,index}.ts` |
| State | `src/state/useFlyerData.ts`, `src/state/useLocation.ts` |
| UI | `src/components/{FlyerMap,FlyerPin,FlyerCard,Avatar,FilterBar,FriendsGoing,PostFlyerSheet,CrawlPanel,TonightBanner,ProfileSheet}.tsx`, `src/App.tsx`, `src/index.css` |
| Schema | `supabase/migrations/0001_init.sql` |
| Functions | `netlify/functions/lib/{supabaseAdmin,normalize,jobs,biltCheckout}.ts`, `netlify/functions/lib/sources/{types,nycPermits,string,index}.ts`, `netlify/functions/{ingest-events,expire-flyers,ingest-now,bilt-checkout}.mts` |
| Docs | `.env.example`, `README.md` |

### Backend interface (`src/lib/backend/types.ts`)
```ts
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

| Sprint (ET) | Wave | Priority | Tasks |
|---|---|---|---|
| **S0** Fri 7–8pm | — | P0 | N1 (user steps) ∥ T0 |
| **S1** Fri 8pm–1am | A | P0 | D1, D4, F1, F3a ∥ B1 (Bilt Checkout function + MCP tool discovery; runs through wave B) |
| *(local map + card tonight; Bilt keys and MCP schemas validated early)* | B | P0/P1 | D2, D3 ∥ B1 (continued) |
| | C | P0 | D5 |
| | D | P0 | D6 |
| | E (serial) | P0 | F2 → F3 → F4 |
| **S2** Sat 9am–2pm | F | P0/P1 | F5 ∥ F6 → F9 ∥ F10. F9 waits for F6 (RSVPs) and F5 (both edit `FlyerMap.tsx`). Lead wires `App.tsx` serially. |
| *(full Bilt slice end to end first)* | G | P0 | **B2** (Drops + Checkout, Crawl Pass + Checkout, MCP personalization, Neighbors filter), verified in local and Netlify dev |
| | H | P1 | D7 ∥ F7 → F8. F7 and F8 both edit `FlyerMap.tsx`. |
| **S3** Sat 2–9pm | I | P1 | D9 (needs keys) ∥ N2 |
| *(Supabase + live web)* | J | P1/P2 | D8 (seed Supabase) ∥ N3 ∥ N4 |
| | K | P2 | N5 ∥ N6 → N7 → N8 *(test live ingest Sat 6–9pm ET and capture the live-web clip)* |
| **S4** Sat 9pm–2am | L | P1/P3 | F11 ∥ N9 ∥ R1 (stretch, cut first) |
| **S5** Sun 2–8am | M | P0 | N10 (freeze 4am, video, submit 7:30am) |

Wave letters K and L moved: S3 now ends with wave K, S4 is wave L, and S5 is wave M.

---

## S0 — Prove deploys, collect keys

### Task N1: Deploy hello-world and collect keys  (S0, P0, depends on: none, parallel with: T0)
**Files:** Create `.env.example`. Modify `docs/vault/playbooks/deploy.md` (real site name, status "verified").
**Interfaces:** Produces the env var names in the Contract.

- [ ] **Step 1 (user):** Run `npx netlify-cli login`. It opens a browser.
- [ ] **Step 2:** Run `npx netlify-cli sites:create --name flyer-nyc`. If the name is taken, use `flyer-nyc-2026`.
- [ ] **Step 3:** Run `npx netlify-cli deploy --build`. Expected: a "Website draft URL". Open it at 390x844 and see the dark Manhattan map.
- [ ] **Step 4:** Run `npx netlify-cli deploy --build --prod`. Expected: "Website URL: https://flyer-nyc.netlify.app" (or the chosen name).
- [ ] **Step 5 (user):** Create a Supabase project (us-east-1). Enable Authentication → Anonymous sign-ins. Increase Authentication → Rate Limits for anonymous sign-ins (shared hackathon Wi-Fi puts all phones on one IP). Copy the Project URL, anon key, and service_role key.
- [ ] **Step 6:** Write `.env.example` with all 11 vars, empty values, and one comment each. Mark `VITE_` vars "browser" and the rest "server only". Mark `VITE_MAP_STYLE_URL`, `STRING_*`, and `BILT_CHECKOUT_API_URL` optional. Comment that `BILT_CHECKOUT_*` are staging credentials.
- [ ] **Step 7 (user):** Fill `.env`. Generate `INGEST_SECRET` with `openssl rand -hex 24`. Run `npx netlify-cli env:import .env`. Verify with `npx netlify-cli env:list` (names only).
- [ ] **Step 8:** Commit: `git add .env.example docs/vault/playbooks/deploy.md` → "Add env example and record Netlify site".

### Task T0: Tooling for shared code and tests  (S0, P0, depends on: none, parallel with: N1)
**Files:** Modify `tsconfig.app.json`, `tsconfig.node.json`, `src/lib/geo.ts`.
**Interfaces:** Produces: test files under `src/` and `.mts` functions are typechecked by `npx tsc -b`. `geo.ts` imports cleanly under Node.

- [ ] **Step 1:** In `tsconfig.app.json`, add `"exclude": ["src/**/*.test.ts"]` and ensure `"allowImportingTsExtensions": true` and `"verbatimModuleSyntax": true` are set.
- [ ] **Step 2:** In `tsconfig.node.json`, set `include` to `["vite.config.ts", "netlify/**/*.ts", "netlify/**/*.mts", "scripts/**/*.ts", "src/**/*.test.ts"]`, and ensure `"allowImportingTsExtensions": true` and `"verbatimModuleSyntax": true` are set.
- [ ] **Step 3:** In `src/lib/geo.ts`, read `import.meta.env?.VITE_MAP_STYLE_URL`. If the node config still fails to typecheck, add `/// <reference types="vite/client" />` to `geo.ts`.
- [ ] **Step 4:** Run `node -e "import('./src/lib/geo.ts').then(m => console.log(m.MAP_STYLE_URL))"`. Expected: the CARTO URL, no TypeError.
- [ ] **Step 5:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 6:** Commit: `git add tsconfig.app.json tsconfig.node.json src/lib/geo.ts` → "Typecheck tests and functions; make geo.ts Node-safe".

- [x] **Phase-exit vault update** (2026-12-11, `docs/vault/sessions/2026-12-11.md`)

---

## S1 — Foundations, the live local map, and Bilt Checkout + MCP discovery

### Task D1: Time helpers  (S1 wave A, P0, depends on: T0)
**Files:** Create `src/lib/time.ts`. Test `src/lib/time.test.ts`.
**Interfaces:** Consumes `Flyer`. Produces `isActive(f, now): boolean`, `isHappeningNow(f, now): boolean`, `isStartingSoon(f, now, withinMin = 60): boolean`, `formatWindow(f, now): string`, `nightKey(d: Date): string`, `nyDateParts(d: Date): { year: number; month: number; day: number; hour: number; minute: number }`.

- [ ] **Step 1: Write the failing tests.** Use explicit ISO timestamps with `-05:00` (EST) / `-04:00` (EDT) offsets so tests pass identically in UTC, PST, and EST.
```ts
assert.equal(nightKey(new Date('2026-12-11T23:30:00-05:00')), '2026-12-11')
assert.equal(nightKey(new Date('2026-12-12T04:59:00-05:00')), '2026-12-11')
assert.equal(nightKey(new Date('2026-12-12T05:00:00-05:00')), '2026-12-12')
assert.equal(nightKey(new Date('2027-01-01T01:00:00-05:00')), '2026-12-31')
// isActive false when ends_at === now; isHappeningNow true at starts_at, false at ends_at
// isStartingSoon: now+60 true, now+61 false, starts_at === now false
assert.equal(formatWindow(fl('21:00', '23:30'), at('22:00')), 'Now · until 11:30pm')
assert.equal(formatWindow(fl('21:00', '01:00'), at('20:35')), 'in 25 min · 9pm–1am')
assert.equal(formatWindow(fl('23:00', '02:00'), at('20:00')), 'Later · 11pm–2am')
assert.equal(formatWindow(fl('18:00', '19:00'), at('20:00')), 'Ended')
```
- [ ] **Step 2:** Run `node --test src/lib/time.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement in `src/lib/time.ts`. Compute `nyDateParts` with `Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, ... })` (handle hour `'24'` as `0`). Use `nyDateParts` in both `nightKey` and `formatWindow` so labels and nights always reflect NYC time. Build time labels by hand: lowercase am/pm, drop `:00`. Compare timestamps with `Date.parse`.
- [ ] **Step 4:** Run the test, then `npx tsc -b` and `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/time.ts src/lib/time.test.ts` → "Add NYC-timezone time helpers: active, now, soon, window label, nightKey".

### Task D4: Share  (S1 wave A, P0, depends on: T0)
**Files:** Create `src/lib/share.ts`. Test `src/lib/share.test.ts`.
**Interfaces:** Produces `flyerShareUrl(id: string, origin: string): string` and `shareFlyer(f: Flyer): Promise<'shared' | 'copied'>`.

- [ ] **Step 1: Write the failing tests.** `flyerShareUrl('abc', 'https://flyer.app') === 'https://flyer.app/?flyer=abc'`. Stub `globalThis.navigator` with `Object.defineProperty(..., { configurable: true })`:
  - With `share`: resolves `'shared'`, and the shared url ends with `?flyer=<id>`.
  - Without `share`: calls `clipboard.writeText(url)` and resolves `'copied'`.
  - With `share` rejecting `AbortError`: resolves `'shared'` and does not copy.
- [ ] **Step 2:** Run `node --test src/lib/share.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with a local structural `ShareNav` type, because Node's `Navigator` type has no `share`. Read the origin from `globalThis.location?.origin`. Throw a clear error if both share and clipboard are missing.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/share.ts src/lib/share.test.ts` → "Add flyer share with clipboard fallback".

### Task F1: useLocation hook  (S1 wave A, P0, depends on: none)
**Files:** Create `src/state/useLocation.ts`.
**Interfaces:** Produces `useLocation(): { origin: LngLat; source: 'gps' | 'fallback' }`.

- [ ] **Step 1:** Implement the hook.
  - Start at `{ origin: FALLBACK_LOCATION, source: 'fallback' }`.
  - Call `navigator.geolocation.watchPosition` with `{ enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }`.
  - Ignore moves under 25 m (`distanceMeters`).
  - On error, keep the fallback and `console.info` the reason.
  - Guard against undefined `navigator.geolocation`. Clear the watch on unmount.
- [ ] **Step 2:** Run `npx tsc -b` and `npm run lint`. Expected: both pass. (Browser behavior is verified in F5.)
- [ ] **Step 3:** Commit: `git add src/state/useLocation.ts` → "Add useLocation hook with GPS and fallback".

### Task F3a: Pin style helpers  (S1 wave A, P0, depends on: T0)
**Files:** Create `src/lib/pinStyle.ts`. Test `src/lib/pinStyle.test.ts`.
**Interfaces:** Produces `pinRotationDeg(id: string): number` (deterministic, in [-6, 6]) and `pinDelayMs(index: number): number` (`min(index * 40, 1200)`).

- [ ] **Step 1:** Write failing tests:
  - The same id gives the same angle.
  - 200 random ids all fall within ±6.
  - `pinDelayMs(0) === 0` and `pinDelayMs(100) === 1200`.
- [ ] **Step 2:** Run `node --test src/lib/pinStyle.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with a string hash (for example FNV-1a) mapped to the range.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/pinStyle.ts src/lib/pinStyle.test.ts` → "Add deterministic pin rotation and stagger helpers".

### Task B1: Bilt Checkout function and MCP setup  (S1 waves A–B, P0, depends on: T0, N1. Parallel with: D1–D5; it creates only new files. Needs Bilt staging keys.)
**Files:** Create `netlify/functions/bilt-checkout.mts`, `netlify/functions/lib/biltCheckout.ts`, `netlify/functions/lib/biltCheckout.test.ts`, `src/lib/bilt.ts`.
**Interfaces:** Produces:
```ts
// netlify/functions/lib/biltCheckout.ts
type BiltItemType = 'drop' | 'crawl'
interface BiltCheckoutRequest { itemType: BiltItemType; id: string; title: string }
interface BiltCheckoutEnv { clientId?: string; clientSecret?: string; apiUrl?: string; siteOrigin: string }
interface BiltCheckoutSession { sessionId: string; checkoutUrl: string }
createBiltCheckout(body: unknown, env: BiltCheckoutEnv, fetchFn: typeof fetch = fetch): Promise<Response>   // POST
getBiltCheckoutStatus(sessionId: string, env: BiltCheckoutEnv, fetchFn: typeof fetch = fetch): Promise<Response>   // GET → { status }

// src/lib/bilt.ts
interface BiltPartner { name: string; neighborhood: string | null; offer: string | null; url: string }   // url: https://www.bilt.com/rewards/merchant/<id>
interface BiltMemberContext { connected: boolean; pointsBalance: number | null; tierName: string | null; nextTierName: string | null; pointsToNextTier: number | null; neighborhood: string | null; partners: BiltPartner[] }   // partners: at most 3
BILT_DISCONNECTED: BiltMemberContext   // connected false, nullable fields null, partners []
parseBiltMemberContext(raw: unknown): BiltMemberContext   // invalid input → BILT_DISCONNECTED
loadBiltMemberContext(): BiltMemberContext                 // DEV + localStorage['flyer.bilt'] only
startBiltCheckout(req: BiltCheckoutRequest, fetchFn: typeof fetch = fetch): Promise<BiltCheckoutSession>
confirmBiltCheckout(sessionId: string, fetchFn: typeof fetch = fetch): Promise<boolean>   // true only when status is COMPLETED
```
- `bilt-checkout.mts` exports `config: Config = { path: '/api/bilt-checkout' }` and a thin default handler. `POST` calls `createBiltCheckout`. `GET ?sessionId=<uuid>` calls `getBiltCheckoutStatus`. `siteOrigin` is `process.env.URL` in deploys and the request origin in `netlify dev`. The client never sends redirect URLs.
- Status codes: 405 for other methods, 400 for an invalid body or `sessionId`, 500 when `BILT_CHECKOUT_CLIENT_ID` or `BILT_CHECKOUT_CLIENT_SECRET` is unset (fail closed), 502 when Bilt rejects the call.
- The response never contains the client secret, the access token, or a raw Bilt error body.

**Bilt Checkout API (developers.bilt.com, Checkout SDK quick start; verified live in staging 2026-12-11):**
- It is a hosted page with a redirect. There is no front-end SDK and no new dependency.
- Token: `POST https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token`, form body `grant_type=client_credentials`, `client_id`, `client_secret`. The token lasts 15 min. Mint one per invocation.
- API base: `https://staging.partnerapi.biltrewards.com` (the `BILT_CHECKOUT_API_URL` default).
- Create: `POST /partner/checkout/v1/checkout-sessions`, headers `Authorization: Bearer <token>` and `Idempotency-Key: <uuid per attempt>`. Body:
  ```json
  { "integratorCustomerId": "flyer_guest", "orderId": "flyer_<itemType>_<id>_<epochMs>",
    "lineItems": [{ "integratorSkuId": "flyer_drop" | "flyer_crawl_pass", "title": "<title>", "lineItemType": "PRODUCT",
                    "quantity": 1, "unitPriceCents": 100, "amountCents": 100, "currency": "USD" }],
    "redirectOverrides": { "paymentSuccess": "<siteOrigin>/?flyer=<id>&bilt_claimed=drop",
                           "sessionCancel": "<siteOrigin>/", "sessionExpired": "<siteOrigin>/" } }
  ```
  For a crawl, `paymentSuccess` is `<siteOrigin>/?crawl=<id>&bilt_claimed=crawl`. Redirect URLs must be `https` or `http://localhost`. The merchant is pinned to the client, so the body has no merchant field.
- Response: `200` with `data.sessionId`, `data.launchCode`, and `data.status: "OPEN"`.
- Checkout page: `https://staging.biltrewards.com/checkout/{sessionId}#launchCode={launchCode}`. The launch code is single-use and expires in about 5 min, so open it at once.
- Completion signal (locked): the redirect. After payment, Bilt sends the browser to `paymentSuccess` with `sessionId` added to the query. A redirect is not proof of payment, so confirm with `GET /partner/checkout/v1/checkout-sessions/{sessionId}` → `data.status === "COMPLETED"`. Webhooks need Bilt-side registration, so we do not use them.
- Staging test card: Visa `4111 1111 1111 1111`, exp `03/30`, CVC `737`, any name. No real money moves.

- [x] **Step 1 (user + lead):** Read the docs and fill the env vars. Done 2026-12-11: `.env` has the 3 `BILT_CHECKOUT_*` vars, a live token mint and session create returned `200 OPEN`, and the completion signal is the redirect. Remaining user step: `npx netlify-cli env:import .env`.
- [ ] **Step 2:** Write failing tests in `biltCheckout.test.ts` with a fake `fetchFn`:
  - Missing client ID or secret → 500, and `fetchFn` is never called.
  - Body without `itemType`, `id`, or `title`, or with an unknown `itemType` → 400.
  - A valid `drop` body mints a token with `grant_type=client_credentials`, then posts one line item with `integratorSkuId: 'flyer_drop'`, the Flyer `title`, an `Idempotency-Key`, and `paymentSuccess` = `<siteOrigin>/?flyer=<id>&bilt_claimed=drop`. A `crawl` body uses `flyer_crawl_pass` and `?crawl=<id>&bilt_claimed=crawl`.
  - The response JSON is exactly `{ sessionId, checkoutUrl }`, and `checkoutUrl` is `https://staging.biltrewards.com/checkout/<sessionId>#launchCode=<code>`.
  - `getBiltCheckoutStatus` with a non-UUID `sessionId` → 400. With a UUID, it returns `{ status }` from the session read.
  - A token or session error (401, 403, 404, 5xx) → 502. The response body contains neither the secret nor the token.
- [ ] **Step 3:** Run `node --test netlify/functions/lib/biltCheckout.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement `biltCheckout.ts` and `bilt-checkout.mts`. Use `AbortSignal.timeout(8000)` on each Bilt call. Log only status codes, not bodies or tokens.
- [ ] **Step 5:** Implement `src/lib/bilt.ts`. `startBiltCheckout` calls `POST /api/bilt-checkout` and throws on a non-2xx status. `confirmBiltCheckout` calls `GET /api/bilt-checkout?sessionId=` and returns `status === 'COMPLETED'`. `loadBiltMemberContext` returns `BILT_DISCONNECTED` in production builds and on any parse error.
- [ ] **Step 6:** Connect the Bilt Member MCP in Claude Code:
  1. Run `claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp`.
  2. Run `/mcp` and sign in with the demo Bilt member.
  3. Done 2026-12-11. The tool mapping is below and in `docs/vault/decisions.md`:
     - `get_loyalty_user` → `pointsBalance` = `availablePoints`, `tierName` = `currentTierName`, `nextTierName` = `nextTierName`, `pointsToNextTier` = `nextTierPointThreshold - tierPoints` (floor 0).
     - `omnisearch` with `categories: ["DINING"]`, `location_name: "<neighborhood>, New York"`, and `page_size: 3` → `partners`. Each partner takes `name`, `address.neighborhood`, the first `offers[].text` whose `value_type` is `EARN_POINTS` (else `null`), and the URL from `markdown_link`. Set `neighborhood` to `search_location.value`.
     - The member's loyalty data has no home-neighborhood field. The demo passes the neighborhood (for example, "Lower East Side") to `omnisearch`.
     - `get_latest_reservations` gives reservation history only. It is not used.
  4. At demo time, run those 2 tools in Claude Code. Write only the mapped fields as JSON to `localStorage['flyer.bilt']` in the dev browser. Do not store `loyaltyId` or other raw fields.
  5. Do not paste real member values into the repo, logs, or the vault. Use at most a few tool calls per demo run (limit: 60/min, token: 15 min).
- [ ] **Step 7: Verify** with `npx netlify-cli dev`:
  - `curl -s -o /dev/null -w '%{http_code}' localhost:8888/api/bilt-checkout` → `405`.
  - `curl -s -X POST -H 'content-type: application/json' -d '{"itemType":"drop","id":"x","title":"Test"}' localhost:8888/api/bilt-checkout` → JSON with `checkoutUrl` on `staging.biltrewards.com`.
  - Open that `checkoutUrl` and pay with the test card. The browser lands on `localhost:8888/?flyer=x&bilt_claimed=drop&sessionId=<id>`.
  - `curl -s 'localhost:8888/api/bilt-checkout?sessionId=<id>'` → `{"status":"COMPLETED"}`.
  - With the Bilt vars unset, the POST → `500`.
  - If `/api/bilt-checkout` returns 404, the `/api/*` rewrite in `netlify.toml` is shadowing the v2 `config.path` route. Remove that rewrite (every function uses `config.path`), then rerun these checks.
- [ ] **Step 8:** Run `node --test`, `npx tsc -b`, `npm run lint`, `npm run build`. Expected: all pass. Then commit: `git add netlify/functions/bilt-checkout.mts netlify/functions/lib/biltCheckout.ts netlify/functions/lib/biltCheckout.test.ts src/lib/bilt.ts docs/vault/decisions.md` → "Add Bilt Checkout staging function and member context type".

### Task D2: Streak  (S1 wave B, P1, depends on: D1)
**Files:** Create `src/lib/streak.ts`. Test `src/lib/streak.test.ts`.
**Interfaces:** Consumes `nightKey`. Produces `computeStreak(goingNightKeys: string[], today: Date): number`.

- [ ] **Step 1:** Write failing tests with `today = new Date('2026-12-11T22:00:00-05:00')`:
  - `['2026-12-11','2026-12-10','2026-12-09']` → 3.
  - `['2026-12-10','2026-12-09','2026-12-08']` → 3 (the streak ends last night).
  - `['2026-12-09']` → 0. `[]` → 0. `['2026-12-11','2026-12-11']` → 1.
  - `today = new Date('2026-12-12T02:00:00-05:00')` with `['2026-12-11','2026-12-10']` → 2.
  - `today = new Date('2026-12-01T21:00:00-05:00')` with `['2026-12-01','2026-11-30']` → 2.
- [ ] **Step 2:** Run `node --test src/lib/streak.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement:
  - Put the keys in a `Set`, then set `k = nightKey(today)`.
  - If `k` is missing, step back one night. If that is missing too, return 0.
  - Otherwise count back while `k` is present, capped at 366 iterations.
  - Step back with `Date.UTC` day arithmetic, so DST cannot skip a day.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/streak.ts src/lib/streak.test.ts` → "Add nights-out streak".

### Task D3: Filters  (S1 wave B, P0, depends on: D1)
**Files:** Create `src/lib/filters.ts`. Test `src/lib/filters.test.ts`.
**Interfaces:** Produces `type FilterId = 'now' | 'soon' | 'walk'`, `WALK_RADIUS_M = 1200`, and `applyFilters(flyers: Flyer[], active: ReadonlySet<FilterId>, now: Date, origin: LngLat): Flyer[]`.

- [ ] **Step 1:** Write failing tests on this fixture:
  - A: now, 300 m away.
  - B: soon, 2 km away.
  - C: ended.
  - D: later, boosted.
  - E: now, 1199 m away.
  
  Expected results:
  - `{}` → `['D','A','E','B']`. C is never returned.
  - `{'now'}` → `['A','E']`.
  - `{'now','soon'}` → `['A','E','B']` (OR).
  - `{'walk'}` excludes B.
  - `{'soon','walk'}` → `[]`.
  - The input array is not mutated.
- [ ] **Step 2:** Run `node --test src/lib/filters.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement as `filter` and then a sort on a copy.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/filters.ts src/lib/filters.test.ts` → "Add flyer filters".

### Task D5: Seed data  (S1 wave C, P0, depends on: D1, D2, D3)
**Files:** Create `src/data/seed.ts`. Test `src/data/seed.test.ts`.
**Interfaces:** Produces:
- `DEMO_ME_ID: string`.
- `SEED_USER_IDS: readonly string[]`, which must match the D7 trigger.
- `type SeedData = { users; flyers; rsvps; friendships; crawls; crawlStops }`.
- `buildSeedData(now: Date): SeedData`.

- [ ] **Step 1:** Write failing tests with `now = new Date('2026-12-11T21:07:00-05:00')`:
  - Two calls to `buildSeedData` are `deepEqual`.
  - Ids:
    - All ids are unique.
    - Every id matches `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/`.
  - Flyer counts:
    - At least 8 pass `isHappeningNow`.
    - At least 8 pass `isStartingSoon(f, now, 60)`.
    - At least 28 pass `isActive`.
    - At least 8 active flyers are within `WALK_RADIUS_M` of `FALLBACK_LOCATION`.
  - Every vibe is in `VIBES`, and every flyer has `ends_at > starts_at`.
  - Every RSVP, friendship, and stop references an existing id. Every crawl stop is an active flyer.
  - Mapping the demo user's 'going' RSVPs on ended flyers through `nightKey` and `computeStreak` gives 3. The same holds at `new Date('2026-12-12T02:00:00-05:00')`.
  - At least one friend of the demo user is 'going' to a now-flyer.
- [ ] **Step 2:** Run `node --test src/data/seed.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the seed data:
  - **Ids:** `seedId(kindHex, n)` → `00000000-0000-4000-8000-<kind><n padded>`.
  - **Timing:** floor `now` to 15 min. "Now" flyers start −30 to −120 min and end +60 to +240 min. "Soon" flyers start +15 to +55 min. "Later" flyers start +90 min to +5 h.
  - **Places:** about 30 active flyers across LES, East Village, West Village, SoHo, Chelsea, Flatiron, Midtown and Williamsburg, all vibes, with 3–4 boosted. Use invented venue names and accurate street coordinates.
  - **Past flyers:** at 9pm ET on each of the 3 previous NYC nights, `source: 'user'`.
  - **People:** 8 users, including "You". The demo user has 5 friends.
  - **Crawls:** 2, with 3–4 close LES stops each and ETAs 45 min apart. Title one crawl "First Friday in {Neighborhood}" (an invented neighborhood-level name, no real venue), so D8 seeds Supabase with the final title. B2 reuses this crawl.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/data/seed.ts src/data/seed.test.ts` → "Add deterministic demo seed data".

### Task D6: Backend interface and local backend  (S1 wave D, P0, depends on: D5)
**Files:** Create `src/lib/backend/types.ts`, `src/lib/backend/local.ts`, `src/lib/backend/index.ts`. Test `src/lib/backend/local.test.ts`.
**Interfaces:** Produces the Contract `Backend` and `BackendEvent`, plus `createLocalBackend(now?: Date): Backend`, `getBackend(): Backend`, and `pickBackendMode(env: { url?: string; key?: string }): 'local' | 'supabase'`.

- [ ] **Step 1:** Write failing tests:
  - `(await b.me()).id === DEMO_ME_ID`.
  - `listActiveFlyers(now)` has no flyer with `ends_at <= now`.
  - `setRsvp(id, 'going')` then `setRsvp(id, null)`: each change shows in `listRsvps()`.
  - `createFlyer(input)` returns `source 'user'` and `created_by === DEMO_ME_ID`, and the flyer is listed.
  - With a `globalThis.localStorage` Map shim, a second `createLocalBackend()` still sees the created flyer (and any `blob:` image_url is stripped on hydrate so it does not render a broken image).
  - `joinCrawl(c)` gives 'going' on every stop.
  - `listMyGoingNights()` contains the 3 past seed nights.
  - With `mock.timers.enable({ apis: ['setTimeout'] })`, ticking 20000 ms calls the callback with `{ kind: 'rsvps' }`. The new RSVP comes from a friend, on a flyer within `WALK_RADIUS_M` of `FALLBACK_LOCATION`. Unsubscribing clears the timer.
  - `pickBackendMode({})` → 'local'. `pickBackendMode({ url: 'x' })` → 'local'. With both set → 'supabase'.
- [ ] **Step 2:** Run `node --test src/lib/backend/local.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement:
  - Keep state in a closure; do not use module globals.
  - Guard storage access with `typeof localStorage === 'undefined'` and wrap `localStorage.setItem` in `try/catch` (quota safety).
  - Persist only my flyers, my RSVPs, and my name, under the key `flyer:local:v1`. Strip `blob:` URLs on hydrate (or do not persist them) so reloads never show broken images.
  - Turn an in-session photo into a URL with `URL.createObjectURL` when it exists.
  - `index.ts` caches one instance. Until D9 lands, it always picks local and keeps a TODO for supabase.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add src/lib/backend/types.ts src/lib/backend/local.ts src/lib/backend/index.ts src/lib/backend/local.test.ts` → "Add backend interface and local seed backend".

### Task F2: useFlyerData hook  (S1 wave E, P0, depends on: D1, D2, D6)
**Files:** Create `src/state/useFlyerData.ts`.
**Interfaces:** Produces `useFlyerData(): FlyerData`:
```ts
export interface FlyerData {
  loaded: boolean                 // true after initial load resolves
  me: User | null; users: User[]; friendIds: string[]
  flyers: Flyer[]                 // isActive(f, now) only
  rsvps: Rsvp[]; crawls: Crawl[]; stops: CrawlStop[]
  streak: number                  // computeStreak(myGoingNights, now)
  nightsOut: number               // count of distinct keys from myGoingNights
  now: Date                       // ticks every 60 s
  error: string | null            // initial load failure
  refresh(): Promise<void>
  setRsvp(flyerId: string, status: RsvpStatus | null): Promise<void>   // optimistic, reverts on failure
  createFlyer(input: NewFlyer, photo?: File): Promise<Flyer>
  joinCrawl(crawlId: string): Promise<void>
  setDisplayName(name: string): Promise<void>
  lastEvent: { kind: 'friend-going'; userId: string; flyerId: string } | { kind: 'friend-posted'; userId: string; flyerId: string } | null
}
```
- [ ] **Step 1:** Implement the hook:
  - Load with `Promise.all`, then set `loaded = true`.
  - On a `BackendEvent`, refetch only that slice; when `kind === 'rsvps'`, also refetch `listMyGoingNights()` so `streak` and `nightsOut` update live.
  - In `setRsvp`, update `rsvps` optimistically and refresh `listMyGoingNights()` after it resolves (revert on error).
  - Derive `lastEvent` by diffing the old and new slices for rows from friends.
  - Use a cancelled flag, so StrictMode does not set state twice.
  - Unsubscribe on unmount.
- [ ] **Step 2:** Run `npx tsc -b` and `npm run lint`. Expected: both pass. (Browser checks happen in F3–F10.)
- [ ] **Step 3:** Commit: `git add src/state/useFlyerData.ts` → "Add useFlyerData hook with realtime refetch and 60 s tick".

### Task F3: Live map with paper-flyer pins  (S1 wave E, P0, depends on: F1, F2, F3a)
**Files:** Create `src/components/FlyerMap.tsx`, `src/components/FlyerPin.tsx`. Modify `src/App.tsx`, `src/index.css`.
**Interfaces:**
- `FlyerPin` props: `{ flyer: Flyer; now: Date; index: number; selected: boolean; goingCount: number; onSelect(id: string): void }`.
- `FlyerMap` props: `{ flyers: Flyer[]; now: Date; origin: LngLat; selectedId: string | null; goingCounts: ReadonlyMap<string, number>; onSelect(id: string | null): void; route?: LngLat[]; pickMode?: boolean; picked?: LngLat | null; onPick?(p: LngLat): void; walkRadiusM?: number }`.

- [ ] **Step 1:** In `FlyerMap`, create the map once with `MAP_STYLE_URL`, zoom 14, and `attributionControl: { compact: true }`. Track `styleLoaded` via `map.once('load', () => setStyleLoaded(true))` for future overlay effects.
  - Keep a `Map<id, { marker, el }>`.
  - Diff it when `flyers` changes. Add `maplibregl.Marker({ element: el, anchor: 'bottom' })` for new ids and remove missing ones.
  - Keep outer `el` free of CSS transforms/animations (MapLibre owns `el.style.transform`). Control stacking by setting `el.style.zIndex` (`30` selected, `20` boosted, `10` default).
  - Render each pin into its `el` with `createPortal`.
  - A click on the map background calls `onSelect(null)`.
- [ ] **Step 2:** Build the pin as a `<button aria-label={title}>` that calls `e.stopPropagation()` on click. It is a 96px paper card (`bg-paper text-ink`). Apply rotation, scale, and animations to this inner `<button>` (not `el`).
  - **Text:** the title in `font-display` 12px, clamped to 2 lines, and a vibe tag in `font-hand`.
  - **Tape:** a translucent volt tape strip. The rotation comes from `pinRotationDeg`.
  - **Happening now:** a hot pulse ring (`flyer-pulse`, 1.6 s, infinite).
  - **Soon:** a volt chip with text "in 25 min".
  - **Boosted:** scale 1.25, hot tape.
  - **Selected:** rotation 0, scale +10%.
  - **Going badge:** shows "{n} going" when `goingCount > 0`.
- [ ] **Step 3:** Add a `pin-drop` keyframe in `index.css`:
  - Motion: from -40px and opacity 0, overshoot by 6px, then come to rest.
  - Timing: 450 ms with `cubic-bezier(.34,1.56,.64,1)`, delayed by `pinDelayMs(index)`.
  - It plays only when a marker is added.
  - Disable it under `prefers-reduced-motion`.
- [ ] **Step 4:** Build the `App.tsx` skeleton:
  - State: `selectedId`, `filters: Set<FilterId>`, `sheet: 'none' | 'post' | 'profile' | 'crawl'`, and `pickMode`.
  - The "FLYER" wordmark sits at `top: max(16px, env(safe-area-inset-top))`.
  - Leave one comment per later mount point: `{/* FilterBar */}`, `{/* FlyerCard */}`, `{/* PostFlyerSheet */}`, `{/* CrawlPanel */}`, `{/* TonightBanner */}`, `{/* ProfileSheet */}`.
- [ ] **Step 5: Verify** with `npm run dev` and Playwright at 390x844:
  - At least 20 `button` pins.
  - Screenshots at 300 ms and at 2 s show the drop-in.
  - At least one pulsing pin, and one visibly larger boosted pin.
  - No MapLibre worker errors in the console.
- [ ] **Step 6:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 7:** Commit: `git add src/components/FlyerMap.tsx src/components/FlyerPin.tsx src/App.tsx src/index.css` → "Render live flyer pins on dark map with drop-in and pulse".

### Task F4: Flyer card, share, deep link  (S1 wave E, P0, depends on: F3, D4)
**Files:** Create `src/components/FlyerCard.tsx`, `src/components/Avatar.tsx`. Modify `src/App.tsx`.
**Interfaces:**
- `Avatar` props: `{ user: Pick<User, 'name' | 'avatar_url'>; size?: 24 | 32 | 48 }`. It shows initials on a color hashed from the name.
- `FlyerCard` props: `{ flyer: Flyer; now: Date; origin: LngLat; rsvpSlot?: ReactNode; onClose(): void }`.

- [ ] **Step 1:** Build the bottom sheet:
  - Layout: `max-h-[60vh]`, safe-area bottom padding, slide-up in 220 ms.
  - Content:
    - The image, if there is one.
    - The title.
    - `formatWindow`, with a hot "LIVE" dot when the flyer is happening now.
    - A vibe chip, the address, and "{m} min walk · {km} km".
    - Buttons: "Share", and "Source ↗" when `source_url` exists.
- [ ] **Step 2:** Share calls `shareFlyer` and shows a 2 s "Link copied" toast for `'copied'`. Swallow a user cancel, with a comment that says why.
- [ ] **Step 3:** When a pin is selected, call `map.easeTo({ center, offset: [0, -180], duration: 500 })`.
- [ ] **Step 4:** Deep link:
  - Read `?flyer=` once `loaded === true` (never before initial load finishes).
  - If the flyer is not active, toast "That flyer has ended".
  - Sync `selectedId` to the URL with `history.replaceState`.
  - If the selected flyer drops out of `flyers`, close the card and toast "That one just ended".
- [ ] **Step 5: Verify** in Playwright:
  - Click the first seed pin. The card shows its title, "min walk", and "Share".
  - Click "Share". "Link copied" shows.
  - `/?flyer=<that id>` opens the card on load without false "ended" toast.
  - `/?flyer=bogus` shows "That flyer has ended".
- [ ] **Step 6:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/FlyerCard.tsx src/components/Avatar.tsx src/App.tsx` → "Add flyer card with share and deep link".

- [ ] **Phase-exit vault update**

---

## S2 — The full Bilt slice end to end, then posting and schema

### Task F5: Filters, location, count chip  (S2 wave F step 1, P1 and a P0 prerequisite for B2, depends on: F1, F3, D3. Parallel with: F6.)
**Files:** Create `src/components/FilterBar.tsx`. Modify `src/App.tsx`, `src/components/FlyerMap.tsx` (walk circle and "you" dot, in their own `useEffect`).
**Interfaces:** `FilterBar` props: `{ active: ReadonlySet<FilterId>; onToggle(id: FilterId): void; count: number; source: 'gps' | 'fallback'; hasCrawls: boolean; onOpenCrawls(): void }`.

- [ ] **Step 1:** Build the filter chips:
  - Labels: "Happening now", "Starting soon", "Walking distance", and "Crawls" when `hasCrawls` is true.
  - The chips scroll horizontally. Each chip is at least 40px tall.
  - Active chips are `bg-volt text-ink`.
- [ ] **Step 2:** Add the count chip:
  - Text: "{n} things happening near you", or "{n} happening right now" when only `now` is active.
  - It counts up over 600 ms on the first load.
  - With `source === 'fallback'`, show the note "Using Midtown — location off" only after a geolocation error or 9 s with no fix. Do not show it while the permission prompt is open. Keep the F1 interface (`'gps' | 'fallback'`).
- [ ] **Step 3:** App computes `visible = applyFilters(flyers, filters, now, origin)`. When `walk` is active and `styleLoaded` is true, `FlyerMap` draws a volt circle (a 64-point polygon, `WALK_RADIUS_M`) and a blue "you" dot.
- [ ] **Step 4: Verify** in Playwright:
  - Grant geolocation at Union Square (40.7359, -73.9911). The map eases to Union Square on the first GPS fix (`FlyerMap` only uses `origin` at creation today, so add this effect). Turning on "Walking distance" lowers the count, the circle shows, and there is no note.
  - With no permission, the note appears within 9 s.
  - With "Happening now" on, every pin pulses.
- [ ] **Step 5:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/FilterBar.tsx src/components/FlyerMap.tsx src/App.tsx` → "Add now/soon/walk filters with location and count chip".

### Task F6: I'm going and friends going  (S2 wave F step 1, P1 and a P0 prerequisite for B2, depends on: F4. Parallel with: F5.)
**Files:** Create `src/components/FriendsGoing.tsx`. Modify `src/App.tsx`.
**Interfaces:** `FriendsGoing` props: `{ flyerId: string; rsvps: Rsvp[]; users: User[]; friendIds: string[]; meId: string | null; onToggle(): void }`.

- [ ] **Step 1:** Build the RSVP button:
  - Not going: "I'm going" (hot, full width).
  - Going: "Going ✓" (volt).
  - Disable the button while the call is pending.
- [ ] **Step 2:** Show who is going:
  - Up to 5 stacked Avatars: "You" first, then friends, then others, then "+N".
  - The line reads "Maya, Theo + 4 going", with friends named first.
- [ ] **Step 3:** App passes `FriendsGoing` as `rsvpSlot`, and passes `goingCounts` to `FlyerMap`. A badge that grows pops for 300 ms.
- [ ] **Step 4: Verify** in Playwright:
  - Click "I'm going". The button reads "Going ✓" and "You" shows.
  - Reload. The RSVP is still there.
  - Wait 25 s. A pin badge goes up with no reload.
- [ ] **Step 5:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/FriendsGoing.tsx src/App.tsx` → "Add one-tap RSVP and live friends-going avatars".

### Task F9: Crawl mode  (S2 wave F step 2, P0, depends on: F6, and F5 because both edit `FlyerMap.tsx`. Parallel with: F10.)
**Files:** Create `src/components/CrawlPanel.tsx`. Modify `src/components/FlyerMap.tsx` (route layer, in its own `useEffect`) and `src/App.tsx`.
**Interfaces:** `CrawlPanel` props: `{ crawl: Crawl; stops: CrawlStop[]; flyers: Flyer[]; now: Date; joined: boolean; onJoin(): Promise<void>; onSelectStop(id: string): void; onClose(): void }`.

- [ ] **Step 1:** The "Crawls" chip opens the panel for the first crawl. When a flyer is a crawl stop, its card shows "Part of {crawl title}".
- [ ] **Step 2:** The panel lists the stops by `position`:
  - Each stop shows a numbered circle, the title, and "ETA 9:30pm".
  - Ended stops are struck through.
  - The panel is about 45% of the screen height.
- [ ] **Step 3:** Draw the route (gated on `styleLoaded`):
  - A GeoJSON source `crawl-route` with a line layer: hot, width 4, `dasharray [1.5, 1]`.
  - The line runs through the active stops in order. The stop pins show their numbers.
  - Add the layer after `styleLoaded` is true and update it with `setData`.
  - Call `fitBounds` with 60px padding plus room for the panel.
- [ ] **Step 4:** "Join crawl" calls `joinCrawl`, and then the button reads "You're on the crawl ✓". `joined` means every active stop has my 'going' RSVP.
- [ ] **Step 5: Verify** in Playwright:
  - Click "Crawls". A dashed line links 3 or more numbered pins.
  - Click "Join crawl". The button changes to "You're on the crawl ✓".
  - Stop 2's card shows "Going ✓".
- [ ] **Step 6:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/CrawlPanel.tsx src/components/FlyerMap.tsx src/App.tsx` → "Add crawl mode with route line and join".

### Task F10: Tonight banner and profile streak  (S2 wave F step 2, P0, depends on: F6. Parallel with: F9.)
**Files:** Create `src/components/TonightBanner.tsx`, `src/components/ProfileSheet.tsx`. Modify `src/App.tsx`.
**Interfaces:**
- `TonightBanner` props: `{ message: string; onTap(): void; onDismiss(): void }`.
- `ProfileSheet` props: `{ me: User; streak: number; nightsOut: number; upcoming: Flyer[]; onRename(name: string): Promise<void>; onClose(): void }`.

- [ ] **Step 1:** Banner messages. Only one banner shows at a time.
  - 2.5 s after the first load: "Tonight near you: {k} things within a 15-min walk". Tapping it turns on the walk filter.
  - `lastEvent` friend-going: "{Friend} just said they're going to {title}".
  - `lastEvent` friend-posted: "{Friend} just dropped a flyer: {title}". This is the "friends get notified" step of the retention loop.
  - Tapping a friend banner opens that card.
- [ ] **Step 2:** Banner behavior: it auto-hides after 6 s, and a dismissal is stored in sessionStorage.
- [ ] **Step 3:** The profile opens from the avatar button at the top right. It shows:
  - The name, saved on blur through `setDisplayName`.
  - The streak as a large display number, with "night streak" under it.
  - The number of nights out.
  - My upcoming 'going' flyers.
- [ ] **Step 4: Verify** in Playwright:
  - "Tonight near you" shows within 3 s.
  - Around 22 s, "just said they're going" shows.
  - The profile shows "3" and "night streak".
- [ ] **Step 5:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/TonightBanner.tsx src/components/ProfileSheet.tsx src/App.tsx` → "Add tonight banner and nights-out streak profile".

### Task B2: Unified Bilt UI layer  (S2 wave G, P0, depends on: B1, F5, F6, F9, F10)
**Files:** Modify `src/lib/filters.ts`, `src/lib/filters.test.ts`, `src/components/FilterBar.tsx`, `src/components/FlyerPin.tsx`, `src/components/FlyerCard.tsx`, `src/components/CrawlPanel.tsx`, `src/components/TonightBanner.tsx`, `src/components/ProfileSheet.tsx`, `src/App.tsx`.
**Interfaces:**
- `FilterId` adds `'neighbors'`. `applyFilters` adds a last param `neighborGoingIds: ReadonlySet<string> = new Set()`: the flyer IDs where a friend has a 'going' RSVP. `'neighbors'` combines with AND, like `'walk'`.
- `FlyerCard` adds `onClaimDrop?(): Promise<void>`. `CrawlPanel` adds `onReservePass?(): Promise<void>`.
- `TonightBanner` and `ProfileSheet` add `bilt: BiltMemberContext`.
- No new Supabase tables. Drops are `flyers.boosted`. Neighbors are `friendships`. The welcome crawl is a `crawls` row.

- [ ] **Step 1:** Write failing tests in `filters.test.ts`:
  - `{'neighbors'}` with `neighborGoingIds = {A, B}` → `['A','B']`.
  - `{'neighbors','walk'}` → `['A']`.
  - `{'neighbors'}` with an empty set → `[]`.
  - All existing D3 cases still pass with the param omitted.
- [ ] **Step 2:** Run `node --test src/lib/filters.test.ts`. Expected: FAIL. Implement, then run again. Expected: PASS.
- [ ] **Step 3: Spontaneous Bilt Drops.**
  - `FlyerPin` shows a "Bilt Drop" badge on `boosted` pins. Animate only the inner `<button>`.
  - Render the `mm:ss` countdown to `ends_at` in a small `<DropCountdown endsAt={flyer.ends_at} />` component inside `FlyerPin`. Mount it only on boosted pins. It runs its own 1-second `setInterval` and clears it on unmount. Do not use the 60-second `now` tick from `useFlyerData`.
  - `FlyerCard` on a boosted flyer shows "Claim with Bilt Checkout". It calls `startBiltCheckout({ itemType: 'drop', id, title })`.
  - Complete the staging checkout with the B1 redirect signal. Open `checkoutUrl` in the same tab. On return, `App.tsx` reads `bilt_claimed=drop`, `flyer=<id>`, and `sessionId` once `loaded === true`. It calls `confirmBiltCheckout(sessionId)`, and only on `true` it calls `setRsvp(id, 'going')`. It strips only `bilt_claimed` and `sessionId` with `history.replaceState` in all cases, and keeps `flyer`, so the F4 deep link then opens the card. Run this in a `useEffect` gated on `loaded` with its own handled flag, because `confirmBiltCheckout` is async; the F4 deep-link code adjusts state during render and must stay that way. If the drop flyer has ended, F4 toasts and removes `flyer`, and this effect still strips its own params.
  - The card then shows "Going ✓". A failed call shows a toast, and the RSVP is unchanged.
- [ ] **Step 4: Bilt Night Out (MCP personalization).**
  - App calls `loadBiltMemberContext()` once on mount. It never polls.
  - When `bilt.connected` is true, `TonightBanner` adds one line: "{pointsBalance} pts · {n} Bilt partners in {neighborhood} tonight". `ProfileSheet` shows a Bilt card with points, tier, points to the next tier, and up to 3 partner links (name, offer text, `url`).
  - When `bilt.connected` is false, both render exactly as in F10.
- [ ] **Step 5: New to the Neighborhood.**
  - `FilterBar` adds a "Neighbors" chip. App passes friend 'going' flyer IDs as `neighborGoingIds`.
  - Reuse the existing "First Friday in …" welcome crawl from D5. B2 does not edit `seed.ts`.
  - `CrawlPanel` shows "Reserve Crawl Pass with Bilt Checkout". It calls `startBiltCheckout({ itemType: 'crawl', id, title })`.
  - Complete the staging checkout with the B1 redirect signal. On return, `App.tsx` reads `bilt_claimed=crawl`, `crawl=<id>`, and `sessionId` once `loaded === true`. It calls `confirmBiltCheckout(sessionId)`, and only on `true` it calls `joinCrawl(id)` and opens that crawl's panel. It strips `bilt_claimed`, `crawl`, and `sessionId` with `history.replaceState` in all cases.
  - The panel then shows "You're on the crawl ✓".
- [ ] **Step 6: Verify:**
  - Run `node --test`, `npm run lint`, `npx tsc -b`, and `npm run build`. Expected: all pass.
  - Playwright MCP at 390x844, with `npx netlify-cli dev`:
    - A boosted pin shows the badge and a moving countdown. "Claim with Bilt Checkout" sends `POST /api/bilt-checkout` and gets a staging `checkoutUrl`.
    - "Neighbors" lowers the count to friend-going flyers.
    - The "First Friday in …" crawl shows "Reserve Crawl Pass with Bilt Checkout", and it sends `POST /api/bilt-checkout` with `itemType: 'crawl'`.
    - With no `localStorage['flyer.bilt']`, the banner and profile show the fallback.
    - `browser_console_messages` at level `error` → 0 errors. No screenshot, network log, or console line shows a secret, token, or real member value.
- [ ] **Step 7:** Commit: `git add src/lib/filters.ts src/lib/filters.test.ts src/components/FilterBar.tsx src/components/FlyerPin.tsx src/components/FlyerCard.tsx src/components/CrawlPanel.tsx src/components/TonightBanner.tsx src/components/ProfileSheet.tsx src/App.tsx` → "Add Bilt drops, neighbors filter, crawl pass, and member context".

### Task D7: Schema migration  (S2 wave H, P1, depends on: none. Parallel with: F7 → F8. Applying it needs user approval.)
**Files:** Create `supabase/migrations/0001_init.sql`.
**Interfaces:** Produces the tables in `src/lib/types.ts`, with identical column names.

- [ ] **Step 1:** Write a self-check list as a comment at the top of the file. Each item must be true of the SQL below it:
  - `users(id uuid pk references auth.users on delete cascade, name text check (char_length(name) between 1 and 40), avatar_url text)`.
  - `flyers`:
    - `id uuid default gen_random_uuid()`.
    - Checks: `vibe` is in the 9 VIBES; `ends_at > starts_at`; lat/lng ranges.
    - `boosted bool default false`.
    - `created_by references users on delete set null`.
    - `source_url text unique`, plus `check ((source = 'web') = (source_url is not null))`.
    - Indexes on `ends_at` and `starts_at`.
  - `rsvps`: pk `(user_id, flyer_id)`. Flyer FK `on delete cascade`, so expiry deletes succeed. `created_at default now()`.
  - `friendships`: pk `(user_id, friend_id)`, `check (user_id <> friend_id)`.
  - `crawls` and `crawl_stops`: `crawl_stops` pk `(crawl_id, position)`. Both FKs cascade.
  - RLS on all 6 tables:
    - Reads: everyone can select `users`, `flyers`, `rsvps`, `crawls`, and `crawl_stops`. `friendships` is visible only to its two users.
    - Writes, authenticated users only:
      - `users`: insert and update where `id = auth.uid()`.
      - `flyers`: insert with `created_by = auth.uid() and source = 'user'`; update and delete by the owner.
      - `rsvps` and `friendships`: insert, update, and delete where `user_id = auth.uid()`.
      - `crawls` and `crawl_stops`: owner only.
  - Realtime: `alter publication supabase_realtime add table rsvps, flyers, crawl_stops`.
  - Storage:
    - Public bucket `flyer-images`, created with `on conflict do nothing`.
    - Insert policy: authenticated users, where `(storage.foldername(name))[1] = auth.uid()::text`.
  - Seed-graph trigger:
    - A `security definer` function runs `after insert on users`.
    - Hardcode `seed_ids` matching `SEED_USER_IDS` in D5.
    - **Guards:** immediately `return new;` if `new.id = any(seed_ids)` (prevents self-friendship violation during seeding). Insert friendships only for `seed_ids` that currently exist in `public.users` (`select id from public.users where id = any(seed_ids)`) with `on conflict do nothing` (prevents FK crash before seeding).
    - Copy the demo user's 'going' RSVPs on ended flyers to `new.id` with `on conflict do nothing`.
- [ ] **Step 2:** Write the SQL. Comment *why*, not what.
- [ ] **Step 3: Verify.** This needs keys and user approval. Paste the SQL into the Supabase SQL editor; it must run clean. Then check:
  - An anonymous user can insert their own `users` row from the browser console (even before seeding).
  - A flyer insert with someone else's `created_by` fails with an RLS error.
  - `select * from pg_publication_tables where pubname = 'supabase_realtime'` lists the 3 tables.
- [ ] **Step 4:** Add the web-dedupe and seed-graph decisions to `docs/vault/decisions.md`.
- [ ] **Step 5:** Commit: `git add supabase/migrations/0001_init.sql docs/vault/decisions.md` → "Add initial Supabase schema, RLS, realtime, storage".

### Task F7: Post a flyer in under 30 seconds  (S2 wave H, P1, depends on: F3, and F9 because both edit `FlyerMap.tsx`. F8 runs after F7.)
**Files:**
- Create `src/components/PostFlyerSheet.tsx`, `src/lib/postWindow.ts`.
- Test `src/lib/postWindow.test.ts`.
- Modify `src/App.tsx` and `src/components/FlyerMap.tsx` (pick mode, in its own `useEffect`).

**Interfaces:**
- `windowFromPresets(start: 'now' | '30m' | '1h' | '9pm', durationH: 1 | 2 | 3 | 'late', now: Date): { starts_at: string; ends_at: string }`
- `PostFlyerSheet` props: `{ origin: LngLat; picked: LngLat | null; onStartPick(): void; onSubmit(input: NewFlyer, photo?: File): Promise<void>; onClose(): void }`

- [ ] **Step 1:** Write failing tests (using explicit ET ISO timestamps):
  - Every preset combination gives `ends_at > starts_at`.
  - "9pm" at 10pm ET gives 9pm ET the next day.
  - "late" means 4:00am ET. At 1am ET it gives 4am ET the same morning.
- [ ] **Step 2:** Run `node --test src/lib/postWindow.test.ts`. Expected: FAIL. Implement in `America/New_York` time, then run again. Expected: PASS.
- [ ] **Step 3:** Build the sheet. A hot "+" button opens it.
  - **Title:** required, autofocus, max 60 characters.
  - **Vibe:** chips from `VIBES`.
  - **Time:** start and duration preset chips, defaulting to "now" and 2 h. There are no free time inputs, so the end can never come before the start.
  - **Location:** "Use my location" (default) or "Pick on map". Picking hides the sheet, adds `pointer-events-none` to map pins so taps hit the map, and shows "Tap where it's happening". After one tap, the sheet comes back with "Pinned ✓".
  - **Photo:** optional, `accept="image/*" capture="environment"`. Over 5 MB shows an inline error.
- [ ] **Step 4:** Add the "Drop it" submit button:
  - It is disabled while the title is blank, and shows "Posting…" while posting.
  - On success: close the sheet, select the new flyer, fly to it, and play the pin drop.
  - On error: show an inline error and keep the inputs.
- [ ] **Step 5: Verify** in Playwright:
  - Click "+".
  - Type "Rooftop cypher" and pick "music".
  - Click "Pick on map", then the map center.
  - Click "Drop it".
  - Expected: the card for "Rooftop cypher" is open, the count went up by 1, and the whole flow took under 30 s of interaction.
- [ ] **Step 6:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/PostFlyerSheet.tsx src/lib/postWindow.ts src/lib/postWindow.test.ts src/components/FlyerMap.tsx src/App.tsx` → "Add 30-second post flyer sheet with map pick and photo".

### Task F8: Ended flyers disappear  (S2 wave H after F7, P1, depends on: F4, F5, F7, F9 merged, because all edit `FlyerMap.tsx`)
**Files:** Modify `src/components/FlyerMap.tsx`.

- [ ] **Step 1:** When an id leaves `flyers`, add the class `pin-out` (fade and shrink, 300 ms) to the inner `<button>` (not outer `el`). Remove the marker on `animationend`, with a 500 ms timeout fallback.
- [ ] **Step 2: Verify** in Playwright:
  - Run `page.clock.install({ time: '2026-12-11T22:30:00-05:00' })` before navigating, then `page.clock.resume()` if needed so MapLibre `requestAnimationFrame` stays active.
  - Then run `page.clock.fastForward('02:00:00')`.
  - Expected: the pin count drops, and the count chip matches the pin count.
  - Expected: an open card for an expired flyer closes with "That one just ended".
- [ ] **Step 3:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/FlyerMap.tsx` → "Fade out ended flyers on tick".

- [ ] **Phase-exit vault update**

---

## S3 — Supabase and live web

### Task D9: Supabase backend  (S3 wave I, P1, depends on: D6, D7 applied. Needs keys. Parallel with: N2.)
**Files:** Create `src/lib/backend/supabase.ts`. Modify `src/lib/backend/index.ts`.
**Interfaces:** Produces `createSupabaseBackend(url: string, anonKey: string): Backend`.

- [ ] **Step 1:** Implement each method:
  - `me()`: memoize the promise. Get the session, or `signInAnonymously`. Upsert `{ id, name: 'Night Owl' }` with `ignoreDuplicates`, then select the row.
  - `listActiveFlyers`: `.gt('ends_at', now.toISOString()).order('starts_at')`.
  - `listRsvps`: RSVPs joined with `flyers!inner(ends_at)` where the flyer is still active, merged with all of mine.
  - `listMyGoingNights`: my 'going' RSVPs joined with their flyers' `starts_at`, mapped through `nightKey`.
  - `setRsvp`: null deletes the row; otherwise upsert with `onConflict: 'user_id,flyer_id'`.
  - `createFlyer`: sanitize file extension (fallback `'jpg'`), upload the photo to `flyer-images/<uid>/<randomUUID>.<ext>` with `{ contentType: photo.type || 'image/jpeg' }`, and use `getPublicUrl`.
  - `joinCrawl`: one upsert that covers every stop.
  - `subscribe`: one channel with 3 `postgres_changes` listeners. `crawl_stops` changes map to `{ kind: 'crawls' }`.
  - Errors: throw Supabase errors with the table name.
- [ ] **Step 2:** In `index.ts`, use `pickBackendMode` with `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] **Step 3:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 4:** Commit: `git add src/lib/backend/supabase.ts src/lib/backend/index.ts` → "Add Supabase backend with realtime and photo upload".

### Task N2: Source types and Supabase admin client  (S3 wave I, P1, depends on: T0. Parallel with: D9.)
**Files:** Create `netlify/functions/lib/sources/types.ts`, `netlify/functions/lib/supabaseAdmin.ts`. Test `netlify/functions/lib/supabaseAdmin.test.ts`.
**Interfaces:** Produces:
```ts
export interface RawEvent {
  sourceName: string; externalId: string; title: string; description: string | null
  startsAt: string            // ISO 8601 UTC; sources convert local time
  endsAt: string | null       // null → normalize assumes 3 h
  lat: number | null; lng: number | null; address: string | null
  url: string                 // stable and unique per event → flyers.source_url
  imageUrl: string | null; categoryHint: string | null
}
export interface EventSource { readonly name: string; fetchEvents(now: Date, limit: number): Promise<RawEvent[]> }
export function getAdminClient(): SupabaseClient   // lazy singleton, auth.persistSession false
```
- [ ] **Step 1:** Write failing test "throws naming the missing var". With `SUPABASE_URL` deleted from `process.env`, `getAdminClient()` throws a message containing `SUPABASE_URL`. Repeat for `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Step 2:** Run `node --test netlify/functions/lib/supabaseAdmin.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add netlify/functions/lib/sources/types.ts netlify/functions/lib/supabaseAdmin.ts netlify/functions/lib/supabaseAdmin.test.ts` → "Add event source types and Supabase admin client".

### Task D8: Seed script & live Supabase check  (S3 wave J, P1, depends on: D5, D7 applied, D9, N2. Needs user approval to run.)
**Files:** Create `scripts/seed.ts`.
**Interfaces:** Consumes `buildSeedData` and `getAdminClient` (from `../netlify/functions/lib/supabaseAdmin.ts`).

- [ ] **Step 1:** For each seed user, call `auth.admin.createUser({ id, email: 'seed-<n>@flyer.test', email_confirm: true, user_metadata: { name } })`. Treat `email_exists` as OK.
- [ ] **Step 2:** Upsert by id in foreign-key order: users, flyers, friendships, crawls, crawl_stops, rsvps. Print the counts. Exit non-zero on the first error.
- [ ] **Step 3:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 4: Verify** (with user approval). Run `node --env-file=.env scripts/seed.ts` twice. Both runs exit 0 with the same counts. `select count(*) from flyers where ends_at > now()` returns 28 or more.
- [ ] **Step 5: Verify Supabase end-to-end.** Put keys in `.env.local` and run `npm run dev`:
  - A fresh browser profile sees seed flyers, friends going, and streak 3 (proves D7 trigger).
  - "I'm going" survives a reload.
  - A second browser's RSVP shows in the first browser within ~2 s.
  - A photo post shows its Storage image.
- [ ] **Step 6:** Commit: `git add scripts/seed.ts` → "Add Supabase seed script".

### Task N3: normalizeEvent  (S3 wave J, P2, depends on: N2)
**Files:** Create `netlify/functions/lib/normalize.ts`. Test `netlify/functions/lib/normalize.test.ts`.
**Interfaces:** Produces `normalizeEvent(raw: RawEvent, now: Date): Omit<Flyer, 'id' | 'created_by'> | null`. Constants: `TONIGHT_HORIZON_H = 12`, `MAX_DURATION_H = 12`, `DEFAULT_DURATION_H = 3`.

- [ ] **Step 1:** Write failing tests with `now = 2026-12-11T22:00:00Z`:
  - **Happy path:** start 23:00Z, end 03:00Z → `source` 'web', `boosted` false, `source_url` is `raw.url`.
  - **No end time:** `endsAt` null → `ends_at` is '2026-12-12T02:00:00.000Z'.
  - **Rejected (each returns `null`):**
    - It already ended.
    - It starts after now+12 h.
    - It lasts more than 12 h.
    - `lat` is null.
    - `lat` is 41.5 (outside the NYC box 40.47–40.93, -74.27 – -73.68).
    - `startsAt` is 'garbage'.
  - **Vibe:** 'Farmers Market' → 'food', 'Sidewalk Sale' → 'shopping', 'Parade' → 'outdoors', unknown → 'popup'.
  - **Title:** ALL-CAPS becomes Title Case; the title is trimmed and capped at 80 characters.
- [ ] **Step 2:** Run `node --test netlify/functions/lib/normalize.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with early-return guards and a keyword → Vibe table. Define the NYC box locally; do not import `geo.ts`.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add netlify/functions/lib/normalize.ts netlify/functions/lib/normalize.test.ts` → "Add web event normalization with tonight window rules".

### Task N4: NYC permitted-events source  (S3 wave J, P2, depends on: N2)
**Files:**
- Create `netlify/functions/lib/sources/nycPermits.ts`.
- Create `netlify/functions/lib/__fixtures__/nyc-permits.json`, captured live with `$limit=60`.
- Create `netlify/functions/lib/__fixtures__/geosearch-dante-park.json`.
- Test `netlify/functions/lib/sources/nycPermits.test.ts`.

**Interfaces:** Produces:
- `nyLocalToUtcIso(local: string): string`
- `utcToNyLocal(d: Date): string`
- `geocodeQuery(location: string, borough: string): string | null`
- `geocode(query: string, borough: string | null, fetchFn: typeof fetch): Promise<LngLat | null>` (shared with N5)
- `parsePermitRows(rows: unknown): RawEvent[]`
- `createNycPermitsSource(fetchFn: typeof fetch = fetch): EventSource` (name 'nyc-permits')

**Source details:**
- **Endpoint:** `https://data.cityofnewyork.us/resource/tvpp-9vvx.json`.
- **Query:**
  - `$select=event_id,event_name,event_type,event_borough,event_location,start_date_time,end_date_time`.
  - `$where=start_date_time < '<nyLocal(now+12h)>' AND end_date_time > '<nyLocal(now)>' AND event_type not in ('Sport - Youth','Sport - Adult','Production Event','Theater Load in and Load Outs','Shooting Permit','Clean-Up')`.
  - `$order=start_date_time`, `$limit=<limit*3>`.
- **Name filter:** drop names that match `/closure|closed|construction|renovation|no amplified|maintenance/i`.
- **`source_url`:** `https://data.cityofnewyork.us/resource/tvpp-9vvx.json?event_id=<id>`.
- **Geocoder:** `https://geosearch.planninglabs.nyc/v2/search?text=<q>&size=1`. Keep the first hit only if its borough matches (when `borough` is non-null) and it is inside the NYC box.
- **Geocoder bounds:** at most 40 lookups per run, made one at a time, each with a 4 s timeout. Cache by query. Stop at a 20 s total budget.

- [ ] **Step 1:** Write failing tests:
  - `nyLocalToUtcIso('2026-12-11T17:00:00.000') === '2026-12-11T22:00:00.000Z'`. A July input gives +4 h.
  - `geocodeQuery('Dante Park: Dante Park', 'Manhattan') === 'Dante Park, Manhattan'`.
  - A `between` location keeps only the text before ` between `. An empty location → null.
  - The fixture parses to a nonzero count, and every url matches `/event_id=\d+$/`. Closure names are excluded. A row with no `start_date_time` is skipped and does not throw.
  - With a fake `fetchFn`:
    - `fetchEvents(now, 10)` returns at most 10 events.
    - A Dante Park event gets `lng` -73.98254.
    - A borough mismatch leaves `lat` null.
    - At most 40 geocode calls are made, and they are cached.
    - A Socrata 500 rejects with an error naming 'nyc-permits'.
- [ ] **Step 2:** Run `node --test netlify/functions/lib/sources/nycPermits.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement:
  - Time zones: use `Intl.DateTimeFormat` with `timeZone: 'America/New_York'` to get the offset.
  - Timeouts: `AbortSignal.timeout(8000)` for Socrata and `AbortSignal.timeout(4000)` for GeoSearch.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add netlify/functions/lib/sources/nycPermits.ts netlify/functions/lib/sources/nycPermits.test.ts netlify/functions/lib/__fixtures__/` → "Add NYC permitted events source with GeoSearch geocoding".

### Task N5: String source and source registry  (S3 wave K, P2, depends on: N2, N4. Parallel with: N6.)
**Files:** Create `netlify/functions/lib/sources/string.ts`, `netlify/functions/lib/sources/index.ts`. Test `netlify/functions/lib/sources/index.test.ts`.
**Interfaces:** Produces `createStringSource(apiUrl: string, apiKey: string, fetchFn: typeof fetch = fetch): EventSource` (name 'string'). Produces `getEventSources(): EventSource[]`.
**String API (docs.usestring.ai):** base `https://request.usestring.ai` (the `STRING_API_URL` default). Auth header `Authorization: Bearer <STRING_API_KEY>`. `POST /v1/search` returns top organic results. `POST /v1/fetch` with `{ url, format: 'markdown', jsonSchema }` returns structured fields.
**Budget:** at most 3 searches and 12 fetches per run. Every call uses `AbortSignal.timeout(8000)`, and the source stops at a 20 s total budget (runs concurrently with N4).

- [ ] **Step 1:** Write failing tests:
  - With `STRING_API_KEY` set → names `['string', 'nyc-permits']`. `STRING_API_URL` defaults to `https://request.usestring.ai`.
  - With `STRING_API_KEY` unset → `['nyc-permits']`.
  - With a fake `fetchFn`: search queries contain "tonight" and "NYC". Each fetch sends the `Authorization: Bearer` header and a `jsonSchema` with `title`, `startsAt`, `endsAt`, `address`, `lat`, `lng`.
  - Offset-less `startsAt` / `endsAt` strings (e.g., `'2026-12-11T21:00:00'`) are converted to UTC via `nyLocalToUtcIso`.
  - A fetch response without `title` or `startsAt` is dropped.
  - A search returning 50 results produces at most 12 fetch calls.
  - A 401 or 429 response rejects with an error naming 'string'.
- [ ] **Step 2:** Run `node --test netlify/functions/lib/sources/index.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Import `geocode`, `nyLocalToUtcIso`, and `createNycPermitsSource` from `./nycPermits.ts`. Map each extracted object to `RawEvent`, with `url` as the fetched page URL. Pass offset-less timestamps through `nyLocalToUtcIso`. Geocode events without coordinates using `geocode(address, null, fetchFn)`.
- [ ] **Step 3b (needs key):** Run one live search + fetch with the real key and save the responses as fixtures in `netlify/functions/lib/__fixtures__/string-*.json`. Fix the `jsonSchema` if the extraction misses fields.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add netlify/functions/lib/sources/string.ts netlify/functions/lib/sources/index.ts netlify/functions/lib/sources/index.test.ts` → "Add String web search source and source registry".

### Task N6: Ingest and expiry core  (S3 wave K, P2, depends on: N3. Parallel with: N5.)
**Files:** Create `netlify/functions/lib/jobs.ts`. Test `netlify/functions/lib/jobs.test.ts`.
**Interfaces:** Produces:
```ts
type FlyerRow = Omit<Flyer, 'id' | 'created_by'>
interface IngestDeps { sources: EventSource[]; upsert(rows: FlyerRow[]): Promise<number>; now: Date; limit?: number }  // limit default 60
interface IngestResult { fetched: number; kept: number; upserted: number; errors: string[] }
runIngest(deps: IngestDeps): Promise<IngestResult>
expiryCutoffs(now: Date): { web: string; user: string }
```
- [ ] **Step 1:** Write failing tests:
  - **One source fails:** source A throws and source B returns 2 valid events → `upserted` is 2, and there is 1 error naming A.
  - **Duplicates:** two sources return the same url → `upsert` gets 1 row, and the first source wins.
  - **All sources fail or return 0 valid events:** `upsert` is never called.
  - **Expiry cutoffs:** `expiryCutoffs(new Date('2026-12-12T12:00:00Z'))` deep-equals `{ web: '2026-12-05T12:00:00.000Z', user: '2026-12-05T12:00:00.000Z' }` (both 7 days to preserve RSVP streaks).
- [ ] **Step 2:** Run `node --test netlify/functions/lib/jobs.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with `Promise.allSettled` (sources run concurrently). Dedupe by `source_url` in source order. Skip calling `upsert` when `rows.length === 0`. Ingest never deletes.
- [ ] **Step 4:** Run the test, `npx tsc -b`, `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit: `git add netlify/functions/lib/jobs.ts netlify/functions/lib/jobs.test.ts` → "Add ingest and expiry core logic".

### Task N7: Scheduled functions  (S3 wave K, P2, depends on: N5, N6, D7 applied)
**Files:** Create `netlify/functions/ingest-events.mts`, `netlify/functions/expire-flyers.mts`.
**Interfaces:**
- Each file exports `default async (req: Request) => Response` and `config: Config`.
- Schedules: `'@hourly'` for ingest and `'*/15 * * * *'` for expiry.
- Ingest upserts with `getAdminClient().from('flyers').upsert(rows, { onConflict: 'source_url' })`.
- Expiry deletes web flyers with `ends_at < cutoffs.web` and user flyers with `ends_at < cutoffs.user`, using `.delete({ count: 'exact' })` so counts are returned instead of `null`.
- Both return and log a JSON summary.

- [ ] **Step 1:** Implement both handlers as thin wrappers over N6.
- [ ] **Step 2:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 3: Verify** (Saturday evening 6–11pm ET when NYC has active events):
  - Run `npx netlify-cli dev`.
  - Run `curl -s localhost:8888/.netlify/functions/ingest-events`. Expected: `"errors":[]` and `upserted > 0`.
  - Run it a second time. Expected: the web row count in Supabase is unchanged.
  - Run `curl -s localhost:8888/.netlify/functions/expire-flyers`. Expected: `{"deletedWeb":n,"deletedUser":m}` with numeric counts.
- [ ] **Step 4:** Commit: `git add netlify/functions/ingest-events.mts netlify/functions/expire-flyers.mts` → "Add hourly ingest and 15-minute expiry scheduled functions".

### Task N8: ingest-now trigger  (S3 wave K, P2, depends on: N7)
**Files:** Create `netlify/functions/ingest-now.mts`.
**Interfaces:** Exports `export const config: Config = { path: '/api/ingest-now' }` and `default async (req: Request) => Response`. Accepts `POST /api/ingest-now` with header `x-ingest-secret`. Returns `IngestResult` JSON.
- Status codes: 405 for a non-POST, 401 for a wrong or missing secret, and 500 when `INGEST_SECRET` is unset (fail closed).
- Check buffer byte lengths first (`if (a.length !== b.length) return 401`), then compare with `crypto.timingSafeEqual(a, b)`.

- [ ] **Step 1:** Implement the handler.
- [ ] **Step 2:** Run `npx tsc -b` and `npm run lint`. Expected: both pass.
- [ ] **Step 3: Verify** with `npx netlify-cli dev`:
  - `curl -s -o /dev/null -w '%{http_code}' -X POST localhost:8888/api/ingest-now` → `401`.
  - `curl -s -o /dev/null -w '%{http_code}' localhost:8888/api/ingest-now` → `405`.
  - The same POST with `-H "x-ingest-secret: $INGEST_SECRET"` → JSON with `"errors":[]`.
- [ ] **Step 4:** Commit: `git add netlify/functions/ingest-now.mts` → "Add secret-guarded manual ingest trigger".

- [ ] **Phase-exit vault update**

---

## S4 — Polish, docs, stretch

### Task F11: First-20-seconds polish  (S4 wave L, P1 for the 20-second reveal and P3 beyond it, depends on: F3–F10, B2)
**Files:** Modify `src/components/FlyerMap.tsx`, `src/App.tsx`, `src/index.css`.

- [ ] **Step 1:** Intro flight:
  - Start at zoom 11.5. After the style loads, `flyTo` the origin at zoom 14.2 and pitch 45 over 2200 ms.
  - Start the pin drops at 60% of the flight.
- [ ] **Step 2:** Loading and empty states:
  - Loading: a pulsing "FLYER" wordmark.
  - Empty filters: "Nothing matches — try Starting soon".
  - Load error: "Can't reach Flyer — retry" (uses `error`). `refresh()` does not clear `error` or refetch `me`, users, or friends, so make retry rerun the initial load (or reload the page).
- [ ] **Step 3: Verify** with Playwright screenshots at 0.5 s, 3 s, and 8 s, at both 390x844 and 375x667:
  - Motion is visible.
  - 20 or more pins.
  - Pulsing and boosted pins are mixed.
  - The count chip and the banner show.
  - Nothing is clipped by the notch or the home bar.
- [ ] **Step 4:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/components/FlyerMap.tsx src/App.tsx src/index.css` → "Polish intro flight, loading and empty states".

### Task N9: README with Tracks section  (S4 wave L, P0 for the Bilt section, depends on: N1, N7, B1)
**Files:** Modify `README.md` (it exists: update the env table to 11 vars, set the live URL https://flyer-nyc.netlify.app, remove stale TODOs, and replace the old "Bilt: rewards for showing up" line with the Bilt-first Tracks section below). Modify `docs/vault/overview.md` (key entry points, environments).

- [ ] **Step 1:** Write the README sections:
  - **Pitch.**
  - **Run with no keys:** `npm install && npm run dev`.
  - **Run with Supabase:** copy `.env.example`, apply the migration, `node --env-file=.env scripts/seed.ts`, then `npx netlify-cli dev`.
  - **Tests:** `npm test`.
  - **Deploy.**
  - **Architecture:** a short diagram.
  - **Tracks** (Bilt first):
    - **Bilt (lead track):** one layer across Bilt Night Out, New to the Neighborhood, and Spontaneous Bilt Drops. Cover the 3 judging criteria:
      1. **Real Bilt member problem:** Bilt is a 1st-of-the-month Rent Day habit. Flyer makes it a Friday-night neighborhood habit.
      2. **End-to-end slice:** Bilt Member MCP personalizes the banner and profile. Bilt Checkout (staging) claims a Drop or reserves a Crawl Pass, and the RSVP flips to "Going ✓".
      3. **Why Bilt would build it:** it brings members to neighborhood venues on the nights between rent payments, using data Bilt already has.
    - **What's Missing from Bilt MCP & Checkout** (bonus):
      1. Production web OAuth redirect URIs (or a web SDK) for Bilt Member MCP beyond `localhost:45454`.
      2. A link from MCP member identity to Checkout, for authenticated member checkout and pay-with-points.
      3. Multi-merchant neighborhood catalogs, for one-tap multi-stop crawls.
      4. A member home-neighborhood field (or a consented location) in the MCP, so personalization does not need a typed-in neighborhood.
    - Note how to run the Bilt slice locally (MCP setup from B1 Step 6) and that the public URL shows the disconnected fallback.
    - Consumer/Vert: the retention loop (see → go → post → friends notified → they go) and the streak.
    - String / live web: the `EventSource` interface, NYC Open Data + GeoSearch, and the String swap through `STRING_API_KEY`.
    - Netlify: hosting, Functions, Scheduled Functions (hourly ingest, 15-min expiry), and the `/api` route.
  - **Data attribution:** NYC Open Data and NYC Planning GeoSearch.
- [ ] **Step 2:** Run every command in the README once. Each must work as written.
- [ ] **Step 3:** Commit: `git add README.md docs/vault/overview.md` → "Add README with setup, deploy, and tracks".

### Task R1 (stretch): Showed-up rewards  (S4 wave L, P3, depends on: F10, B2. Cut first if S4 runs late.)
**Files:** Create `src/lib/rewards.ts`. Test `src/lib/rewards.test.ts`. Modify `src/components/ProfileSheet.tsx`.
**Interfaces:** Produces `neighborhoodBadges(goingFlyers: Flyer[]): { neighborhood: string; nights: number }[]`. Neighborhoods come from fixed lat/lng boxes for the 8 seed neighborhoods.

- [ ] **Step 1:** Write failing tests:
  - Two LES flyers on different nights → `{ neighborhood: 'Lower East Side', nights: 2 }`.
  - A flyer outside all the boxes is ignored.
- [ ] **Step 2:** Run `node --test src/lib/rewards.test.ts`. Expected: FAIL. Implement, then run again. Expected: PASS.
- [ ] **Step 3:** The profile shows the badges as stamps: "LES regular · 2 nights".
- [ ] **Step 4:** Run `npx tsc -b` and `npm run lint`, then commit: `git add src/lib/rewards.ts src/lib/rewards.test.ts src/components/ProfileSheet.tsx` → "Add neighborhood show-up badges".

- [ ] **Phase-exit vault update**

---

## S5 — Ship

### Task N10: Prod deploy and submission  (S5 wave M, P0, depends on: all)
**Files:** Create or append to `docs/vault/sessions/2026-12-13.md`.

- [ ] **Step 1:** Check the environment and deploy:
  - Run `npx netlify-cli env:list` and confirm all 11 names (10 if `BILT_CHECKOUT_API_URL` uses its default).
  - Run `npm test`, `npx tsc -b`, `npm run lint`, and `npm run build`. Expected: all pass.
  - Run `npx netlify-cli deploy --build --prod`.
- [ ] **Step 2:** Trigger `POST https://<site>.netlify.app/api/ingest-now` with `-H "x-ingest-secret: $INGEST_SECRET"`. Note: run this and record the live-web video clip on **Saturday evening (6pm–11pm ET)** when NYC has active permits/events, not at 3am Sunday.
- [ ] **Step 3:** Check the Netlify dashboard under Logs → Functions. Expected: `ingest-events` and `expire-flyers` show a "Scheduled" badge and a next run.
- [ ] **Step 4:** Open the prod URL at 390x844. Web flyers and seed flyers both show.
  - Before each rehearsal and the recording, on every demo device, run `localStorage.removeItem('flyer:local:v1')` (local mode) so old RSVPs and names do not show.
- [ ] **Step 5:** Freeze at 4:00am. After that, only revert to the last good deploy (Deploys → Publish deploy).
- [ ] **Step 6:** Record the video (3:00):

| Time | Shot |
|---|---|
| 0:00–0:20 | Alive map hook, with a Bilt Drop pin in view. No title slide. |
| 0:20–0:50 | The Bilt member problem (Rent Day → Friday night). Bilt Member MCP personalization (local demo mode): banner, profile points and neighborhood. Then the Neighbors filter. |
| 0:50–1:25 | Spontaneous Bilt Drop countdown → "Claim with Bilt Checkout" (staging) → "Going ✓". |
| 1:25–1:55 | "First Friday in …" Welcome Crawl → the route + "Reserve Crawl Pass with Bilt Checkout" (staging). |
| 1:55–2:25 | Social retention loop: a live friend RSVP, post a flyer in 10 s, the 3-night streak. |
| 2:25–2:45 | Live web (ingest-now, NYC Permits / String) + Netlify scheduled functions. |
| 2:45–3:00 | What's missing from Bilt MCP/Checkout today, and why Bilt should build this for real. |

Record the Bilt shots with staging data and the demo member only. Blur any real points value or account detail before upload.

- [ ] **Step 7:** Fill the Devpost fields:
  - Name, tagline, and the 4 tracks, with Bilt listed first.
  - What it does, how we built it, challenges (geocoding, time zones), and what's next (String, rewards).
  - Bilt track: copy the N9 Bilt section. Cover the 3 judging criteria (real member problem: Rent Day habit → Friday-night neighborhood habit; end-to-end MCP + Checkout slice; why Bilt would build it).
  - Bilt bonus, "What's Missing from Bilt MCP & Checkout": (1) production web OAuth redirect URIs or a web SDK beyond `localhost:45454`, (2) a link from MCP member identity to Checkout for member checkout and pay-with-points, (3) multi-merchant neighborhood catalogs for one-tap multi-stop crawls.
  - Demo, video, and repo URLs, and the team.
  - Submit by 7:30am.
- [ ] **Step 8:** Append the S5 entry to the session log and commit it: `git add docs/vault/sessions/2026-12-13.md` → "Log prod deploy and submission".

- [ ] **Phase-exit vault update**

---

## Resolved decisions (2026-12-11)

1. **Bilt HQ address:** keep the approximate Midtown point.
2. **Seed-graph trigger:** approved, with seed-user and missing-row guards. Seed Supabase in S3 (D8) right after D9.
3. **String:** usestring.ai web search + fetch API. Free signup credit, no card. The source is built against its docs and verified once a key exists.
4. **`CLAUDE.md`:** not added for now (`AGENTS.md` is the single root file).
5. **Repository:** `https://github.com/anihal/flyer.git` (public), branch `main`.