import { createNycPermitsSource } from './nycPermits.ts'
import { createStringSource } from './string.ts'
import type { EventSource } from './types.ts'

export function getEventSources(fetchFn: typeof fetch = fetch): EventSource[] {
  const sources = [createNycPermitsSource(fetchFn)]
  const key = process.env.STRING_API_KEY?.trim()
  if (key) {
    const url = process.env.STRING_API_URL?.trim() || 'https://request.usestring.ai'
    sources.unshift(createStringSource(url, key, fetchFn))
  }
  return sources
}
