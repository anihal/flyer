// Pass code and QR-style pattern for a purchased Drop or Crawl Pass. Deterministic, so a pass looks
// the same on every card. The pattern is decorative and does not scan.

export const PASS_GRID = 21
const FINDER = 7

// FNV-1a: a stable 32-bit hash of the seed.
function hash(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length && i < 500; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// Mulberry32 PRNG seeded from the hash.
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function passCode(seed: string): string {
  const n = hash(seed).toString(36).toUpperCase().padStart(7, '0').slice(-7)
  return `FLY-${n.slice(0, 3)}-${n.slice(3)}`
}

function inFinder(r: number, c: number): boolean | null {
  const corners: Array<[number, number]> = [[0, 0], [0, PASS_GRID - FINDER], [PASS_GRID - FINDER, 0]]
  for (const [r0, c0] of corners) {
    const y = r - r0
    const x = c - c0
    if (y < -1 || y > FINDER || x < -1 || x > FINDER) continue
    // One-cell quiet border around each finder.
    if (y === -1 || y === FINDER || x === -1 || x === FINDER) return false
    const ring = Math.min(y, x, FINDER - 1 - y, FINDER - 1 - x)
    return ring !== 1
  }
  return null
}

// PASS_GRID x PASS_GRID cells, true = dark. Three finder squares like a QR code.
export function passPattern(seed: string): boolean[][] {
  const next = rng(hash(seed))
  return Array.from({ length: PASS_GRID }, (_, r) =>
    Array.from({ length: PASS_GRID }, (_, c) => inFinder(r, c) ?? next() < 0.5),
  )
}
