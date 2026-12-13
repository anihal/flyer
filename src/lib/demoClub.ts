import { DJ_ID, SET_ID } from '../data/demoNight.ts'
import { isActive } from './time.ts'
import type { Flyer } from './types.ts'

export const CLUB_KEY = `flyer:club:v1:${DJ_ID}`
const LIMIT = 100
const MAX_RAW = 65536

type Offer = { id: string, startsAt: string, enabled: boolean }

function validEvent(id: unknown, start: unknown) {
  return typeof id === 'string' && id.length <= 128 && !!id.trim()
    && typeof start === 'string' && start.length <= 64 && Number.isFinite(Date.parse(start))
}

function readOffers(): Offer[] {
  const raw = localStorage.getItem(CLUB_KEY)
  if (!raw || raw.length > MAX_RAW) return []
  try {
    const rows: unknown = JSON.parse(raw)
    if (!Array.isArray(rows)) return []
    return rows.slice(0, LIMIT).filter(row => validEvent(row?.id, row?.startsAt) && typeof row.enabled === 'boolean')
  } catch {
    // Ignore damaged rehearsal settings and restore the default offer.
    return []
  }
}

export function offersClub(flyer: Flyer, now: Date): boolean {
  if (flyer.created_by !== DJ_ID || !isActive(flyer, now) || !validEvent(flyer.id, flyer.starts_at)) return false
  try {
    const offer = readOffers().find(row => row.id === flyer.id && row.startsAt === flyer.starts_at)
    if (offer) return offer.enabled
  } catch {
    // Blocked device storage still allows the default preview.
  }
  return flyer.id === SET_ID
}

export function setClubOffer(flyer: Flyer, ownerId: string, enabled: boolean): void {
  if (ownerId !== DJ_ID || flyer.created_by !== ownerId || !validEvent(flyer.id, flyer.starts_at) || typeof enabled !== 'boolean') {
    throw new Error('Invalid demo club offer')
  }
  const rest = readOffers().filter(row => row.id !== flyer.id)
  const raw = JSON.stringify([{ id: flyer.id, startsAt: flyer.starts_at, enabled }, ...rest].slice(0, LIMIT))
  if (raw.length > MAX_RAW) throw new Error('Club settings too large')
  localStorage.setItem(CLUB_KEY, raw)
}
