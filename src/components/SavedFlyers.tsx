import type { Flyer } from '../lib/types.ts'
import { formatWindow } from '../lib/time.ts'

interface SavedFlyersProps {
  flyers: Flyer[]
  memoryOnly: boolean
  now: Date
  onSelect(id: string): void
}

export function SavedFlyers({ flyers, memoryOnly, now, onSelect }: SavedFlyersProps) {
  return (
    <section aria-label="Saved flyers" className="mt-5">
      <h3 className="font-display text-lg">Saved</h3>
      <p className="text-sm text-ink/70">
        {memoryOnly ? 'Storage unavailable. Changes last for this visit only.' : 'Private to this device. Saving leaves Going unchanged.'}
      </p>
      {!flyers.length && <p className="mt-1 text-sm">No active flyers saved</p>}
      <ul className="divide-y divide-ink/10">
        {flyers.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onSelect(f.id)} className="block w-full py-2 text-left">
              <span className="block font-semibold">{f.title} →</span>
              <span className="text-sm text-ink/70">{formatWindow(f, now)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
