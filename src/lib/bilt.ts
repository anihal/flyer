/// <reference types="vite/client" />
// Bilt track, browser side. Checkout runs only through /api/bilt-checkout.
// Member context comes from localStorage in dev only (plan Contract: Bilt member context).

export type BiltItemType = 'drop' | 'crawl'
export interface BiltCheckoutRequest { itemType: BiltItemType; id: string; title: string }
export interface BiltCheckoutSession { sessionId: string; checkoutUrl: string }
export interface BiltPartner { name: string; neighborhood: string | null; offer: string | null; url: string }
export interface BiltMemberContext {
  connected: boolean
  pointsBalance: number | null
  tierName: string | null
  nextTierName: string | null
  pointsToNextTier: number | null
  neighborhood: string | null
  partners: BiltPartner[]
}

export const BILT_DISCONNECTED: BiltMemberContext = Object.freeze({
  connected: false, pointsBalance: null, tierName: null, nextTierName: null,
  pointsToNextTier: null, neighborhood: null, partners: Object.freeze([]) as unknown as BiltPartner[],
})

const STORAGE_KEY = 'flyer.bilt'
const API_PATH = '/api/bilt-checkout'
const MAX_PARTNERS = 3
const MAX_TEXT = 200
const PARTNER_URL_PREFIX = 'https://www.bilt.com/rewards/merchant/'

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() && v.length <= MAX_TEXT ? v : null
}

function count(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
}

function parsePartner(raw: unknown): BiltPartner | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Record<string, unknown>
  const name = text(p.name)
  // Only Bilt merchant pages: this URL becomes a link in the UI.
  const url = typeof p.url === 'string' && p.url.startsWith(PARTNER_URL_PREFIX) && p.url.length <= MAX_TEXT ? p.url : null
  if (!name || !url) return null
  return { name, neighborhood: text(p.neighborhood), offer: text(p.offer), url }
}

export function parseBiltMemberContext(raw: unknown): BiltMemberContext {
  if (typeof raw !== 'object' || raw === null) return BILT_DISCONNECTED
  const r = raw as Record<string, unknown>
  if (r.connected !== true) return BILT_DISCONNECTED
  const partners = Array.isArray(r.partners) ? r.partners.slice(0, MAX_PARTNERS).map(parsePartner) : []
  return {
    connected: true,
    pointsBalance: count(r.pointsBalance),
    tierName: text(r.tierName),
    nextTierName: text(r.nextTierName),
    pointsToNextTier: count(r.pointsToNextTier),
    neighborhood: text(r.neighborhood),
    partners: partners.filter((p): p is BiltPartner => p !== null),
  }
}

export function loadBiltMemberContext(): BiltMemberContext {
  if (!import.meta.env?.DEV || typeof localStorage === 'undefined') return BILT_DISCONNECTED
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseBiltMemberContext(JSON.parse(raw)) : BILT_DISCONNECTED
  } catch {
    // Bad JSON or blocked storage: show the disconnected state, never crash the map.
    return BILT_DISCONNECTED
  }
}

export async function startBiltCheckout(req: BiltCheckoutRequest, fetchFn: typeof fetch = fetch): Promise<BiltCheckoutSession> {
  const res = await fetchFn(API_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (!res.ok) throw new Error(`Bilt Checkout failed (${res.status})`)
  const body = (await res.json()) as Partial<BiltCheckoutSession>
  if (typeof body.sessionId !== 'string' || typeof body.checkoutUrl !== 'string') {
    throw new Error('Bilt Checkout returned an invalid session')
  }
  return { sessionId: body.sessionId, checkoutUrl: body.checkoutUrl }
}

export async function confirmBiltCheckout(
  sessionId: string, fetchFn: typeof fetch = fetch, expected?: { itemType: BiltItemType; id: string },
): Promise<boolean> {
  const params = new URLSearchParams({ sessionId, ...expected })
  const res = await fetchFn(`${API_PATH}?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!res.ok) return false
  const body = (await res.json()) as { status?: unknown; matched?: unknown } | null
  return body?.status === 'COMPLETED' && (!expected || body.matched === true)
}

export function confirmBiltPurchase(
  sessionId: string, itemType: BiltItemType, id: string, fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  return confirmBiltCheckout(sessionId, fetchFn, { itemType, id })
}

// Bilt's hosted staging page needs a password the team lacks, so the payment-success flow is the default.
// ?checkout=live switches this tab to the real Bilt redirect, and ?checkout=demo switches it back.
const MODE_KEY = 'flyer.checkoutMode'
type DemoStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function tabStorage(): DemoStorage | undefined {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage
  } catch {
    return undefined
  }
}

export function demoCheckoutEnabled(search: string, storage: DemoStorage | undefined = tabStorage()): boolean {
  const mode = new URLSearchParams(search).get('checkout')
  if (mode === 'live' || mode === 'demo') {
    try {
      if (mode === 'live') storage?.setItem(MODE_KEY, 'live')
      else storage?.removeItem(MODE_KEY)
    } catch {
      // Blocked storage: the URL still decides this page load.
    }
    return mode === 'demo'
  }
  try {
    return storage?.getItem(MODE_KEY) !== 'live'
  } catch {
    return true
  }
}

// Passes scoped to the current account, by the events they cover: one Drop event, or every stop of a Crawl Pass.
function passStorage(owner: string) {
  const key = owner ? `flyer.demoPaid:${owner}` : 'flyer.demoPaid'
  return { key, storage: owner && typeof localStorage !== 'undefined' ? localStorage : tabStorage() }
}
const MAX_PAID = 200
export interface DemoPass { itemType: BiltItemType; itemId: string; title: string }
export type DemoPaid = Readonly<Record<string, DemoPass>>

function parsePass(raw: unknown): DemoPass | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { itemType, itemId, title } = raw as Record<string, unknown>
  if (itemType !== 'drop' && itemType !== 'crawl') return null
  const id = text(itemId)
  const name = text(title)
  return id && name ? { itemType, itemId: id, title: name } : null
}

export function loadDemoPaid(storage?: DemoStorage, owner = ''): DemoPaid {
  try {
    const target = passStorage(owner)
    const raw: unknown = JSON.parse((storage ?? target.storage)?.getItem(target.key) ?? '{}')
    if (typeof raw !== 'object' || raw === null) return {}
    const entries = Object.entries(raw).slice(0, MAX_PAID).map(([k, v]) => [k, parsePass(v)] as const)
    return Object.fromEntries(entries.filter((e): e is readonly [string, DemoPass] => e[1] !== null))
  } catch {
    // Bad JSON or blocked storage: show no passes rather than break the card.
    return {}
  }
}

export function addDemoPaid(
  paid: DemoPaid, flyerIds: string[], pass: DemoPass, storage?: DemoStorage, owner = '',
): DemoPaid {
  const added = Object.fromEntries(flyerIds.map((id) => [id, pass]))
  const next: DemoPaid = Object.fromEntries(Object.entries({ ...paid, ...added }).slice(-MAX_PAID))
  try {
    const target = passStorage(owner)
    const store = storage ?? target.storage
    store?.setItem(target.key, JSON.stringify(next))
  } catch {
    // Blocked storage: keep the passes for this visit only.
  }
  return next
}
