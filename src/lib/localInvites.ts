import { isActive, nightKey } from './time.ts'
import type { Flyer, InviteOutcome, ReferralSummary } from './types.ts'

const LIMIT = 200
interface DemoInvite { id: string; occurrence: string; code: string; guests: number }

function occurrence(f: Flyer, now: Date) {
  // Demo IDs move to new time slots when the local seed refreshes.
  return /^00000000-0000-4000-8000-02\d{10}$/.test(f.id) ? nightKey(now) : f.starts_at
}

function load(key: string): DemoInvite[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw || raw.length > 65536) return []
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    const unique = new Map<string, DemoInvite>()
    for (const r of rows.slice(0, LIMIT)) {
      if (typeof r?.id !== 'string' || r.id.length > 128 || typeof r.occurrence !== 'string') continue
      if (typeof r.code !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.code)) continue
      if (!Number.isInteger(r.guests) || r.guests < 0 || r.guests > 5 || r.occurrence.length > 64) continue
      unique.set(r.id, { id: r.id, occurrence: r.occurrence, code: r.code, guests: r.guests })
    }
    return [...unique.values()]
  } catch {
    // A private browser or corrupt cache can still rehearse invitations in memory.
    return []
  }
}

export function localInvites(userId: string, flyers: Flyer[], clock = () => new Date()) {
  const key = `flyer:invites:v1:${userId}`
  let records = load(key)

  function save(record: DemoInvite) {
    records = [record, ...records.filter(r => r.id !== record.id)].slice(0, LIMIT)
    try {
      localStorage.setItem(key, JSON.stringify(records))
    } catch {
      // Keep the in-memory simulation for this visit.
    }
  }

  function lookup(id: string) {
    const now = clock()
    const f = flyers.find(row => row.id === id)
    if (!f || !isActive(f, now)) return null
    const stamp = occurrence(f, now)
    return records.find(r => r.id === id && r.occurrence === stamp)
      ?? { id, occurrence: stamp, code: crypto.randomUUID(), guests: 0 }
  }

  return {
    async createInvite(id: string) {
      const record = lookup(id)
      if (!record) return null
      save(record)
      return record.code
    },
    async acceptInvite(id: string, code: string): Promise<InviteOutcome> {
      // Each local installation has just one user. Only explicit simulation can change rewards.
      return lookup(id)?.code === code ? 'ineligible' : 'unavailable'
    },
    async simulateGuest(id: string, action: 'add' | 'undo'): Promise<InviteOutcome> {
      const record = lookup(id)
      if (!record) return 'unavailable'
      const guests = record.guests + (action === 'add' ? 1 : -1)
      if (guests < 0 || guests > 5) return 'ineligible'
      save({ ...record, guests })
      return 'accepted'
    },
    async listMyReferrals(): Promise<ReferralSummary[]> {
      const now = clock()
      const byId = new Map(flyers.map(f => [f.id, f]))
      return records.flatMap(({ id, occurrence: stamp, guests }) => {
        const f = byId.get(id)
        if (!guests || !f || stamp !== occurrence(f, now)) return []
        if (Date.parse(f.ends_at) <= now.getTime() - 7 * 86400000) return []
        return [{ flyerId: id, title: f.title, startsAt: f.starts_at, endsAt: f.ends_at, guests, joinedByInvite: false }]
      })
    },
  }
}
