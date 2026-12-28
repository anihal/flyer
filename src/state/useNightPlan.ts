import { useMemo } from 'react'
import { useSavedRows } from './useSavedRows.ts'
import {
  activeDinnerIds, activePlan, dinnerKey, nightPlanKey, parseDinners, parseNightPlan, togglePlannedNight, toggleSavedDinner,
} from '../lib/nightPlan.ts'
import type { StitchedNight } from '../lib/nightStitcher.ts'
import type { Flyer } from '../lib/types.ts'

export function useNightPlan(mode: 'local' | 'supabase', userId: string | null, now: Date, flyers: readonly Flyer[]) {
  const [saved, savePlan] = useSavedRows(userId && nightPlanKey(mode, userId), parseNightPlan)
  const [dinners, saveDinners, dinnerMemoryOnly] = useSavedRows(userId && dinnerKey(mode, userId), parseDinners)
  const plan = useMemo(() => activePlan(saved, now), [saved, now])
  const dinnerIds = useMemo(() => activeDinnerIds(dinners, flyers, now), [dinners, flyers, now])

  function togglePlan(night: StitchedNight, endsAt: string) {
    savePlan(togglePlannedNight(saved, night, endsAt, now))
  }

  function toggleDinner(flyer: Flyer) {
    saveDinners(toggleSavedDinner(dinners, flyer, now))
  }

  return { plan, togglePlan, dinnerMemoryOnly, dinnerIds, toggleDinner, isPlanned: (flyerId: string) => plan.some((n) => n.flyerId === flyerId) }
}
