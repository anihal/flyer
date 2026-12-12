# Gotchas

Non-obvious traps. Format: problem -> cause -> fix. Newest first. Copy `_templates/gotcha.md`.

- **2026-12-11 | MapLibre map renders blank**
  - **Problem:** The map container had zero height, and the worker failed to load in dev.
  - **Cause:** MapLibre CSS sets `position: relative` on the container and beats Tailwind layered classes. Vite pre-bundling breaks the worker URL.
  - **Fix:** Position a wrapper div, not the map container (`src/App.tsx`). Exclude `maplibre-gl` from `optimizeDeps` (`vite.config.ts`).

- **2026-12-11 | New Netlify site returns 401**
  - **Problem:** `flyer-nyc.netlify.app` served a "Login Redirect" page with HTTP 401.
  - **Cause:** The team default turns on team-login protection (`sso_login: true`) for new projects.
  - **Fix:** Set Project configuration → Project visibility → Production and Deploy Preview to Public. Check with `npx netlify-cli api getSite`.
