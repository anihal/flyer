import { useState } from 'react'
import type { User } from '../lib/types.ts'

// Bright fills with dark ink text. They stay readable on the dark map UI.
const PALETTE = ['#ff3d7f', '#d4ff3a', '#5ce1e6', '#ffb74d', '#b794f6', '#7bed9f'] as const

function hashName(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return h
}

function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0]!.toUpperCase())
  return letters.join('') || '?'
}

interface AvatarProps {
  user: Pick<User, 'name' | 'avatar_url'>
  size?: 24 | 32 | 48
}

export function Avatar({ user, size = 32 }: AvatarProps) {
  const [broken, setBroken] = useState(false)
  const dim = { width: size, height: size }
  if (user.avatar_url && !broken) {
    return <img src={user.avatar_url} alt={user.name} style={dim} onError={() => setBroken(true)} className="shrink-0 rounded-full object-cover" />
  }
  return (
    <span
      role="img"
      aria-label={user.name}
      style={{ ...dim, backgroundColor: PALETTE[hashName(user.name) % PALETTE.length], fontSize: size * 0.4 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display text-ink"
    >
      {initials(user.name)}
    </span>
  )
}
