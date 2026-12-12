import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminClient } from '../netlify/functions/lib/supabaseAdmin.ts'
import { buildPersistentDemo } from './demoWindow.ts'
import type { User } from '../src/lib/types.ts'

class SeedError extends Error {}

async function ensureAuthUser(client: SupabaseClient, { id, name }: User, number: number) {
  const email = `seed-${number}@flyer.test`
  const admin = client.auth.admin
  const created = await admin.createUser({ id, email, email_confirm: true, user_metadata: { name } })
  let user = created.data.user
  if (created.error) {
    const { code, status } = created.error
    if (code !== 'email_exists' && code !== 'user_already_exists' && code !== 'conflict') {
      throw new SeedError(`Could not create seed user ${number} (HTTP ${status})`)
    }
    // A duplicate email alone does not guarantee the expected foreign key exists.
    const existing = await admin.getUserById(id)
    if (existing.error) throw new SeedError(`Could not verify existing seed user ${number}`)
    user = existing.data.user
  }
  if (user?.id !== id || user.email !== email) {
    throw new SeedError(`Auth identity mismatch for seed user ${number}`)
  }
}

async function seed() {
  const client = getAdminClient()
  const { data } = buildPersistentDemo(new Date())
  for (const [index, user] of data.users.entries()) {
    await ensureAuthUser(client, user, index + 1)
  }

  const batches = [
    ['users', data.users, 'id'],
    ['flyers', data.flyers, 'id'],
    ['friendships', data.friendships, 'user_id,friend_id'],
    ['crawls', data.crawls, 'id'],
    ['crawl_stops', data.crawlStops, 'crawl_id,position'],
    ['rsvps', data.rsvps, 'user_id,flyer_id'],
  ] as const
  for (const [table, rows, onConflict] of batches) {
    const { error, status } = await client.from(table).upsert<(typeof rows)[number]>(rows, { onConflict })
    if (error) throw new SeedError(`Could not upsert ${table} (HTTP ${status})`)
    console.log(`${table}: ${rows.length}`)
  }
}

await seed().catch((error: unknown) => {
  // Never print raw client errors, which can contain request details.
  console.error(error instanceof SeedError ? error.message : 'Seed failed. Check Supabase settings and connectivity.')
  process.exitCode = 1
})
