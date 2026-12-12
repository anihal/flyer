// Only these fictional D10 events qualify. User-authored copy never determines the rate.
const sponsors = new Set([37, 45, 54, 63, 72, 81, 89, 98].map((n) => `00000000-0000-4000-8000-0200000000${n}`))

export function isSponsored(flyerId: string): boolean {
  return sponsors.has(flyerId)
}

// Demo points are derived from current qualifying attributions, never accrued on share.
export function referralRewards(flyerId: string, guests: number, joinedByInvite: boolean) {
  const rate = isSponsored(flyerId) ? 50 : 25
  const creditedGuests = Number.isSafeInteger(guests) && guests > 0 ? Math.min(5, guests) : 0
  const milestones = [{ at: 3, points: 50 }, { at: 5, points: 100 }]
  const bonus = milestones.reduce((sum, step) => sum + (creditedGuests >= step.at ? step.points : 0), 0)
  const nextBonus = milestones.find((step) => creditedGuests < step.at) ?? null
  const hostPoints = creditedGuests * rate + bonus
  const guestPoints = joinedByInvite === true ? rate : 0
  return { rate, creditedGuests, bonus, hostPoints, guestPoints, total: hostPoints + guestPoints, nextBonus }
}
