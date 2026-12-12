# S5 — Invite & Earn

**Approved · Dec 12, 2026.** Read the [referral contract](./index.md#referral-contract-planned) and the assigned task. Production application stays in RF8.

## Triage before implementation

| Feature | Disposition | Rationale |
|---|---|---|
| 1. Referral links and attribution | Build P1 · RF1–3 | Private attribution supports genuine cross-user RSVPs without changing the P0 payment path. |
| 2. Invite & Earn | Merge into existing Share and flyer card work · RF4, RF6 | Keep plain Share intact and make the reward conditions explicit before accepting. |
| 3. Squad Rewards | Build P1 · RF2, RF4 | Derive progress from distinct accepted guests instead of counting every map RSVP. |
| 4. Sponsored Reward Drops | Merge into existing D10, F12 and F13 surfaces · RF5 | Eight invented sponsors already exist locally. Reuse their IDs and protect stack controls. |
| 5. Rewards wallet | Build P1 · RF7 | Profile can show a separate demo total and explain each entry without calling Bilt. |
| 6. Neighborhood Passport | Defer/Stretch P3 · RF9 | Existing stamps support a small exploration challenge. Cut first if Q needs time. |

Cut real point issuance, redemption, cash value, notifications and recurring Rent Day multipliers from this round. Flyer cannot verify physical attendance from a Going RSVP.

## Approved experience and scoring

1. Open a flyer, tap **Invite & Earn**, then share or copy the event-specific link. Keep regular Share available.
2. The recipient sees the event, the benefit for each party and **Accept invite & go**. Opening a link creates no RSVP.
3. Count only a first eligible Going RSVP through that action. Award **25 demo points each** to host and guest. An eligible sponsored event pays **50 each**.
4. A host gains a **50-point bonus at three guests** and **another 100 at five** per event. Count at most five guests toward base rewards. Explain the cap before acceptance.
5. Example: three guests at an ordinary event give the host 125 points. Five sponsored guests give the host 400. A sponsored guest earns 50 once.
6. Compute each side from qualifying nonvoided attributions. Limit the host’s base credit to five. Each distinct guest still earns their individual award.
7. Canceling Going invalidates that guest’s credit and recalculates the host total. Rejoining cannot earn again. Do not imply that a signup or a share earned points.
8. Show recent demo points for retained events. Existing expiry deletes events seven days after they end. Never promise a lifetime balance.
9. In local mode, show **Simulate guest RSVP** and an undo action. Keep simulation visibly separate from actual link sharing. Never simulate a guest in Supabase mode.

**Approved scope** · The user approved the rates, cap, cancellation policy and migration through production application in T.
No new application dependencies or real Bilt credit. The user separately approved production automation and persistent seeding in S.

## Schedule and verification

- All times are ET. Complete the Q baseline vault gate first. Aim for R by Saturday noon, S by 6pm, T by 9pm and optional U by 10pm.
- Protect P0. If late, skip U, then sponsor map decorations. If attribution fails, keep ordinary sharing and disable connected rewards. Never show simulated success on production.
- Stop feature work at 10pm. Reserve four hours for Q and two for M before the Sunday Dec 13 4am freeze. Target submission at 7:30am, deadline 8am.
- Parallel owners edit only their listed files. Arrows mean serial work. The lead owns all `src/App.tsx` wiring and vault changes. No concurrent Q or M edits.
- **Verify** applies to each task. Write failing Node tests for logic first. Run the listed focused checks, then `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` and `git diff --check`.
- **Mobile** adds Playwright MCP against `npm run dev` at localhost:5173 with no keys, at 390×844 and 375×667. Confirm street labels, tap targets, keyboard, Escape and zero console errors.
- Save only synthetic screenshots under `.playwright-mcp/`. Stop the test server afterward. Never log member data, invite codes, credentials or tokens. No outbound messages during verification.
- Request reviewer sign-off before every nontrivial commit. At every gate log shipped files, checks, limitations and next wave. Update index, decisions, overview and gotchas as applicable. Commit before advancing.

## R — Attribution and point rules

**Done locally** · PostgreSQL 16 passed both migrations and the rollback-only SQL suite. Two concurrent sessions produced exactly one accepted claim for the same guest.
The test harness used fictional auth identities. Wave S must consume the parsed URL before callback cleanup and replace browser history with the sanitized link.
S applied migration 0002 ahead of publication. RF8 retains live regression checks.

### RF1 · Private referral data (S5 R, P1)

**Depends on** Q baseline exit and the existing migration approval. Parallel with RF2.

**Files** · `supabase/migrations/0002_referrals.sql`, `supabase/tests/referrals.sql`, `src/lib/types.ts`.

**Interfaces** · Define ReferralSummary and the three [authenticated RPCs](./index.md#referral-contract-planned). Keep codes separate from committed RSVP attribution.

- [x] Write isolated SQL tests for two hosts, distinct guests, concurrent acceptance, wrong event, self, existing Going, expired flyers, cancellation, replay and access isolation.
- [x] Use stable random invite UUIDs per host and occurrence. Enforce one attribution per guest and occurrence. Validate the current start and end against server time.
- [x] Enable RLS and deny direct table access. Restrict functions to authenticated callers. Use a fixed empty search path and schema-qualified names for privileged routines.
- [x] Atomically accept only a first Going transition. Permit an Interested guest to upgrade once. Serialize competing attempts. Reject invalid inputs without changing RSVPs.
- [x] Void credit on cancellation or key changes. Retain a tombstone for ordinary prior Going rows too. Test direct deletion, status changes and rejoining through another inviter.
- [x] Return caller-only aggregates. Exclude mismatched occurrences after reseeding. Cascade with existing account and flyer deletion. Keep ordinary writes functional without invitation context.
- [x] Verify on disposable PostgreSQL with simulated auth identities. Test concurrent sessions on PostgreSQL separately if the local harness serializes queries. Production application moved to S for the approved release.
- [x] Commit `Add private event invitations and atomic referral attribution`.

### RF2 · Link parsing and scoring (S5 R, P1)

**Depends on** Q baseline exit. Parallel with RF1. Use primitive inputs independent of RF1’s new types.

**Files** · `src/lib/{inviteLinks,referralRewards,share}.ts` and adjacent tests.

**Interfaces** · Parse the flyer and invite together. Score guest count and joined status per event. Keep ordinary Share behavior unchanged.

- [x] Start with `node --test src/lib/{inviteLinks,referralRewards,share}.test.ts`. Test missing, duplicate and malformed parameters, URL encoding, cancellation and ordinary links.
- [x] Keep codes out of generic links and external merchant URLs. Strip the invite parameter after parsing. Never apply it to another card, Checkout callback or crawl.
- [x] Use the exact D10 seed UUIDs ending in 37, 45, 54, 63, 72, 81, 89 and 98. Never infer sponsorship from titles, user descriptions or boosted flags.
- [x] Test counts 0–6, both award sides, 125 and 400 examples, cancellation below a threshold and invalid counts. Sharing, opening and aborted shares award zero.
- [x] Verify. Commit `Define invite links and deterministic demo point rules`.

### RF3 · Local and connected adapters (S5 R, P1)

**Depends on** RF1 and RF2. One serial owner.

**Files** · `src/lib/backend/{types,local,supabase,referrals}.ts`, `src/lib/localInvites.ts`, adjacent adapter and local tests.

**Interfaces** · Implement the three Backend methods. Add a local-only simulation method. Keep ordinary `setRsvp` independent.

- [x] Run `node --test src/lib/localInvites.test.ts src/lib/backend/{local,referrals}.test.ts`. Mock the RPC interface without adding dependencies.
- [x] Test stable codes, bounded storage, corrupt state, distinct simulated guests, undo, next-night seed reuse, expired posts and missing RPCs.
- [x] Limit simulation to five guests. Keep guest changes out of real RSVPs. A local link opens its event but cannot settle credit across devices.
- [x] Convert service errors to unavailable. Never block initial map load, silently switch a connected user to simulation or downgrade a failed invite to a normal RSVP.
- [x] Verify and run Mobile for key-free startup and regular RSVPs. Commit `Support local referral rehearsal and authenticated Supabase invitations`.

- [x] **Phase-exit vault update** for R.

## S — Invite, squad and sponsored discovery

### RF4 · Invite panel and squad progress (S5 S, P1)

**Depends on** R. Parallel with RF5.

**Files** · `src/components/{InvitePanel,FlyerCard}.tsx`.

**Interfaces** · Controlled panel props for event, summary, backend mode, accepted state, pending action, error, invite and acceptance callbacks.

- [x] Sketch mobile cases for host, recipient, unavailable service, existing Going, partial squad and capped squad. Use an optional slot until RF6 supplies handlers.
- [x] Show demo labels, two-sided terms, guest progress and the next threshold. Keep the card scrollable and Checkout reachable. Use one sheet at a time.
- [x] Request the link on explicit action. Offer Share and Copy once ready so both run from a user gesture. Handle canceled shares and denied clipboard access.
- [x] Provide local-only simulation and undo controls through optional callbacks. Hide both when connected. Disable controls while pending and stop at five simulated guests.
- [x] Verify the component and the unchanged card using Mobile. RF6 owns integrated mobile acceptance after both component commits. Commit `Show Invite and Earn terms and squad progress on flyers`.

### RF5 · Sponsored reward discovery (S5 S, P1)

**Depends on** R. Parallel with RF4.

**Files** · `src/components/{FlyerPin,DiscoveryControls}.tsx`, `src/lib/{discovery,discovery.test}.ts`.

**Interfaces** · Extend DiscoveryQuery with an optional sponsored-only flag. Reuse RF2 eligibility logic in pins and search.

- [x] Run `node --test src/lib/{discovery,referralRewards,pinGroups}.test.ts`. Verify eight eligible local events and combined text, vibe and area filters.
- [x] Add a compact gold demo reward badge with an accessible label. Preserve category icons, countdowns, stop numbers and group counts. Avoid implying a real sponsor endorsement.
- [x] Accept an optional sponsor availability prop. RF6 supplies it. Hide the filter when no sponsors exist. Clear it with other filters. The separately approved production seed includes D10.
- [x] Verify and run Mobile on single and stacked pins. RF6 owns integrated filtering checks. Commit `Highlight fictional sponsored rewards in discovery`.

### RF6 · Connect invitation actions (S5 S, P1)

**Depends on** RF4 and RF5. Lead only.

**Files** · `src/App.tsx`, `src/state/{useReferrals,useFlyerData}.ts`, `src/components/FriendsGoing.tsx` if needed.

**Interfaces** · Keep a pending invite for the matching card only. Refresh after authenticated acceptance, existing RSVP events and Profile opens. No polling.

- [x] Run `node --test src/lib/{share,inviteLinks,bilt,discovery}.test.ts`. Cover regular links, expired cards, changing flyers, returning from Checkout and clearing all filters.
- [x] Wire simulation and undo only for the local backend. Refresh counts after both actions. Pass sponsor availability from active flyers and include the flag in filter resets.
- [x] Accept once on explicit confirmation. Disable repeated taps. Refresh Going and summary only after the server confirms. Preserve regular RSVP and payment flows.
- [x] Guard stale responses during rapid card changes. Handle unavailable, invalid and self invites. Do not mix sponsor or demo data into BiltMemberContext.
- [x] Verify and run Mobile for RF4 and RF5. Exercise the cap, undo, canceled sharing, combined sponsor search and Checkout reachability. Commit `Wire explicit referral acceptance without changing Checkout`.

- [x] **Phase-exit vault update** for S.

## T — Wallet and rollout

### RF7 · Demo rewards wallet (S5 T, P1)

**Depends on** S. Lead wires App after component work.

**Files** · `src/components/{RewardsWallet,ProfileSheet}.tsx`, lead `src/App.tsx`, `src/lib/referralRewards.test.ts`.

**Interfaces** · Consume caller summaries and RF2 scores. Keep the wallet inside Profile, separate from real points and saved events.

- [x] Run `node --test src/lib/{referralRewards,saved,rewards}.test.ts`. Check empty, pending, unavailable, revoked, mixed guest and host activity, and the retention boundary.
- [x] Show recent total, event-level breakdown, active guest count and next bonus. Explain that demo points cannot be redeemed and expire with retained activity.
- [x] Verify and run Mobile with disconnected and fictional connected snapshots. Check Profile stamps, saved items and offers remain reachable.
- [x] Commit `Show recent simulated rewards separately from Bilt loyalty`.

### RF8 · Validate and apply the approved migration (S5 T, P1)

**Depends on** RF7 and reviewed RF1 SQL. Lead only. The user approved production application using existing settings. This planning task performs no migration.

**Files** · [Migration playbook](../playbooks/migrations.md), `docs/vault/overview.md`, dated session log and `README.md`.

**Interfaces** · Existing linked Flyer project, migration 0002 only. Keep existing credentials private. S handled the D10 seed and production automation separately.

- [ ] Repeat isolated SQL tests and Verify. Compare the linked reference with configured Flyer URLs without printing values. Verify the operator session.
- [x] Completed in S. Follow the playbook dry run with `--skip-vault`. Stop on target drift, unexpected pending migrations or failed tests. Apply only the reviewed change.
- [ ] Verify grants and caller isolation. With isolated test profiles, check one accepted RSVP, two competing hosts, both wallets, refresh, cancellation, replay and unaffected regular RSVPs.
- [ ] Prefer rollback-only test transactions. Obtain separate permission for persistent production fixtures beyond the approved migration. Keep real accounts and screenshots out of these tests.
- [ ] Run Mobile and verify existing P0 paths during RPC failure. If the release fails, keep the prior app and disable affected features. Never drop data to roll back.
- [ ] Commit `Record referral migration verification and release limitations`.

- [ ] **Phase-exit vault update** for T.

## U — Optional passport

### RF9 · Neighborhood Passport progress (S5 U, P3)

**Deferred** · The 04:43 ET session recorded RF9 as skipped. The later approval allows RF9 only if time permits after core work. Keep it outside R–T. Depends on T.

**Files** · `src/components/ProfileSheet.tsx`, `src/lib/{rewards,rewards.test}.ts`.

**Interfaces** · Existing neighborhoodBadges and GoingVisit. No extra table, location history or new balance.

- [ ] Run `node --test src/lib/{rewards,streak}.test.ts`. Count distinct areas once using existing NYC night rules. Test repeat visits, missing areas and the three-area milestone.
- [ ] Show progress toward exploring three neighborhoods alongside stamps. Describe RSVP-based progress accurately. Avoid claiming confirmed attendance.
- [ ] Verify and run Mobile. Commit `Show neighborhood exploration progress beside stamps`.

- [ ] **Phase-exit vault update** for U or record the cut. Return to [Q verification](./s5-features.md#wave-q--integration-and-release) before M.
