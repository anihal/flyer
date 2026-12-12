import { nyDateParts } from './time.ts'

const HOUR = 3_600_000
const delays = { now: 0, '30m': HOUR / 2, '1h': HOUR }

function nyHour(from: Date, hour: 4 | 21): Date {
  const { year, month, day } = nyDateParts(from)
  for (const dayOffset of [0, 1]) {
    const wallTime = Date.UTC(year, month - 1, day + dayOffset, hour)
    // Check EDT and EST on the target date, as the offset can change overnight.
    for (const offset of [4, 5]) {
      const candidate = new Date(wallTime + offset * HOUR)
      if (nyDateParts(candidate).hour !== hour) continue
      if (candidate > from || (hour === 21 && +candidate === +from)) return candidate
    }
  }
  throw new Error('Could not resolve New York posting time')
}

export function windowFromPresets(
  start: 'now' | '30m' | '1h' | '9pm',
  durationH: 1 | 2 | 3 | 'late',
  now: Date,
): { starts_at: string; ends_at: string } {
  const begins = start === '9pm' ? nyHour(now, 21) : new Date(now.getTime() + delays[start])
  const ends = durationH === 'late' ? nyHour(begins, 4) : new Date(begins.getTime() + durationH * HOUR)
  return { starts_at: begins.toISOString(), ends_at: ends.toISOString() }
}
