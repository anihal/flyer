# Playbook: Migrations

Status: not verified. No Supabase project exists yet.

Warning: ask your user before you write or run a migration.

1. Put each migration in `supabase/migrations/NNNN_<name>.sql`. Do not edit a migration after it runs.
2. Keep `src/lib/types.ts` in step with the schema in the same commit.
3. Apply the migration in one of 2 ways:
   - Paste the SQL into the Supabase dashboard SQL editor.
   - Run `npx supabase login`, then `npx supabase link`, then `npx supabase db push`.
4. Run the seed script after a reset: `node --env-file=.env scripts/seed.ts`.
