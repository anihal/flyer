# Playbook: Migrations

Status: not verified. No Supabase project exists yet.

Warning: ask your user before you write or run a migration.

1. Put each migration in `supabase/migrations/NNNN_<name>.sql`. Do not edit a migration after it runs.
2. Keep `src/lib/types.ts` in step with the schema in the same commit.
3. Apply the migration in one of 2 ways:
   - Paste the SQL into the Supabase dashboard SQL editor.
   - Run `npx supabase login`, then `npx supabase link`, then `npx supabase db push`.
4. Run the seed script after a reset: `node --env-file=.env scripts/seed.ts`.
5. To check a migration without Supabase, use local Postgres 16 (`/usr/lib/postgresql/16/bin` in cloud sessions). First create stubs: roles `anon` and `authenticated`, `auth.users(id uuid pk)`, `auth.uid()` reading `request.jwt.claim.sub`, `storage.buckets`, `storage.objects` with RLS on, `storage.foldername()`, and `create publication supabase_realtime`. Grant table access to `authenticated`, because Supabase does that by default. Then `set role authenticated` with `set_config('request.jwt.claim.sub', ...)` to test the policies.
6. Seeding note: `public.users.id` references `auth.users`, so the D8 seed script must create the seed users in `auth.users` first, with the fixed seed ids (admin API).
