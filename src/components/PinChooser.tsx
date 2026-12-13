import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Flyer } from '../lib/types.ts'
import { VibeIcon } from './FlyerPin.tsx'

interface PinChooserProps {
  flyers: Flyer[]
  trigger: HTMLElement
  stopNumbers?: ReadonlyMap<string, number>
  onSelect(id: string): void
  onClose(): void
}

export default function PinChooser({ flyers, trigger, stopNumbers, onSelect, onClose }: PinChooserProps) {
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const dialog = panel.current
    dialog?.querySelector<HTMLButtonElement>('li button')?.focus({ preventScroll: true })
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('keydown', escape)
      if (dialog?.contains(document.activeElement)) trigger.focus({ preventScroll: true })
    }
  }, [trigger, onClose])

  return createPortal(
    <section
      ref={panel}
      role="dialog"
      aria-labelledby="pin-chooser-title"
      className="fixed inset-x-3 bottom-4 z-50 mx-auto flex max-h-[48dvh] max-w-md flex-col rounded-xl border border-paper/30 bg-ink p-3 text-paper shadow-2xl lg:inset-x-0 lg:left-(--rail) lg:bottom-8 lg:max-h-[70dvh]"
    >
      <div className="flex items-center justify-between px-2">
        <h2 id="pin-chooser-title" className="font-display text-lg text-volt">{flyers.length} flyers here</h2>
        <button type="button" onClick={onClose} className="min-h-11 px-2 font-bold">Close</button>
      </div>
      <ul className="divide-y divide-paper/20 overflow-y-auto overscroll-contain">
        {flyers.map((flyer) => {
          const stop = stopNumbers?.get(flyer.id)
          return (
            <li key={flyer.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded px-2 py-3 text-left hover:bg-paper/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-volt"
                onClick={() => onSelect(flyer.id)}
              >
                <span className="min-w-0 grow">
                  <span className="block wrap-anywhere font-display text-sm">{flyer.title}</span>
                  <span className="mt-1 flex items-center gap-1 font-hand text-sm text-hot">
                    <VibeIcon vibe={flyer.vibe} />{flyer.vibe}
                  </span>
                </span>
                {stop !== undefined && <span className="shrink-0 font-display text-xs text-volt">{stop === 0 ? 'Venue' : `Stop ${stop}`}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>,
    document.body,
  )
}
