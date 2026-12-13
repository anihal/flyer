import type { Backend } from './backend/types.ts'
import { nightKey, nyDateParts } from './time.ts'

export function rehearsalStart(realNow: Date): Date {
  // Check daylight and standard time on the event night, even across a DST change.
  const night = nightKey(realNow)
  const daylight = new Date(`${night}T19:00:00-04:00`)
  return nyDateParts(daylight).hour === 19 ? daylight : new Date(`${night}T19:00:00-05:00`)
}

export function nowFor(backend: Pick<Backend, 'rehearsalAt'>): Date {
  return new Date(backend.rehearsalAt ?? Date.now())
}
