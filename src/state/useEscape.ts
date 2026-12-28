import { useEffect, useEffectEvent } from 'react'

export function useEscape(onEscape: (event: KeyboardEvent) => void) {
  const handleEscape = useEffectEvent(onEscape)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') handleEscape(event)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
