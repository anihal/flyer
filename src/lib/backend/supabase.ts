import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import { connectedReferrals } from './referrals.ts'
import { nightKey } from '../time.ts'
import type { Flyer, Rsvp, User } from '../types.ts'
import type { Backend, GoingVisit } from './types.ts'

type Result = { data: unknown; error: { message: string } | null }

function unwrap<T extends Result>(table: string, result: T): Extract<T, { error: null }>['data']
function unwrap(table: string, result: Result): unknown {
  if (result.error) throw new Error(`${table}: ${result.error.message}`, { cause: result.error })
  return result.data
}

function profiles(client: SupabaseClient) {
  let profile: Promise<User> | undefined

  async function loadProfile(): Promise<User> {
    const { session } = unwrap('auth', await client.auth.getSession())
    const user = session?.user ?? unwrap('auth', await client.auth.signInAnonymously()).user
    if (!user) throw new Error('auth: Missing anonymous user')
    const id = user.id
    unwrap('users', await client.from('users').upsert({ id, name: 'Night Owl' }, { ignoreDuplicates: true }))
    return unwrap('users', await client.from('users').select().eq('id', id).single<User>())
  }

  // Concurrent initial reads must see the profile trigger's friendships and past RSVPs.
  function me(): Promise<User> {
    profile ??= loadProfile().catch((error) => {
      profile = undefined
      throw error
    })
    return profile
  }

  return {
    me,
    async setDisplayName(name) {
      const { id } = await me()
      const result = await client.from('users').update({ name }).eq('id', id).select().single<User>()
      const updated = unwrap('users', result)
      profile = Promise.resolve(updated)
      return updated
    },
    async listUsers() {
      await me()
      return unwrap('users', await client.from('users').select())
    },
    async listFriendIds() {
      const { id } = await me()
      const result = await client.from('friendships').select('friend_id').eq('user_id', id)
      return unwrap('friendships', result).map((row) => row.friend_id)
    },
  } satisfies Pick<Backend, 'me' | 'setDisplayName' | 'listUsers' | 'listFriendIds'>
}

function flyers(client: SupabaseClient, me: Backend['me']) {
  async function uploadPhoto(userId: string, photo: File): Promise<string> {
    if (photo.size > 5 * 1024 * 1024) throw new Error('flyer-images: Photo exceeds 5 MB')
    const ext = /\.([a-z0-9]{1,10})$/i.exec(photo.name)?.[1].toLowerCase() ?? 'jpg'
    const path = `${userId}/${crypto.randomUUID()}.${ext}`
    const bucket = client.storage.from('flyer-images')
    unwrap('flyer-images', await bucket.upload(path, photo, { contentType: photo.type || 'image/jpeg' }))
    return bucket.getPublicUrl(path).data.publicUrl
  }

  return {
    async listActiveFlyers(now) {
      const result = await client.from('flyers').select().gt('ends_at', now.toISOString()).order('starts_at')
      return unwrap('flyers', result)
    },
    async listHosted() {
      const { id } = await me()
      const result = await client.from('flyers').select().eq('created_by', id).eq('source', 'user')
        .order('starts_at', { ascending: false }).limit(100)
      return unwrap('flyers', result)
    },
    async editFlyer(flyerId, input, photo) {
      const { id } = await me()
      const image_url = photo ? await uploadPhoto(id, photo) : input.image_url
      const result = await client.from('flyers').update({ ...input, image_url }).eq('id', flyerId)
        .eq('created_by', id).eq('source', 'user').select().single<Flyer>()
      return unwrap('flyers', result)
    },
    async createFlyer(input, photo) {
      const { id } = await me()
      const image_url = photo ? await uploadPhoto(id, photo) : input.image_url
      const row = { ...input, image_url, source: 'user', source_url: null, created_by: id, boosted: false }
      return unwrap('flyers', await client.from('flyers').insert(row).select().single<Flyer>())
    },
  } satisfies Pick<Backend, 'listActiveFlyers' | 'listHosted' | 'editFlyer' | 'createFlyer'>
}

function rsvps(client: SupabaseClient, me: Backend['me']) {
  return {
    async listRsvps() {
      const { id } = await me()
      const [others, mine] = await Promise.all([
        client.from('rsvps').select('*, flyers!inner(ends_at)')
          .neq('user_id', id).gt('flyers.ends_at', new Date().toISOString()),
        client.from('rsvps').select().eq('user_id', id),
      ])
      const active = unwrap('rsvps', others).map(({ user_id, flyer_id, status, created_at }): Rsvp =>
        ({ user_id, flyer_id, status, created_at }))
      return [...active, ...unwrap('rsvps', mine)]
    },
    async listMyGoingVisits() {
      const { id } = await me()
      const result = await client.from('rsvps').select('flyers!inner(starts_at,lat,lng)')
        .eq('user_id', id).eq('status', 'going')
        .overrideTypes<{ flyers: GoingVisit }[], { merge: false }>()
      return unwrap('rsvps', result).map(({ flyers }) => flyers)
    },
    async listMyGoingNights() {
      return (await this.listMyGoingVisits()).map(visit => nightKey(new Date(visit.starts_at)))
    },
    async setRsvp(flyerId, status) {
      const { id } = await me()
      const table = client.from('rsvps')
      const row = { user_id: id, flyer_id: flyerId, status }
      const result = status === null
        ? await table.delete().eq('user_id', id).eq('flyer_id', flyerId)
        : await table.upsert(row, { onConflict: 'user_id,flyer_id' })
      unwrap('rsvps', result)
    },
  } satisfies Pick<Backend, 'listRsvps' | 'listMyGoingVisits' | 'listMyGoingNights' | 'setRsvp'>
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const client = createClient(url, anonKey)
  const users = profiles(client)
  return {
    mode: 'supabase',
    ...users,
    ...flyers(client, users.me),
    ...rsvps(client, users.me),
    async accessToken() {
      await users.me()
      const { data } = await client.auth.getSession()
      return data.session?.access_token ?? null
    },
    ...connectedReferrals(async (name, params) => {
      await users.me()
      return client.rpc(name, params).abortSignal(AbortSignal.timeout(8000))
    }),
    async listCrawls() {
      const [crawls, stops] = await Promise.all([
        client.from('crawls').select(),
        client.from('crawl_stops').select().order('position'),
      ])
      return { crawls: unwrap('crawls', crawls), stops: unwrap('crawl_stops', stops) }
    },
    async joinCrawl(crawlId) {
      const { id } = await users.me()
      const result = await client.from('crawl_stops').select('flyer_id').eq('crawl_id', crawlId)
      const ids = new Set(unwrap('crawl_stops', result).map((stop) => stop.flyer_id))
      if (!ids.size) return
      const rows = [...ids].map((flyer_id) => ({ user_id: id, flyer_id, status: 'going' }))
      unwrap('rsvps', await client.from('rsvps').upsert(rows, { onConflict: 'user_id,flyer_id' }))
    },
    subscribe(onEvent) {
      const changes = { event: '*', schema: 'public' } as const
      const channel = client.channel(`flyer-${crypto.randomUUID()}`)
        .on('postgres_changes', { ...changes, table: 'rsvps' }, () => onEvent({ kind: 'rsvps' }))
        .on('postgres_changes', { ...changes, table: 'flyers' }, () => onEvent({ kind: 'flyers' }))
        .on('postgres_changes', { ...changes, table: 'crawl_stops' }, () => onEvent({ kind: 'crawls' }))
        .subscribe((status, error) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.error('Flyer realtime', status, error)
        })
      return () => {
        client.removeChannel(channel).then((status) => {
          if (status !== 'ok') console.error('Flyer realtime cleanup', status)
        }).catch((error) => console.error('Flyer realtime cleanup', error))
      }
    },
  }
}
