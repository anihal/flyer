# Gotchas

Non-obvious traps. Format: problem -> cause -> fix. Newest first. Copy `_templates/gotcha.md`.

- **2026-12-12 | Resizing a phone hid a route stop behind the itinerary**
  - Crossing between phone sizes kept the same desktop breakpoint. The camera retained the previous sheet padding.
  - Refit active routes on MapLibre resize. Check both markers after shrinking from 390×844 to 375×667.

- **2026-12-12 | Concurrent tabs could create multiple payable Whop links**
  - Both requests could read an empty order history before either saved the new checkout.
  - Migration 0005 enforces one pending order per user. Return the saved checkout on conflict. Two simultaneous production requests returned the same URL.

- **2026-12-12 | Whop draft functions return 503 or 500**
  - Netlify production-only variables stay out of draft functions even with a production build context.
  - Check the production endpoint with an unsigned request and Whop’s test event. Keep production credentials out of previews.

- **2026-12-12 | Recent activity collapsed after unrelated RSVPs**
  - Replacing the wallet with loading text on every refresh unmounted its open disclosure.
  - Show loading on entry. Keep the previous result during background refreshes. Test with a delayed summary after another RSVP.

- **2026-12-12 | A canceled RSVP carried across a reseed could earn referral credit**
  - Reseeding moves the start time while keeping the same flyer ID. A cancellation could mark only the old occurrence and leave the new one eligible.
  - Record the current occurrence on departure if both parents remain. Test cancellation, replay and deletion cascades in `supabase/tests/referrals.sql`.

- **2026-12-12 | A completed Checkout could grant a different item**
  - The redirect supplied the target while the server checked only status. Read the original order from the authenticated session and compare both type and ID.
  - Keep the internal redirect order ID out of this comparison. See `netlify/functions/lib/biltCheckout.test.ts`.

- **2026-12-12 | Production pins appeared over a blank basemap**
  - Vite omitted the worker because MapLibre builds the filename dynamically. Dev worked with the existing pre-bundling exclusion.
  - Import the worker module with `?url` in `FlyerMap.tsx`. Call `setWorkerUrl` before creating the map.
  - Verify the hashed worker returns JavaScript and confirm street labels in the Netlify draft. Pin counts alone missed this failure.

- **2026-12-12 | Invalid local start times can break the profile**
  - A malformed saved timestamp can reach `nightKey` during render. Skip invalid dates in `listMyGoingVisits` before calculating the streak.
  - See `src/lib/backend/visits.test.ts`.

- **2026-12-12 | String search links expire and extraction can return invalid dates**
  - Google results can use six-hour redirects. Save the fetch response’s `x-final-url`. Skip unresolved redirects even with a custom API host.
  - One page returned a URL as `startsAt`. Require a date pattern in the schema and validate timestamps before normalization.
  - See `netlify/functions/lib/sources/string.ts` and [String search](https://docs.usestring.ai/api-reference/search).

- **2026-12-12 | Supabase wildcard counts can become null in JSON**
  - Supabase parses the wildcard total as NaN. Both scheduled functions reject missing, negative and unsafe counts before reporting success.

- **2026-12-12 | Netlify Dev hides scheduled return bodies**
  - The local URL returns a debugging notice. Check logs or invoke the handler directly for its JSON summary.
  - See [scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/).

- **2026-12-12 | Small NYC permit queries returned no usable events**
  - Long installations filled the first 30 rows before Flyer applied its 12-hour duration limit.
  - Restrict starts to the past 12 hours or later in the Socrata query. Keep the duration check before GeoSearch.
  - See `netlify/functions/lib/sources/nycPermits.ts`.

- **2026-12-11 | A “Now” post appeared a minute away**
  - The form used the submission time. The map still used the previous minute tick, so “Happening now” hid the new pin.
  - Refresh `now` after creating a flyer in `src/state/useFlyerData.ts`.

- **2026-12-11 | Expired pins disappeared without fading**
  - The entrance animation overrode the exit animation. The 500 ms fallback still removed the marker, so the count looked correct.
  - Keep the portal mounted through the fade. Give `.flyer-pin-drop.pin-out` precedence and override the inline delay in `src/index.css`.
  - Listen for the `pin-out` animation ending when verifying this behavior.

- **2026-12-11 | Map never fires `load` in a cloud sandbox**
  - **Problem:** In a Claude Code cloud session, Playwright showed no basemap, and `styleLoaded` layers (walk circle, crawl route) never drew.
  - **Cause:** The sandbox proxy blocks `basemaps.cartocdn.com`, so the style request fails.
  - **Fix:** In the check script, `page.route(/basemaps\.cartocdn\.com/, ...)` and fulfill a blank style: `{"version":8,"sources":{},"layers":[{"id":"bg","type":"background"}]}`. Pins and layers then render. `scripts/ui-check.mjs` needs macOS Chrome, so use Playwright from `require('playwright')` there.

- **2026-12-11 | Pins outside the viewport fail Playwright clicks**
  - **Problem:** `locator('.flyer-marker button').first().click()` timed out with "element is outside of the viewport".
  - **Cause:** Markers are placed by the map. Many sit off-screen, and Playwright cannot scroll a map.
  - **Fix:** Find a button whose `getBoundingClientRect()` is inside the viewport, then `page.mouse.click(x, y)`.

- **2026-12-11 | oxlint enforces `react-hooks/exhaustive-deps`**
  - **Problem:** A reviewer claimed the rule was off and the `eslint-disable-next-line` on a keyed `useMemo` was noise. Removing it gave 2 warnings.
  - **Cause:** oxlint maps `eslint-disable` comments to its own `react-hooks` plugin.
  - **Fix:** Keep the directive with a reason comment (`src/App.tsx`, `routePoints`). Check reviewer claims with `npm run lint`.

- **2026-12-11 | A non-JSON 2xx from Bilt escaped as a 500**
  - **Problem:** Review found that `res.json()` on an HTML gateway page threw a `SyntaxError`, not the 502 path.
  - **Cause:** Node's JSON `SyntaxError` quotes the raw body, so a log could also leak part of a Bilt response.
  - **Fix:** Wrap the parse and throw `BiltUpstreamError` (`netlify/functions/lib/biltCheckout.ts`, `callBilt`). A test covers it.

- **2026-12-11 | `tsc -b` fails on `import.meta.env` in geo.ts**
  - **Problem:** `npm run typecheck` reported TS2339 "Property 'env' does not exist on type 'ImportMeta'" in `src/lib/geo.ts`.
  - **Cause:** A test file imports `geo.ts`, so `tsconfig.node.json` checks it. That config has only Node types.
  - **Fix:** Add `/// <reference types="vite/client" />` at the top of `src/lib/geo.ts`. Keep `import.meta.env?.` so Node can still import it.

- **2026-12-11 | MapLibre map renders blank**
  - **Problem:** The map container had zero height, and the worker failed to load in dev.
  - **Cause:** MapLibre CSS sets `position: relative` on the container and beats Tailwind layered classes. Vite pre-bundling breaks the worker URL.
  - **Fix:** Position a wrapper div, not the map container (`src/App.tsx`). Exclude `maplibre-gl` from `optimizeDeps` (`vite.config.ts`).

- **2026-12-11 | oxlint warns `react(set-state-in-effect)`**
  - **Problem:** `npm run lint` warned on `setState` calls inside `useEffect` in `src/App.tsx`.
  - **Cause:** oxlint enforces the React rule against synchronous `setState` in an effect body.
  - **Fix:** Adjust state during render behind a guard (see the deep-link and "just ended" blocks in `src/App.tsx`). Keep effects for external sync only, such as `history.replaceState`.

- **2026-12-11 | Playwright MCP says "Browser is already in use"**
  - **Problem:** Every Playwright MCP call failed, so the UI check could not run.
  - **Cause:** Another session holds the shared Playwright Chrome profile.
  - **Fix:** Close the other session. Otherwise start `npm run dev` and run `node scripts/ui-check.mjs .playwright-mcp 390 844`. It drives headless Chrome over CDP with a temp profile.

- **2026-12-11 | Share test shows no toast in headless Chrome**
  - **Problem:** Clicking Share showed no "Link copied" toast.
  - **Cause:** Mobile emulation exposes `navigator.share`, so the share sheet path runs. A JS `.click()` also lacks user activation, so clipboard writes fail.
  - **Fix:** Use a real `Input.dispatchMouseEvent` click, and remove `navigator.share` to test the clipboard path.

- **2026-12-11 | New Netlify site returns 401**
  - **Problem:** `flyer-nyc.netlify.app` served a "Login Redirect" page with HTTP 401.
  - **Cause:** The team default turns on team-login protection (`sso_login: true`) for new projects.
  - **Fix:** Set Project configuration → Project visibility → Production and Deploy Preview to Public. Check with `npx netlify-cli api getSite`.

- **2026-12-11 | `netlify env:import` prints every secret**
  - **Problem:** `npx netlify-cli env:import .env` printed all values, including `SUPABASE_SERVICE_ROLE_KEY` and `BILT_CHECKOUT_CLIENT_SECRET`, into the terminal and the session transcript.
  - **Cause:** The CLI shows an "Imported environment variables" table with values.
  - **Fix:** Do not run it where output is logged, recorded, or screenshotted. Check with `npx netlify-cli env:list`, which shows names only. Rotate any key that a shared log exposes.

- **2026-12-11 | Map pins drew over the UI**
  - **Problem:** Pins (z-index 10–30) painted over the wordmark, the error banner, and the z-20 flyer card.
  - **Cause:** `.maplibregl-map` is `position: relative` with no z-index, so marker z-indexes join the page's root stacking context.
  - **Fix:** Wrap `FlyerMap` in `<div className="absolute inset-0 isolate">` in `App.tsx`. Overlays then need no z-index race with pins.

- **2026-12-11 | Rehearsal RSVPs inflated the next night's streak**
  - **Problem:** A Friday "I'm going" on a seed flyer still showed on Saturday, and the streak read 4.
  - **Cause:** Seed flyer ids are fixed, but their times move to each new night. Saved RSVPs were keyed only by flyer id.
  - **Fix:** `flyer:local:v1` stores `night`. A save from another night keeps only RSVPs on my own flyers.

- **2026-12-12 | Production badge intercepted mobile taps**
  - Netlify injects a fixed iframe on the public site. At 390×844 its hit area covered the sponsor search submit button and part of the invitation action.
  - Reserve bottom padding for sheets when the badge exists. Verify on the published URL with real clicks, including Show 8 flyers.

- **2026-12-12 | Reopening the bar after midnight lost the crew**
  - Active RSVP reads omit the ended set. Use the rehearsal’s original eligible attendees for the invite list.

- **2026-12-12 | Production badge blocked Back to Flyer after mock checkout**
  - The success sheet used fixed padding. Use the same `--sheet-bottom` clearance as event cards and scroll short screens.
  - Test the full sequence with the Netlify badge present, including a real pointer click on Back to Flyer.

## Demo replies and card dismissal

Closing the afterparty card unmounts its controls. Schedule Alex’s simulated reply from Tony’s pending crew invites in App so closing the card does not cancel it.

## Venue map fit

A pitched map grouped the closest bar with the venue on a 375×667 phone. Fit nearby pins top-down above the 45dvh panel. Refit on resize or a change in bounds so clock updates preserve manual panning.
