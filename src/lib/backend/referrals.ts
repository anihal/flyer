import type { ReferralSummary } from '../types.ts'
import type { Backend } from './types.ts'

type Rpc = (
  name: 'create_referral' | 'accept_referral' | 'my_referrals' | 'my_referral_presence',
  params?: Record<string, string>,
) => Promise<{ data: unknown; error: unknown }>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function summary(value: unknown): ReferralSummary | null {
  if (!value || typeof value !== 'object') return null
  const { flyer_id, title, starts_at, ends_at, guests, joined_by_invite } = value as Record<string, unknown>
  if (typeof flyer_id !== 'string' || !UUID.test(flyer_id) || typeof title !== 'string') return null
  if (typeof starts_at !== 'string' || typeof ends_at !== 'string' || !(Date.parse(ends_at) > Date.parse(starts_at))) return null
  if (typeof guests !== 'number' || !Number.isSafeInteger(guests) || guests < 0 || typeof joined_by_invite !== 'boolean') return null
  return { flyerId: flyer_id, title, startsAt: starts_at, endsAt: ends_at, guests, joinedByInvite: joined_by_invite }
}

export function connectedReferrals(rpc: Rpc): Pick<Backend, 'createInvite' | 'acceptInvite' | 'listMyReferrals'> {
  async function call(...args: Parameters<Rpc>) {
    try {
      const { data, error } = await rpc(...args)
      return error ? null : data
    } catch {
      // Referral outages must leave ordinary RSVPs usable. Do not log token-bearing requests.
      return null
    }
  }

  return {
    async createInvite(flyerId) {
      if (!UUID.test(flyerId)) return null
      const code = await call('create_referral', { p_flyer_id: flyerId })
      return typeof code === 'string' && UUID.test(code) ? code : null
    },
    async acceptInvite(flyerId, code) {
      if (!UUID.test(flyerId) || !UUID.test(code)) return 'unavailable'
      const outcome = await call('accept_referral', { p_flyer_id: flyerId, p_code: code })
      return outcome === 'accepted' || outcome === 'ineligible' ? outcome : 'unavailable'
    },
    async listMyReferrals() {
      const rows = await call('my_referrals')
      if (!Array.isArray(rows)) return null
      const result: ReferralSummary[] = []
      for (const row of rows) {
        const parsed = summary(row)
        if (!parsed) return null
        result.push(parsed)
      }
      // S6: verified guest counts. Missing before migration 0003, so every guest stays pending.
      const verified = await call('my_referral_presence')
      if (!Array.isArray(verified)) return result
      const counts = new Map(verified.flatMap((v) => {
        const { flyer_id, starts_at, verified_guests } = (v ?? {}) as Record<string, unknown>
        return typeof flyer_id === 'string' && typeof starts_at === 'string' && typeof verified_guests === 'number' && Number.isSafeInteger(verified_guests)
          ? [[`${flyer_id}|${Date.parse(starts_at)}`, verified_guests] as const] : []
      }))
      return result.map((r) => ({ ...r, verifiedGuests: counts.get(`${r.flyerId}|${Date.parse(r.startsAt)}`) ?? 0 }))
    },
  }
}
