// FNV-1a 32-bit hash. Same id always gives the same value.
function fnv1a(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

const MAX_ROTATION_DEG = 6
const STAGGER_STEP_MS = 40
const MAX_DELAY_MS = 1200

// Maps the hash linearly into [-6, 6] so each pin tilts a little differently.
export function pinRotationDeg(id: string): number {
  const unit = fnv1a(id) / 0x100000000
  return -MAX_ROTATION_DEG + unit * 2 * MAX_ROTATION_DEG
}

// Staggers pin entrance by list index. Caps the delay so late pins do not wait long.
export function pinDelayMs(index: number): number {
  return Math.min(Math.max(index, 0) * STAGGER_STEP_MS, MAX_DELAY_MS)
}
