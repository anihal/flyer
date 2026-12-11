# Gotchas

Non-obvious traps. Format: problem -> cause -> fix. Newest first. Copy `_templates/gotcha.md`.

- **2026-12-11 | MapLibre map renders blank**
  - **Problem:** The map container had zero height, and the worker failed to load in dev.
  - **Cause:** MapLibre CSS sets `position: relative` on the container and beats Tailwind layered classes. Vite pre-bundling breaks the worker URL.
  - **Fix:** Position a wrapper div, not the map container (`src/App.tsx`). Exclude `maplibre-gl` from `optimizeDeps` (`vite.config.ts`).
