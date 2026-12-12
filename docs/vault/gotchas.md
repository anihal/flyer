# Gotchas

Non-obvious traps. Format: problem -> cause -> fix. Newest first. Copy `_templates/gotcha.md`.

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
