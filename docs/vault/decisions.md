# Decisions

Architecture decision log. Newest first. Copy `_templates/decision.md`.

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
