import { useMemo, useState } from 'react'
import { activePlan, nightPlanKey, parseNightPlan, togglePlannedNight } from '../lib/nightPlan.ts'
import type { PlannedNight } from '../lib/nightPlan.ts'
import type { StitchedNight } from '../lib/nightStitcher.ts'

function load(key: string | null): { key: string | null; plan: PlannedNight[]; memoryOnly: boolean } {
  try {
    return { key, plan: parseNightPlan(key ? localStorage.getItem(key) : null), memoryOnly: false }
  } catch {
    return { key, plan: [], memoryOnly: true }
  }
}

export function useNightPlan(mode: 'local' | 'supabase', userId: string | null, now: Date) {
  const key = userId && nightPlanKey(mode, userId)
  const [state, setState] = useState(() => load(key))
  if (key !== state.key) setState(load(key))
  const plan = useMemo(() => activePlan(state.plan, now), [state.plan, now])

  function togglePlan(night: StitchedNight, endsAt: string) {
    if (!key) return
    const next = togglePlannedNight(state.plan, night, endsAt, now)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setState({ key, plan: next, memoryOnly: false })
    } catch {
      setState({ key, plan: next, memoryOnly: true })
    }
  }

  return { plan, togglePlan, isPlanned: (flyerId: string) => plan.some((n) => n.flyerId === flyerId) }
}
