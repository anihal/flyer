import { useState } from 'react'

export function useSavedRows<T>(key: string | null, parse: (raw: string | null) => T[]) {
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
