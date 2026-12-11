# Playbook: Deploy

Status: not verified. No Netlify site exists yet.

Warning: never commit `.env`. Set secrets in Netlify site settings.

1. Run `npx netlify-cli login` once. It opens a browser.
2. Run `npx netlify-cli init` once to link the folder to a site.
3. Set each key from `.env.example` in Netlify: Site configuration → Environment variables.
4. Run `npm run build` and fix all errors.
5. Run `npx netlify-cli deploy` for a draft URL. Check the map loads.
6. Run `npx netlify-cli deploy --prod` to publish.
7. Check the scheduled functions in the Netlify dashboard: Logs → Functions.
