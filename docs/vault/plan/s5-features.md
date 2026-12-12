# S5 feature extension

Read the [contract and wave status](./index.md) first. The six features and Checkout hardening are approved. Leave production seeding for a later run.

## Scope and clock

| Feature | Decision | Why |
|---|---|---|
| 1. Personalized recommendations | Build P1 · F14 | Selected vibes, friend plans and distance work without a new service. |
| 2. Friend activity | Build P1 · F15 | Current friendships, posts and Going rows already refresh. |
| 3. Search and neighborhoods | Build P1 · F13 | Reuse local filtering and the eight approximate stamp areas. |
| 4. Rewards and partner offers | Build P0 · B3 | Extend the existing profile and bring relevant offers to the event card. |
| 5. Overlapping pins | Build P0 · F12 | Every flyer must be reachable during the opening map demo. |
| 6. Save for later | Build P1 · R2 | Private bookmarks stay on this device, independent of Going. |

All times are ET. Targets are planning assumptions. Protect the Sunday Dec 13 4am freeze and 8am deadline.

1. Run T1a before N. Finish N by Saturday noon and O by 6pm. Preserve the deployed release if a new P0 interaction regresses.
2. Finish F15 by 8pm. Finish R2 by 10pm. Stop feature work at 10pm.
3. If behind, drop R2 first. Defer unfinished P1 tasks before reducing Bilt, map or release checks. Record each cut in the index.
4. Finish Q by Sunday 2am. Reserve 2–4am for release verification and fixes. Return to M for freeze, user video and submission.

## Execution rules for every task

- Parallel tasks own only their listed files. Read other modules through the contract. Use existing utility classes. The lead alone wires `src/App.tsx` serially in task order.
- Resolve each wave against the previous committed gate. Give each agent only its task and relevant contract. Use explicit `.ts` imports for shared Node logic.
- Run the listed Node tests first. For new logic, observe the expected failure before implementation. Use browser checks for UI. Keep existing tests intact.
- **Verify** means run `npm run lint`, `npm run typecheck`, `npm run build` and `npm test` after wiring. Require zero lint findings and passing tests. Allow the known chunk warning.
- Start `npm run dev` without keys. Use Playwright MCP on localhost:5173 at 390×844 and 375×667. Check map labels, changed controls and zero console errors. Save synthetic screenshots under `.playwright-mcp/` and stop the server.
- Keep real tokens and member details out of logs, Git and screenshots. Use fictional snapshots and mocked Checkout responses. Keep production disconnected from Member MCP.
- Obtain explicit approval for any new dependency, migration, seed run or secret access outside existing approvals. None is required for local implementation.
- Run `git diff --check` and request reviewer sign-off before each non-trivial commit. Report failures and unverified checks. Stop after three occurrences of the same error.
- **Phase-exit vault update** means log shipped tasks, files, checks, risks and next wave in the dated session. Update index status, decisions, overview and gotchas as applicable. Tick the gate and commit the vault before advancing.

## Preflight — Checkout (S5, before N)

### Task T1a — Check session ownership (S5, P0)

**Depends on** the deployed N10 baseline. Lead runs this before parallel work.

**Files** · Record the result in this task. Use only ignored `.playwright-mcp/` for local verification scripts.

**Interfaces** · Inspect `confirmBiltCheckout` and the return handler. Before B4 the server returned only status and the redirect supplied the item.

- [x] Run `node --test src/lib/bilt.test.ts netlify/functions/lib/biltCheckout.test.ts`. Verify with a key-free browser and mocked Checkout only.
- [x] Use a fictional completed session for one item and simulate a return for another. Expect unchanged RSVPs. Compare with a matching return for each item.
- [x] If a mismatch grants access, mark the release blocked and notify the user before N. The lead owns a separate remediation proposal.
- [x] Identify trusted session fields that could bind the purchase to the intended item. Bind to the original order using the approved purchase check. Ask before adding server storage.
- [x] Keep independent planning and local feature work separate from the blocked release. Repeat the mismatch check after remediation and in Q.
- [x] Commit `Record Checkout session matching preflight` with the result and any needed escalation.

**Baseline result** · 19 tests passed. Mocked Drop and Crawl returns saved one and three RSVPs. The mismatch blocked release.

- The 390×844 preflight in `aa3a0c2` used `.playwright-mcp/t1a-session-matching.cjs` with a fictional completed session for Drop A.
- The matching Drop A succeeded. The same session also granted Drop B and a Crawl Pass because the handler trusted redirect parameters.
- The user approved purchase matching. B4 checks the original partner order `flyer_<itemType>_<id>_<epochMs>` against the requested item without adding storage.
- Mocked mismatch checks passed after B4. Ordinary RSVPs remain free. Hosted payment and live session matching still need staging access.

### Task B4 — Verify the purchase (S5 N, P0)

**Depends on** T1a. Run alongside B3 and F12. The lead owns App changes.

**Files** · `netlify/functions/bilt-checkout.mts`, `netlify/functions/lib/biltCheckout{,.test}.ts`, `src/lib/bilt{,.test}.ts`.

**Interfaces** · Compare trusted session details with the requested type and ID. Ignore the redirect order ID. Never persist launch codes or bearer tokens.

- [x] Run `node --test src/lib/bilt.test.ts netlify/functions/lib/biltCheckout.test.ts`. Cover matching, missing and mismatched items, incomplete payments and duplicate attempts.
- [x] Require purchase identity before granting either RSVP. Keep retry attempts bounded and use the original idempotency key for an unused expired launch.
- [x] Verify with fake responses and browser returns. Record any remaining limits on retries and live staging coverage.
- [x] Commit `Confirm the intended Bilt purchase before updating RSVPs`.

## Wave N — Bilt and map access

### Task B3 — Neighborhood partner offers (S5 N, P0)

**Depends on** T1a, B2 and R1. Parallel with F12.

**Files** · `src/lib/{rewards,rewards.test,partnerOffers,partnerOffers.test}.ts`, `src/components/{ProfileSheet,FlyerCard}.tsx`.

**Interfaces** · Export `neighborhoodFor` from rewards. Add `offersForFlyer(flyer: Flyer, member: BiltMemberContext): BiltPartner[]`. Pass offers into the card.

- [x] Test `node --test src/lib/{rewards,partnerOffers,bilt}.test.ts`. Cover area edges, missing data, case, unrelated areas, disconnected mode and rejected merchant URLs.
- [x] Extract the stamp lookup without changing its boundaries. Use only parsed partners with matching neighborhoods and nonempty offers. Return at most three. Never infer merchant coordinates.
- [x] Keep existing points, tier and progress in Profile. Label the offer neighborhood and link to Bilt. Show matching offers on the card separately from Drop checkout.
- [x] Lead passes matches for the selected flyer. Leave Checkout, banner behavior and the disconnected card intact. Make no new MCP calls.
- [x] Verify with fictional connected and disconnected snapshots. Switch between matching and unmatched events. Check the Drop button remains reachable on both screens.
- [x] Commit `Show Bilt dining offers for the selected flyer neighborhood`.

### Task F12 — Select overlapping flyers (S5 N, P0)

**Depends on** T1a, F11 and F9. Parallel with B3.

**Files** · `src/lib/{pinGroups,pinGroups.test}.ts`, `src/components/{FlyerMap,FlyerPin,PinChooser}.tsx`.

**Interfaces** · `groupPins` takes projected pin rectangles and IDs in priority order. Return `PinGroup[]`. Keep the existing `onSelect(id)` callback.

- [x] Test `node --test src/lib/{pinGroups,pinStyle}.test.ts`. Cover identical positions, touching edges, zoom separation, stable priority and each ID appearing exactly once.
- [x] Project active filtered flyers after the intro, camera changes and data changes. Group overlapping button bounds. Prefer selected, then numbered stops, boosted and ordinary pins. Break ties by ID.
- [x] Show stacked paper flyers and a count. Add an accessible category label and icon for all nine vibes on pins, chooser rows and cards. Open a labeled chooser listing every title and crawl number. Support keyboard selection, Escape and return focus.
- [x] Dismiss on map movement, pick mode, opening another sheet or expiry of the group. Retain individual flyer counts, marker positioning, route geometry and expiry fades.
- [x] Lead ensures selection closes the chooser before opening the card. Verify identical coordinates, zoom, filters, reduced motion, crawl stops, map picking and deep links. Check the first 20 seconds.
- [x] Commit `Make overlapping map flyers individually selectable`.

- [x] **Phase-exit vault update** for N.

## Wave O — Discovery

### Task F13 — Search and neighborhood filters (S5 O, P1)

**Depends on** N. Parallel with F14.

**Files** · `src/lib/{discovery,discovery.test}.ts`, `src/components/{DiscoveryControls,FilterBar}.tsx`.

**Interfaces** · `narrowFlyers(flyers: Flyer[], query: DiscoveryQuery): Flyer[]`. Controls receive the query, available areas, change callback and reset callback.

- [x] Test `node --test src/lib/{discovery,filters,rewards}.test.ts`. Cover whitespace, mixed case, missing addresses, outside-area points, combined filters, no results and original order.
- [x] Search title, address and vibe locally. Add explicit multi-select vibe filters. Combine text and neighborhood with AND after `applyFilters`. Derive area options from active flyers using B3.
- [x] Provide a compact expandable search control and All neighborhoods option. Keep time, walking and Neighbors filters accessible with the keyboard open.
- [x] Lead uses the narrowed list for the map, count and recommendations. Reset both control sets on Clear. Handle a new post hidden by search. Keep valid direct links usable.
- [x] Verify empty results, reset, posting, late expiry, denied location and a filtered-out deep link. Confirm clearing restores baseline ordering.
- [x] Commit `Filter active flyers by search text and neighborhood`.

### Task F14 — For You recommendations (S5 O, P1)

**Depends on** N. Develop against a supplied flyer list in parallel with F13. Lead integrates after F13.

**Files** · `src/lib/{recommendations,recommendations.test}.ts`, `src/components/ForYou.tsx`.

**Interfaces** · `recommendFlyers` takes visible flyers, selected vibes, flyer IDs with friends Going and origin. Return up to three distinct flyer IDs with a `PickReason`.

- [x] Test `node --test src/lib/{recommendations,filters}.test.ts`. Cover ties, distance, missing preferences, friend overlap, empty input and unchanged input order.
- [x] Rank by friend presence, selected vibe, distance and start time. Break ties by input order. Explain the first matching reason. Label the fallback origin as Midtown.
- [x] Add an opt-in For You view with temporary vibe choices. Show reasons and a way to reset. Keep the default map visible on launch.
- [x] Lead passes the final visible list and `neighborGoingIds` (flyer IDs, not user IDs). Close the view before selecting a card. Avoid additional queries and member data.
- [x] Verify cold start, preference changes, friend updates, expiry and empty search. Ensure picks respect filters and preserve the boosted map order.
- [x] Commit `Recommend visible flyers using friend plans, vibes and distance`.

- [x] **Phase-exit vault update** for O.

## Wave P — Friends and private saves

### Task F15 — Friend activity (S5 P, P1)

**Depends on** the O gate and F10. Use a dedicated Friends sheet.

**Files** · `src/lib/{friendActivity,friendActivity.test}.ts`, `src/components/FriendsSheet.tsx`.

**Interfaces** · `friendActivity` takes active flyers, friend IDs, user ID and RSVPs. Return `FriendActivity[]`. FriendsSheet accepts rows and a flyer selection callback.

- [x] Test `node --test src/lib/friendActivity.test.ts`. Cover duplicate refreshes, removed RSVPs, strangers, self, missing authors, interested rows and ended flyers.
- [x] Show friends who posted or are Going. Deduplicate by friend and flyer, preferring the post. Sort by event start then stable IDs. Flyer records lack a posting timestamp.
- [x] Render a compact list in a Friends sheet opened directly from the map with event time, friend name, action and empty state. Avoid implying a chronological history. Preserve the existing transient friend banner.
- [x] Lead derives rows from current data on refresh and clock ticks. Close Friends before opening a valid event. Handle stale selections gracefully.
- [x] Verify a friend change appears once, cancellation removes Going, expired events disappear and opening a row leaves one sheet. Confirm no additional subscription.
- [x] Commit `Show active friend posts and plans in Friends`.

### Task R2 — Private device bookmarks (S5 P, P1)

**Depends on** O. Parallel with F15. The lead wires after F15.

**Files** · `src/lib/{saved,saved.test}.ts`, `src/state/useBookmarks.ts`, `src/components/{SavedFlyers,ProfileSheet,FlyerCard}.tsx`.

**Interfaces** · Store bounded flyer IDs and occurrence dates locally per backend and user. Never write bookmarks to RSVPs or include account details.

- [x] Run `node --test src/lib/saved.test.ts`. Cover other users, expiry, malformed storage, toggling, reload and night rollover.
- [x] Add a bookmark toggle independent of Going. Show active bookmarks in Profile. Explain device scope. Fall back to memory if storage fails.
- [x] Verify save, unsave, reload, expiry, Going and checkout cancellation. Confirm saves do not affect counts, friends, stamps or streaks.
- [x] Commit `Save flyers privately on this device`.

- [x] **Phase-exit vault update** for P. Record any R2 deferral.

## Wave Q — Integration and release

### Task T1 — Verify the release candidate (S5 Q, P0)

- [x] **Q baseline gate before R** · Record the verified baseline, outstanding live checks and rollback limitations in the dated session. Commit the vault update before starting [referrals](./s5-referrals.md).
- [x] **Q resumes after T or U** · Repeat the completed checks below against the final candidate. Verify regular sharing and RSVPs work during referral outages. Leave unresolved live checks open.

**Baseline before R** · Candidate `dc57ec9` includes B3, B4, F12–F15, R2 and the D10 catalog. Previous production build `6515918` lacks purchase matching.
Lint, typecheck, build, 160 tests and 48 focused checks passed. Chrome at both mobile sizes passed selection, search, picks, Friends, saving, posting and sharing.
All 12 mocked Drop and Crawl outcomes passed. Hosted staging, live cross-client testing and the expanded Supabase seed remain pending. Keep M paused.

**Dec 12 · Q after T** · Run [49014505295](https://github.com/anihal/flyer/actions/runs/49014505295) published `66dffea` with B3, B4, F12–F15, R2, D10 and RF1–8.
The production JavaScript matched the local build filename and contained the wallet. The map worker served JavaScript.
All 202 tests, 52 focused checks and 12 simulated Checkout outcomes passed. Both mobile sizes passed referral outage and RSVP rollback checks.
Both staging sessions returned OPEN for matching items and 409 for unrelated IDs. The password prompt blocked payment and returns.
Two approved production sessions showed exactly one Going RSVP and cleared it on cancellation. Reload confirmed cleanup. Local tests covered failed-write rollback.
Keep M paused pending a release decision. The previous successful production build `d0cbcc9` includes B4 but lacks the wallet. A frontend rollback leaves referral data intact.

**Depends on** P exit or documented cuts. Lead runs serially. No concurrent N10 deploy.

**Files** · `docs/vault/plan/{index,s5-features}.md`, `docs/vault/sessions/YYYY-MM-DD.md` using the actual date. Keep screenshots in ignored `.playwright-mcp/`.

**Interfaces** · Exercise both existing backend modes, the disconnected Bilt fallback and the hosted session return contract. No new endpoints.

- [x] Run `node --test src/lib/{bilt,filters,share,streak}.test.ts netlify/functions/lib/biltCheckout.test.ts` and the full Verify loop. Record the candidate commit and included tasks.
- [x] Rehearse without keys on both screen sizes. Check labels, intro, group selection, search, picks, friend updates, RSVP, posting, sharing and any included saves.
- [x] Simulate OPEN, COMPLETED, canceled and unavailable Checkout for both items. Check that only confirmed success updates Going. Test an unrelated session against the selected item.
- [x] Flag any session mismatch that grants an RSVP as a release blocker. Escalate for a separate fix before claiming payment integrity. Keep the previous release’s known limitation visible. Never infer success from redirect parameters alone.
- [ ] When Bilt grants page access, repeat both approved guest tests using staging test data. Verify the Drop RSVP and each Crawl stop. Record blocked tests separately from simulated results.
- [x] Check approved Supabase sessions for cross-client updates, cancellation and duplicate counts. Never reseed for QA without approval.
- [ ] Verify failed-write rollback in a connected session. The local simulation passed. Production sessions tested successful writes and cancellation only.
- [ ] Record risks and a rollback candidate. Hold any failing release. Hand the verified candidate to [N10](./s4-s5.md#s5--ship) for final deployment and smoke tests.
- [ ] Commit `Record S5 feature verification and release handoff`.

- [ ] **Phase-exit vault update** for Q. Resume M. The user owns the video. Keep Devpost pending until final details and submission authorization arrive.


## D10 — NYC demo collection

### Task D10 — Expand the seed catalog after map verification

**Depends on** F12. Prepare the local demo now. Schedule a separate production seed window. Production seeding requires explicit approval for the expanded run.

**Files** · `src/data/demoCatalog{,.test}.ts`, `scripts/seed.ts`, relevant backend tests. Preserve the original two-crawl fixture and its tests.

**Interfaces** · Preserve current user, flyer, crawl and historical RSVP IDs. Reserve flyer IDs 31–33 for the three past nights. Allocate new event IDs separately.

- [x] Target 100 active fictional events and eight walkable routes. Add clearly identified fictional sponsor activations around dining, wellness and neighborhood discovery. Include food stalls, maker markets, fashion pop-ups, museum evenings, gallery openings, photo walks, architecture tours and food crawls.
- [x] Spread events across the eight named areas. Include dense markets, same-address stalls and varied times. Give each route three or four nearby stops with valid arrival windows.
- [x] Run `node --test src/data/{demoCatalog,seed}.test.ts`. Check stable IDs, uniqueness, timing, coordinates, RSVP links, route continuity and no real venue impersonation.
- [x] Verify local mobile performance, grouping and selection. Check that users can reach every route before publishing more crawls.
- [ ] After approval, verify repeatable Supabase upserts without moving historical RSVP IDs. Commit `Expand fictional NYC markets, cultural events and walking routes`.
