import { useEffect, useRef } from 'react'

const AUTO_HIDE_MS = 6000

interface TonightBannerProps {
  message: string
  onTap(): void
  onDismiss(): void
}

export function TonightBanner({ message, onTap, onDismiss }: TonightBannerProps) {
  // A ref keeps the timer from restarting when the parent passes a new onDismiss each render.
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  })

  useEffect(() => {
    const id = window.setTimeout(() => onDismissRef.current(), AUTO_HIDE_MS)
    return () => window.clearTimeout(id)
  }, [message])

  return (
    <div
      role="status"
      className="absolute inset-x-0 z-10 mx-auto flex w-fit max-w-[calc(100%-32px)] animate-[sheet-up_220ms_ease-out] items-center rounded-full bg-ink text-paper shadow-lg ring-2 ring-volt"
      style={{ top: 'calc(max(16px, env(safe-area-inset-top)) + 140px)' }}
    >
      <button type="button" onClick={onTap} className="flex min-h-11 items-center gap-2 py-2 pl-4 pr-1 text-left text-sm">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-hot" />
        <span className="font-display">{message}</span>
      </button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={(e) => {
          e.stopPropagation()
          onDismiss()
        }}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none text-paper/70"
      >
        ×
      </button>
    </div>
  )
}
