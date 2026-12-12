import type { StitchedNight } from './nightStitcher.ts'

// Device-only "tonight plan". Independent of RSVPs, so it never changes Going or Checkout.
const LIMIT = 20
const MAX_RAW = 32768

export interface PlannedNight extends StitchedNight { endsAt: string }

export function nightPlanKey(mode: 'local' | 'supabase', userId: string) {
  return `flyer:night:v1:${mode}:${userId}`
}

function str(v: unknown, max = 300): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= max
}

export function parseNightPlan(raw: string | null): PlannedNight[] {
  if (!raw || raw.length > MAX_RAW) return []
  try {
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    return rows.slice(0, LIMIT).flatMap((r) => {
      const p = r?.partner
      if (!str(r?.flyerId, 128) || (r.leg !== 'pre' && r.leg !== 'post') || !str(r.summaryText)) return []
      if (!str(r.partnerAt, 64) || !str(r.endsAt, 64) || !Number.isFinite(Date.parse(r.endsAt))) return []
      if (!str(p?.name, 200) || typeof p.url !== 'string') return []
      return [{
        flyerId: r.flyerId, leg: r.leg, summaryText: r.summaryText, partnerAt: r.partnerAt, endsAt: r.endsAt,
        partnerTimeLabel: str(r.partnerTimeLabel, 20) ? r.partnerTimeLabel : '',
        flyerTimeLabel: str(r.flyerTimeLabel, 20) ? r.flyerTimeLabel : '',
        suggestLyft: r.suggestLyft === true,
        partner: { name: p.name, neighborhood: str(p.neighborhood, 200) ? p.neighborhood : null, offer: str(p.offer, 200) ? p.offer : null, url: p.url },
      }]
    })
  } catch {
    return []
  }
}

export function activePlan(plan: readonly PlannedNight[], now: Date): PlannedNight[] {
  return plan.filter((n) => Date.parse(n.endsAt) > now.getTime())
    .sort((a, b) => Date.parse(a.partnerAt) - Date.parse(b.partnerAt))
}

export function togglePlannedNight(plan: readonly PlannedNight[], night: StitchedNight, endsAt: string, now: Date): PlannedNight[] {
  const rest = activePlan(plan, now).filter((n) => n.flyerId !== night.flyerId)
  if (rest.length < activePlan(plan, now).length) return rest
  return [{ ...night, endsAt }, ...rest].slice(0, LIMIT)
}
