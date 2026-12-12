# 2026-12-11 — S0 deploy and S1 logic (waves A–D)

- **Goal:** Deploy a hello-world site, collect keys, and build the pure logic, seed data, and local backend for the map.
- **Changes:** Deployed `flyer-nyc` to Netlify ([[playbooks/deploy]]). Set the Supabase keys in `.env` and in Netlify. Added `src/lib/{time,streak,filters,share,pinStyle}.ts`, `src/state/useLocation.ts`, `src/data/seed.ts`, and `src/lib/backend/{types,local,index}.ts`. `npm test` reports 54 pass, also with `TZ=UTC`.
- **Failures:** The new site returned 401 because of team-login protection. `tsc -b` failed on `import.meta.env` in `geo.ts`. See [[gotchas]]. Review caught a local-backend bug: removing a seed RSVP came back after a reload.
- **Next step:** S1 wave E: F2 `useFlyerData`, then F3 live map with pins, then F4 flyer card. The lead wires `src/App.tsx`.
