import { pinRotationDeg } from './pinStyle.ts'
import type { Flyer } from './types.ts'

export function pinTransform(flyer: Flyer, selected: boolean) {
  return {
    scale: (flyer.boosted ? 1.25 : 1) * (selected ? 1.1 : 1),
    rotation: selected ? 0 : pinRotationDeg(flyer.id),
  }
}

export interface PinGroup {
  primaryId: string
  ids: string[]
}

interface PinBounds {
  id: string
  left: number
  right: number
  top: number
  bottom: number
}

// Only visible primaries can cover the next pin. Input order breaks ties.
export function groupPins(pins: readonly PinBounds[]): PinGroup[] {
  const primaries: PinBounds[] = []
  const groups: PinGroup[] = []
  for (const pin of pins) {
    const index = primaries.findIndex((p) =>
      p.left < pin.right && p.right > pin.left && p.top < pin.bottom && p.bottom > pin.top,
    )
    if (index >= 0) {
      groups[index].ids.push(pin.id)
      continue
    }
    primaries.push(pin)
    groups.push({ primaryId: pin.id, ids: [pin.id] })
  }
  return groups
}
