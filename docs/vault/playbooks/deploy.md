# Playbook: Deploy

Status: verified 2026-12-11. Site `flyer-nyc` (https://flyer-nyc.netlify.app), project ID `fe5bdfb5-a8c9-49b9-ae4b-58a12054dd39`.

Warning: never commit `.env`. Set secrets in Netlify site settings.

1. Run `npx netlify-cli login` once. It opens a browser.
2. The folder is linked to `flyer-nyc` (`.netlify/state.json`). For a new clone, run `npx netlify-cli link --name flyer-nyc`.
3. Fill `.env`, then run `npx netlify-cli env:import .env`. Check with `npx netlify-cli env:list`.
4. Run `npm run build` and fix all errors.
5. Run `npx netlify-cli deploy --build` for a draft URL. Check the map loads.
6. Run `npx netlify-cli deploy --build --prod` to publish.
7. Set Site configuration → Access & security → Visitor access to public. The team default returns 401 with a Netlify login page.
8. Check the scheduled functions in the Netlify dashboard: Logs → Functions.
