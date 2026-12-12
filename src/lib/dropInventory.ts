import type { DropInventory } from './types.ts'

export function spotsRemaining(inv: Pick<DropInventory, 'capacity' | 'claimed_count' | 'reserved_count'>): number {
  return Math.max(0, inv.capacity - inv.claimed_count - inv.reserved_count)
}

export function isSoldOut(inv: Pick<DropInventory, 'capacity' | 'claimed_count' | 'reserved_count'> | undefined): boolean {
  return inv !== undefined && spotsRemaining(inv) === 0
}

// Short pin badge. Null when the drop has plenty of room, so pins stay calm.
export function formatUrgencyBadge(inv: Pick<DropInventory, 'capacity' | 'claimed_count' | 'reserved_count'> | undefined): string | null {
  if (!inv) return null
  const left = spotsRemaining(inv)
  if (left === 0) return 'Sold out'
  return left <= 10 ? `${left} left` : null
}

export function parseDropInventory(raw: unknown): DropInventory | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const int = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
  if (typeof r.flyer_id !== 'string' || !int(r.capacity) || !int(r.claimed_count) || !int(r.reserved_count)) return null
  if (typeof r.perk_label !== 'string' || typeof r.merchant_name !== 'string') return null
  return {
    flyer_id: r.flyer_id, capacity: r.capacity as number, claimed_count: r.claimed_count as number,
    reserved_count: r.reserved_count as number, unit_price_cents: int(r.unit_price_cents) ? r.unit_price_cents as number : 100,
    perk_label: r.perk_label, merchant_name: r.merchant_name,
  }
}
