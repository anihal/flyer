import { nightKey } from './time.ts'

const MAX_STREAK = 366
const DAY_MS = 86_400_000

// Step back with UTC date math on the key itself. Local getters would
// shift the day on non-NYC machines or across DST changes.
function previousKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const prev = new Date(Date.UTC(y, m - 1, d) - DAY_MS)
  return prev.toISOString().slice(0, 10)
}

// Count consecutive NYC nights with a 'going' RSVP, ending tonight or last night.
export function computeStreak(goingNightKeys: string[], today: Date): number {
  const going = new Set(goingNightKeys)
  let key = nightKey(today)
  // Tonight may not be RSVP'd yet, so the streak can still end last night.
  if (!going.has(key)) key = previousKey(key)
  let count = 0
  while (count < MAX_STREAK && going.has(key)) {
    count++
    key = previousKey(key)
  }
  return count
}
