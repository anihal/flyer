import { useMemo, useState } from 'react'
import {
  activeDinnerIds, activePlan, dinnerKey, nightPlanKey, parseDinners, parseNightPlan, togglePlannedNight, toggleSavedDinner,
} from '../lib/nightPlan.ts'
import type { StitchedNight } from '../lib/nightStitcher.ts'
import type { Flyer } from '../lib/types.ts'

function useSavedRows<T>(key: string | null, parse: (raw: string | null) => T[]) {
  function load() {
    try {
      return { key, rows: parse(key ? localStorage.getItem(key) : null), memoryOnly: false }
    } catch {
      return { key, rows: [], memoryOnly: true }
    }
  }

  const [state, setState] = useState(load)
  if (key !== state.key) setState(load())

  function save(rows: T[]) {
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify(rows))
      setState({ key, rows, memoryOnly: false })
    } catch {
      setState({ key, rows, memoryOnly: true })
    }
  }

  return [state.rows, save, state.memoryOnly] as const
}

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
