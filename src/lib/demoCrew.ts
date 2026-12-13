import { BAR_ID, TONY_ID } from '../data/demoNight.ts'

export type CrewInvite = { userId: string, status: 'pending' | 'accepted' | 'cancelled' }
export const CREW_KEY = `flyer:crew:v1:${TONY_ID}:${BAR_ID}`
const LIMIT = 200
const MAX_RAW = 65536

function validId(id: unknown): id is string {
  return typeof id === 'string' && id.length <= 128 && !!id.trim() && id !== TONY_ID
}

function uniqueCrew(rows: CrewInvite[]) {
  const crew = new Map<string, CrewInvite>()
  for (const row of rows.slice(0, LIMIT)) {
    if (!validId(row?.userId)) continue
    const { userId, status } = row
    if (status !== 'pending' && status !== 'accepted' && status !== 'cancelled') continue
    // Keep cancellation final even if storage contains a replayed acceptance.
    if (!crew.has(userId) || status === 'cancelled') crew.set(userId, { userId, status })
  }
  return crew
}

export function loadCrew(startsAt: string): CrewInvite[] {
  if (!startsAt || startsAt.length > 64) return []
  try {
    const raw = localStorage.getItem(CREW_KEY)
    if (!raw || raw.length > MAX_RAW) return []
    const saved = JSON.parse(raw)
    if (saved?.startsAt !== startsAt || !Array.isArray(saved.rows)) return []
    return [...uniqueCrew(saved.rows).values()]
  } catch {
    // Missing or corrupt rehearsal data must never grant credit.
    return []
  }
}

export function saveCrew(startsAt: string, rows: CrewInvite[]): void {
  if (!startsAt || startsAt.length > 64) throw new Error('Invalid bar start time')
  const raw = JSON.stringify({ startsAt, rows: [...uniqueCrew(rows).values()] })
  if (raw.length > MAX_RAW) throw new Error('Crew data too large')
  localStorage.setItem(CREW_KEY, raw)
}

export function inviteCrew(rows: CrewInvite[], eligible: string[], recipients: string[]): CrewInvite[] {
  const crew = uniqueCrew(rows)
  const allowed = new Set(eligible.slice(0, LIMIT))
  for (const userId of recipients.slice(0, LIMIT)) {
    if (crew.size >= LIMIT) break
    if (!validId(userId) || !allowed.has(userId) || crew.has(userId)) continue
    crew.set(userId, { userId, status: 'pending' })
  }
  return [...crew.values()]
}

export function answerCrew(rows: CrewInvite[], userId: string, accept: boolean): CrewInvite[] {
  const crew = uniqueCrew(rows)
  const invite = crew.get(userId)
  if (invite && invite.status !== 'cancelled') {
    crew.set(userId, { userId, status: accept ? 'accepted' : 'cancelled' })
  }
  return [...crew.values()]
}
