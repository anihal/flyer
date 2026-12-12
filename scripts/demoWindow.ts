import { buildDemoData } from '../src/data/demoCatalog.ts'
import { isActive } from '../src/lib/time.ts'

const DAY = 86_400_000
const FIRST_EXPIRY = Date.parse('2026-12-14T00:00:00-05:00')

export function buildPersistentDemo(now: Date) {
  const data = buildDemoData(now)
  // Only take IDs from the generated catalog. The three streak events stay in the past.
  const active = data.flyers.filter(f => isActive(f, now))
  if (active.length !== 100) throw new Error('Unexpected demo catalog size')

  // Round up to a daily 05:00 UTC renewal after at least 48 hours of visibility.
  const days = Math.max(0, Math.ceil((now.getTime() + 2 * DAY - FIRST_EXPIRY) / DAY))
  const end = new Date(FIRST_EXPIRY + days * DAY).toISOString()
  for (const flyer of active) flyer.ends_at = end
  return { data, active }
}
