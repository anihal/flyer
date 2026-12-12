import { nightKey } from './time.ts'

// Projected Bilt habit progress for the demo. It never reads or changes a real Bilt balance.
export const WEEKLY_GOAL = 3

export interface HabitProgress {
  dailyRewardUnlocked: boolean
  weeklyOutings: number
  nextMilestoneLabel: string
}

// NYC week of a night key, starting Monday. Night keys are calendar dates, so UTC math is safe here.
function weekKey(night: string): string {
  const d = new Date(`${night}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export function computeHabitProgress(visitStarts: readonly string[], plannedTonight: number, verifiedToday: boolean, now: Date): HabitProgress {
  const thisWeek = weekKey(nightKey(now))
  const nights = new Set<string>()
  for (const start of visitStarts) {
    const t = new Date(start)
    if (!Number.isFinite(t.getTime()) || t.getTime() > now.getTime()) continue
    const night = nightKey(t)
    if (weekKey(night) === thisWeek) nights.add(night)
  }
  const weeklyOutings = nights.size
  let nextMilestoneLabel: string
  if (!verifiedToday) {
    nextMilestoneLabel = plannedTonight > 0 ? "Show up tonight to unlock today's reward" : "Add a night out to start today's reward"
  } else if (weeklyOutings < WEEKLY_GOAL) {
    const left = WEEKLY_GOAL - weeklyOutings
    nextMilestoneLabel = `${left} more ${left === 1 ? 'night' : 'nights'} this week for Neighborhood Regular`
  } else {
    nextMilestoneLabel = 'Neighborhood Regular this week'
  }
  return { dailyRewardUnlocked: verifiedToday, weeklyOutings, nextMilestoneLabel }
}
