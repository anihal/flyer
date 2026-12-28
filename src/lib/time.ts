import type { Flyer } from './types.ts'

const MS_PER_MIN = 60_000
// A night starts at 5pm and ends before 5am, so earlier hours belong to the previous night.
const NIGHT_CUTOFF_HOUR = 5

export interface NyDateParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

// Intl with an explicit zone keeps results the same on UTC, PST, or EST machines.
const nyFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour12: false,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
})

export function nyDateParts(d: Date): NyDateParts {
  const values: Record<string, number> = {}
  for (const part of nyFormatter.formatToParts(d)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value)
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    // Some engines print midnight as 24.
    hour: values.hour % 24,
    minute: values.minute,
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function nightKey(d: Date): string {
  const { year, month, day, hour } = nyDateParts(d)
  // Date.UTC handles month and year rollover when the day goes back by one.
  const shift = hour < NIGHT_CUTOFF_HOUR ? -1 : 0
  const night = new Date(Date.UTC(year, month - 1, day + shift))
  return `${night.getUTCFullYear()}-${pad2(night.getUTCMonth() + 1)}-${pad2(night.getUTCDate())}`
}

export function flyerOccurrence(flyer: Flyer, now: Date) {
  // Seed and demoCatalog share the 02 UUID namespace and move their times each rehearsal.
  return /^00000000-0000-4000-8000-02\d{10}$/.test(flyer.id) ? nightKey(now) : flyer.starts_at
}

export function formatClock(d: Date): string {
  const { hour, minute } = nyDateParts(d)
  const suffix = hour < 12 ? 'am' : 'pm'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return minute === 0 ? `${hour12}${suffix}` : `${hour12}:${pad2(minute)}${suffix}`
}

export function isActive(f: Flyer, now: Date): boolean {
  return now.getTime() < Date.parse(f.ends_at)
}

export function isHappeningNow(f: Flyer, now: Date): boolean {
  const t = now.getTime()
  return Date.parse(f.starts_at) <= t && t < Date.parse(f.ends_at)
}

export function isStartingSoon(f: Flyer, now: Date, withinMin = 60): boolean {
  const untilStart = Date.parse(f.starts_at) - now.getTime()
  return untilStart > 0 && untilStart <= withinMin * MS_PER_MIN
}

// Rounds up so "in 1 min" shows until the start, and pin and card always agree.
export function minutesUntilStart(f: Flyer, now: Date): number {
  return Math.ceil((Date.parse(f.starts_at) - now.getTime()) / MS_PER_MIN)
}

export function formatWindow(f: Flyer, now: Date): string {
  if (!isActive(f, now)) return 'Ended'
  const end = new Date(f.ends_at)
  if (isHappeningNow(f, now)) return `Now · until ${formatClock(end)}`
  const range = `${formatClock(new Date(f.starts_at))}–${formatClock(end)}`
  if (isStartingSoon(f, now)) return `in ${minutesUntilStart(f, now)} min · ${range}`
  return `Later · ${range}`
}
