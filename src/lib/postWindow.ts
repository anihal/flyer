import { nyDateParts } from './time.ts'

export type StartPreset = 'now' | '30m' | '1h' | '9pm'
export type DurationPreset = 1 | 2 | 3 | 'late'

const MS_PER_MIN = 60_000
const MS_PER_HOUR = 60 * MS_PER_MIN
const NINE_PM = 21
const LATE_HOUR = 4

// The UTC instant when New York's wall clock reads y-m-d h:00. Day overflow rolls into the next month.
function nyWallClock(year: number, month: number, day: number, hour: number): Date {
  let guess = Date.UTC(year, month - 1, day, hour)
  // Two passes settle the offset, also across a DST change (offsets differ by at most 1 h).
  for (let i = 0; i < 2; i++) {
    const p = nyDateParts(new Date(guess))
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    guess += Date.UTC(year, month - 1, day, hour) - shown
  }
  return new Date(guess)
}

// The first time New York reaches `hour`:00 strictly after `from`.
function nextNyHour(from: Date, hour: number): Date {
  const p = nyDateParts(from)
  const sameDay = nyWallClock(p.year, p.month, p.day, hour)
  return sameDay.getTime() > from.getTime() ? sameDay : nyWallClock(p.year, p.month, p.day + 1, hour)
}

function startFrom(preset: StartPreset, now: Date): Date {
  if (preset === '30m') return new Date(now.getTime() + 30 * MS_PER_MIN)
  if (preset === '1h') return new Date(now.getTime() + MS_PER_HOUR)
  if (preset === '9pm') return nextNyHour(now, NINE_PM)
  return now
}

export function windowFromPresets(start: StartPreset, durationH: DurationPreset, now: Date): { starts_at: string; ends_at: string } {
  const s = startFrom(start, now)
  const e = durationH === 'late' ? nextNyHour(s, LATE_HOUR) : new Date(s.getTime() + durationH * MS_PER_HOUR)
  return { starts_at: s.toISOString(), ends_at: e.toISOString() }
}
