# Playbook: Deploy

Verified 2026-12-12. Site `flyer-nyc` (https://flyer-nyc.netlify.app), project ID `fe5bdfb5-a8c9-49b9-ae4b-58a12054dd39`.

Warning: never commit `.env`. Set secrets in Netlify site settings.

Push tested code to main. `.github/workflows/deploy.yml` installs from the lockfile, runs lint, typecheck and tests, checks the branch head and Supabase build settings, then builds and publishes via the Netlify CLI. Verify with `gh run list --workflow deploy.yml` and check the public site. Keep `NETLIFY_AUTH_TOKEN` in GitHub Actions secrets. Rotate it there if the Netlify login is revoked. Database updates and manual seeds require separate approval.

## Manual fallback

1. Run `npx netlify-cli login` once. It opens a browser.
2. The folder is linked to `flyer-nyc` (`.netlify/state.json`). For a new clone, run `npx netlify-cli link --name flyer-nyc`.
3. Confirm the linked site and production context. Check configured variable names against the README without displaying values.
   - Use Netlify project settings for approved changes. Avoid bulk imports because the CLI prints secret values.
   - Leave String disabled without a production key. The map style and API URLs have defaults.
4. Run `npm run build` and fix all errors.
5. Run `npx netlify-cli deploy --build --context production` for a draft URL. Verify street labels, the worker response and pins before publishing.
6. Run `npx netlify-cli deploy --build --prod` to publish.
7. Set Site configuration → Access & security → Visitor access to public. The team default returns 401 with a Netlify login page.
8. Open **Logs → Functions** in the Netlify dashboard. Verify hourly `ingest-events`, `expire-flyers` every 15 minutes and daily `renew-demo` at 05:00 UTC.
