import { useEffect, useRef, type ReactNode } from 'react'
import { useEscape } from '../state/useEscape.ts'

interface DiscoverySheetProps {
  title: string
  stickyHeader?: boolean
  onClose(): void
  children: ReactNode
}

export function DiscoverySheet({ title, stickyHeader, onClose, children }: DiscoverySheetProps) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const trigger = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
    }
  }, [])

  useEscape(onClose)

  return (
    <section
      aria-label={title}
      className="desktop-panel fixed inset-x-0 bottom-0 z-20 max-h-[65dvh] animate-[sheet-up_220ms_ease-out] overflow-y-auto overscroll-contain rounded-t-2xl bg-paper px-4 pt-2 text-ink shadow-2xl lg:pt-4"
      style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
    >
      <div className={`flex items-center justify-between ${stickyHeader ? 'sticky top-0 bg-paper' : 'lg:sticky lg:top-0 lg:bg-paper'}`}>
        <h2 className="font-display text-xl">{title}</h2>
        <button ref={close} type="button" className="min-h-11 px-2 font-bold" onClick={onClose}>Close</button>
      </div>
      {children}
    </section>
  )
}
