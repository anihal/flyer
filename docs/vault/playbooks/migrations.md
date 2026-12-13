# Playbook: Migrations

Flyer production has 0001, 0002, 0004 and 0005. The repository contains no 0003 migration.
For a new project, apply the four files in numeric order after approval. Migration 0004 creates `whop_orders`. Migration 0005 enforces one pending checkout per user. The live D7 checks passed on 2026-12-11.

Warning: ask your user before you write or run a migration.

1. Put each migration in `supabase/migrations/NNNN_<name>.sql`. Do not edit a migration after it runs.
2. Keep `src/lib/types.ts` in step with the schema in the same commit.
3. Run `npx supabase login`. Confirm the project reference matches the configured Supabase URL.
4. Preview with `npx supabase db push --remote=<ref> --skip-vault --dry-run` using the project reference in place of `<ref>`.
5. Check the target and pending migrations. After approval, repeat the command without `--dry-run`.
6. Verify the schema and access policies on that project. Get separate approval before running the seed script.
