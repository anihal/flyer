import type { HabitProgress } from '../lib/habitProgress.ts'
import { WEEKLY_GOAL } from '../lib/habitProgress.ts'
import type { PlannedNight } from '../lib/nightPlan.ts'

interface HabitStripProps {
  progress: HabitProgress
  plan: PlannedNight[]
  biltConnected: boolean
  onSelect(flyerId: string): void
}

export function HabitStrip({ progress, plan, biltConnected, onSelect }: HabitStripProps) {
  return (
    <section aria-label="Bilt Habit" className="mt-5 rounded-xl bg-ink p-3 text-sm text-paper">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg">Bilt Habit</h3>
        <span className="text-xs text-paper/60">{biltConnected ? 'Projected' : 'Demo progress'}</span>
      </div>
      <p className={progress.dailyRewardUnlocked ? 'font-semibold text-volt' : ''}>
        {progress.dailyRewardUnlocked ? "Today's reward unlocked ✓" : "Today's reward locked"}
      </p>
      <p className="text-paper/70">{Math.min(progress.weeklyOutings, WEEKLY_GOAL)}/{WEEKLY_GOAL} nights this week · {progress.nextMilestoneLabel}</p>
      <h4 className="mt-2 font-semibold">Tonight's plan</h4>
      {plan.length === 0 ? (
        <p className="text-paper/70">Tap “Add to my night” on a flyer.</p>
      ) : (
        <ul className="divide-y divide-paper/10">
          {plan.map((n) => (
            <li key={n.flyerId}>
              <button type="button" onClick={() => onSelect(n.flyerId)} className="block min-h-11 w-full py-2 text-left break-words">
                {n.summaryText}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
