import { nyDateParts } from './time.ts'
import type { NewFlyer } from './types.ts'

type Schedule = Pick<NewFlyer, 'starts_at' | 'ends_at'>

export function nyInput(iso: string): string {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  const { year, month, day, hour, minute } = nyDateParts(date)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`
}

function nyInstant(value: string, initial?: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  // Preserve seconds and the original offset when editing during the repeated fall hour.
  if (initial && nyInput(initial) === value) return initial
  for (const offset of ['-04:00', '-05:00']) {
    const date = new Date(value + offset)
    if (!Number.isFinite(date.getTime())) continue
    const iso = date.toISOString()
    if (nyInput(iso) === value) return iso
  }
  return null
}

export function exactSchedule(start: string, end: string, now: Date, initial?: Schedule): Schedule | string {
  const starts_at = nyInstant(start, initial?.starts_at)
  const ends_at = nyInstant(end, initial?.ends_at)
  if (!starts_at || !ends_at) return 'Choose valid New York dates and times.'
  if (Date.parse(ends_at) <= Date.parse(starts_at)) return 'End time must be after the start.'
  if (Date.parse(ends_at) <= now.getTime()) return 'Choose an end time in the future.'
  return { starts_at, ends_at }
}
